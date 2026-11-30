"""Request tenancy scope: which schools a request may see, which one is active,
and whose clock "today" follows.

Organization isolation is explicit: every tenant query filters `organization`.
School isolation is layered on top *centrally*, so no view has to opt in:

  * Reads   The default manager of every TenantBaseModel narrows rows to the
            scope's visible schools plus organization-shared rows (school IS NULL).
  * Writes  TenantBaseModel.save() / bulk_create() stamp a new row's school from
            its parent (`SCHOOL_FROM`), else the active school, else the
            organization's only school.
  * RBAC    A role assigned at one school grants its permissions only in that
            school (apps.rbac.services).
  * Time    "Today" follows the active school's timezone (activated when the
            request authenticates).

Who sees what:
  * Platform admins, and users holding any organization-wide role (UserRole with
    no school), may see every school. They can narrow to one school by sending
    `X-School-ID` (the SPA's school switcher).
  * Users whose roles are all bound to specific schools see only those schools.
    With exactly one such school it is their active school automatically.

The scope is derived lazily from the current request's authenticated user (DRF
mirrors the user onto the Django request, including `force_authenticate`), and
memoised per request. Code outside a request (scheduler jobs, migrations, the
shell) is unscoped by design and must filter explicitly.
"""
from __future__ import annotations

import uuid
import zoneinfo
from dataclasses import dataclass
from functools import lru_cache

from django.conf import settings
from django.core.cache import cache
from django.core.exceptions import ValidationError
from django.db.models import Q
from django.utils import timezone

from apps.core.context import get_current_request

SCHOOL_HEADER = "HTTP_X_SCHOOL_ID"
_SCOPE_ATTR = "_tenant_scopes"


@dataclass(frozen=True)
class SchoolInfo:
    id: uuid.UUID
    name: str
    code: str
    timezone: str


@dataclass(frozen=True)
class Scope:
    user_id: uuid.UUID
    organization_id: uuid.UUID | None
    schools: tuple[SchoolInfo, ...]          # every school in the organization
    allowed_school_ids: frozenset | None     # None: every school in the organization
    active_school_id: uuid.UUID | None
    invalid_school_header: bool = False

    @property
    def visible_school_ids(self) -> frozenset | None:
        """Schools whose rows this request may read; None means no school filter."""
        if self.active_school_id is not None:
            # A one-school organization has nothing to hide: skip the filter.
            if self.allowed_school_ids is None and len(self.schools) <= 1:
                return None
            return frozenset({self.active_school_id})
        return self.allowed_school_ids

    @property
    def accessible_schools(self) -> tuple[SchoolInfo, ...]:
        if self.allowed_school_ids is None:
            return self.schools
        return tuple(s for s in self.schools if s.id in self.allowed_school_ids)

    @property
    def timezone(self) -> str:
        """The active school's timezone, else the one all visible schools share,
        else the server default."""
        visible = self.visible_school_ids
        if self.active_school_id is not None:
            visible = {self.active_school_id}
        zones = {s.timezone for s in self.schools if visible is None or s.id in visible}
        return zones.pop() if len(zones) == 1 else settings.TIME_ZONE


# --------------------------------------------------------------------------- scope

def _parse_uuid(value):
    try:
        return uuid.UUID(str(value))
    except (TypeError, ValueError):
        return None


def build_scope(user, school_header=None) -> Scope:
    from apps.accounts.models import School
    from apps.rbac.models import UserRole

    org_id = user.organization_id
    schools = tuple(
        SchoolInfo(*row)
        for row in School.objects.filter(organization_id=org_id).order_by("name")
        .values_list("id", "name", "code", "timezone")
    ) if org_id else ()
    org_school_ids = {s.id for s in schools}

    if user.is_superuser or getattr(user, "is_platform_admin", False):
        allowed = None
    else:
        bound = set(
            UserRole.objects.filter(user=user, role__is_active=True).values_list("school_id", flat=True)
        )
        # No roles, or any organization-wide role: the whole organization.
        allowed = None if (not bound or None in bound) else frozenset(bound & org_school_ids)

    active, invalid = None, False
    if school_header:
        wanted = _parse_uuid(school_header)
        if wanted in org_school_ids and (allowed is None or wanted in allowed):
            active = wanted
        else:
            invalid = True
    elif allowed is not None and len(allowed) == 1:
        active = next(iter(allowed))
    elif allowed is None and len(schools) == 1:
        active = schools[0].id

    return Scope(user.pk, org_id, schools, allowed, active, invalid)


