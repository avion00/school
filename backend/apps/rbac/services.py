"""Permission resolution.

Effective permissions = (union of permissions from the user's roles)
then apply per-user overrides (grants add, revokes remove). Superusers and
platform admins implicitly hold every permission.

Results are memoised on the current request (one resolution per user per request)
so repeated checks in permissions, serializers and views don't re-query.
"""
from apps.core.context import get_current_request
from apps.core.tenancy import scope_of

_CACHE_ATTR = "_rbac_permission_cache"


def _is_admin(user):
    return bool(user.is_superuser or getattr(user, "is_platform_admin", False))


def _schools_in_effect(scope):
    """Schools whose school-bound roles count for this request: the active school,
    else every school the request can see (their *intersection* applies, so an
    ambiguous request never borrows one school's permissions for another's rows)."""
    if scope.active_school_id is not None:
        return [scope.active_school_id]
    return [s.id for s in scope.accessible_schools]


def _resolve(user, scope=None):
    """Effective permission codes.

    Organization-wide roles (UserRole.school NULL) apply everywhere. A role bound
    to a school applies only within that school: with `scope` (the user's own
    request) it is evaluated for the schools in effect; without one (jobs, or
    checking someone else) the union of all of the user's roles is used.
    """
    from collections import defaultdict

    from .models import Permission, RolePermission

    if _is_admin(user):
        return frozenset(Permission.objects.values_list("code", flat=True))

    assignments = list(user.user_roles.filter(role__is_active=True).values_list("school_id", "role_id"))
    perms = defaultdict(set)
    for role_id, code in RolePermission.objects.filter(
        role_id__in={r for _, r in assignments}
    ).values_list("role_id", "permission__code"):
        perms[role_id].add(code)

    codes, by_school = set(), defaultdict(set)
    for school_id, role_id in assignments:
        (codes if school_id is None else by_school[school_id]).update(perms[role_id])
    if by_school:
        if scope is None:
            for school_codes in by_school.values():
                codes |= school_codes
        else:
            schools = _schools_in_effect(scope)
            if schools:
                codes |= set.intersection(*(by_school.get(s, set()) for s in schools))

    for override in user.permission_overrides.select_related("permission"):
        if override.granted:
            codes.add(override.permission.code)
        else:
            codes.discard(override.permission.code)

    return frozenset(codes)


PREFETCH_FOR_PERMISSIONS = (
    "user_roles__role__role_permissions__permission",
    "permission_overrides__permission",
)


def permission_codes_from_prefetch(user, all_codes=None):
    """Same rules as `_resolve`, computed from relations prefetched with
    PREFETCH_FOR_PERMISSIONS — for listing many users without N+1 queries."""
    if _is_admin(user):
        return set(all_codes) if all_codes is not None else set(_resolve(user))
    codes = {
        rp.permission.code
        for ur in user.user_roles.all() if ur.role.is_active
        for rp in ur.role.role_permissions.all()
    }
    for override in user.permission_overrides.all():
        if override.granted:
            codes.add(override.permission.code)
        else:
            codes.discard(override.permission.code)
    return codes


def user_permission_codes(user):
    if not user or not getattr(user, "is_authenticated", False):
        return set()

    request = get_current_request()
    if request is None:
        return set(_resolve(user))
    scope = scope_of(user)  # only the requesting user's codes depend on the school
    key = (user.pk, scope.active_school_id if scope else None, scope is not None)
    cache = request.__dict__.setdefault(_CACHE_ATTR, {})
    if key not in cache:
        cache[key] = _resolve(user, scope)
    return set(cache[key])


def permission_codes_in_scope(user, scope):
    """Codes `user` holds under an explicit tenancy scope (e.g. the login response,
    which is built before the request itself is scoped)."""
    return set(_resolve(user, scope))


def invalidate_permission_cache():
    """Call after changing roles/overrides mid-request."""
    request = get_current_request()
    if request is not None:
        request.__dict__.pop(_CACHE_ATTR, None)


def user_has_permission(user, code):
    return code in user_permission_codes(user)


def can_manage_user(actor, target):
    """May `actor` change `target`'s account, roles or permissions?

    Guards against privilege escalation: a non-admin may only manage users in
    their own organization whose effective permissions are a subset of their own
    (so e.g. an IT admin with `user.manage` can't take over the Principal).
    """
    if _is_admin(actor):
        return True
    if _is_admin(target) or target.organization_id != actor.organization_id:
        return False
    # A school-bound administrator manages only people confined to their schools.
    scope = scope_of(actor)
    if scope is not None and scope.allowed_school_ids is not None:
        target_schools = set(target.user_roles.values_list("school_id", flat=True))
        if None in target_schools or not target_schools <= scope.allowed_school_ids:
            return False
    return user_permission_codes(target) <= user_permission_codes(actor)


def user_role_names(user):
    if not user or not getattr(user, "is_authenticated", False):
        return []
    return list(
        user.user_roles.select_related("role")
        .values_list("role__name", flat=True)
        .distinct()
    )