def scope_for(request, user) -> Scope | None:
    """The scope of `user` on this (Django) request, memoised per request."""
    if request is None or user is None or not getattr(user, "is_authenticated", False):
        return None
    cache_ = request.__dict__.setdefault(_SCOPE_ATTR, {})
    if user.pk not in cache_:
        cache_[user.pk] = build_scope(user, request.META.get(SCHOOL_HEADER))
    return cache_[user.pk]


def current_scope() -> Scope | None:
    """Scope of the user making the current request, or None outside a request."""
    request = get_current_request()
    if request is None:
        return None
    # Django's (session) user until DRF authenticates, which then sets the real one.
    return scope_for(request, getattr(request, "user", None))


def scope_of(user) -> Scope | None:
    """The current request's scope, but only if it belongs to `user`."""
    scope = current_scope()
    return scope if scope is not None and user is not None and scope.user_id == user.pk else None


def bind(request, user):
    """Called once the request is authenticated: validate the requested school and
    switch "today" to its timezone. Returns the scope."""
    from rest_framework.exceptions import PermissionDenied

    django_request = getattr(request, "_request", request)
    scope = scope_for(django_request, user)
    if scope is None:
        return None
    if scope.invalid_school_header:
        # The code lets the SPA drop a stale selection and retry.
        raise PermissionDenied({"detail": "You don't have access to that school.", "code": "school_not_allowed"})
    timezone.activate(zone(scope.timezone))
    return scope


def unbind():
    timezone.deactivate()


# --------------------------------------------------------------------------- reads

def school_filter(school_ids):
    """Rows of these schools plus organization-shared rows (school IS NULL)."""
    return Q(school_id__in=school_ids) | Q(school__isnull=True)


# --------------------------------------------------------------------------- writes

def _default_school_key(org_id):
    return f"tenancy:default-school:{org_id}"


def default_school_id(org_id):
    """The organization's only school, or None when it has zero or several."""
    if org_id is None:
        return None
    key = _default_school_key(org_id)
    value = cache.get(key)
    if value is None:
        from apps.accounts.models import School

        ids = list(School.objects.filter(organization_id=org_id).values_list("id", flat=True)[:2])
        value = str(ids[0]) if len(ids) == 1 else ""
        cache.set(key, value, 300)
    return _parse_uuid(value) if value else None


def forget_default_school(org_id):
    cache.delete(_default_school_key(org_id))


def resolve_school(obj, parents=None):
    """School for a new tenant row: inherited from its parent, else the active
    school, else the organization's only school. `parents` memoises parent
    lookups across a bulk insert."""
    parents = {} if parents is None else parents
    for path in obj.SCHOOL_FROM:
        field = obj._meta.get_field(path)
        if field.is_cached(obj):
            parent = getattr(obj, path)
            if parent is not None and parent.school_id:
                return parent.school_id
            continue
        parent_id = getattr(obj, field.attname)
        if parent_id is None:
            continue
        key = (field.related_model, parent_id)
        if key not in parents:
            parents[key] = (
                field.related_model._base_manager.filter(pk=parent_id).values_list("school_id", flat=True).first()
            )
        if parents[key]:
            return parents[key]

    scope = current_scope()
    if scope is not None and scope.active_school_id and scope.organization_id == obj.organization_id:
        return scope.active_school_id
    school_id = default_school_id(obj.organization_id)
    if school_id is None and obj.SCHOOL_REQUIRED and obj.organization_id is not None:
        raise ValidationError({"school": "Choose the school this record belongs to."})
    return school_id


def stamp_schools(objs):
    parents = {}
    for obj in objs:
        if obj.school_id is None and obj._state.adding:
            obj.school_id = resolve_school(obj, parents)


# --------------------------------------------------------------------------- time

@lru_cache(maxsize=64)
def zone(name):
    return zoneinfo.ZoneInfo(name)


def validate_timezone(value):
    if value not in zoneinfo.available_timezones():
        raise ValidationError(f"Unknown timezone {value!r}. Use an IANA name such as Asia/Kathmandu.")


def default_timezone():
    return settings.TIME_ZONE


def school_timezones(organization_id=None):
    """Yield (zoneinfo, Q) pairs that partition tenant rows by their school's
    timezone, for jobs that need each school's own "today". Rows without a school
    follow the server default."""
    from collections import defaultdict

    from apps.accounts.models import School

    groups = defaultdict(list)
    schools = School.objects.all()
    if organization_id:
        schools = schools.filter(organization_id=organization_id)
    for school_id, tz in schools.values_list("id", "timezone"):
        groups[tz].append(school_id)
    default = settings.TIME_ZONE
    groups.setdefault(default, [])
    for tz, ids in groups.items():
        q = Q(school_id__in=ids)
        if tz == default:
            q |= Q(school__isnull=True)
        yield zone(tz), q
