"""Signed-in sessions and password policy. (Sign-in throttling: login_guard.)"""
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.utils import timezone
from rest_framework.exceptions import ValidationError
from rest_framework_simplejwt.tokens import RefreshToken

from apps.core.context import get_client_ip

from .models import UserSession


def _security(user):
    from apps.orgsettings.services import get_setting

    return {"min_password_length": get_setting(user.organization_id, "security", "min_password_length")}


def start_session(user, request):
    """Create a session and return a refresh token carrying its id (`sid`)."""
    session = UserSession.objects.create(
        user=user, user_agent=request.META.get("HTTP_USER_AGENT", "")[:300], ip_address=get_client_ip(request),
    )
    refresh = RefreshToken.for_user(user)
    refresh["sid"] = str(session.pk)
    return session, refresh


def active_session(token):
    """The live session named by a token's `sid`, or None (revoked, unknown, or a
    token without a session: every token the app issues carries one)."""
    sid = token.get("sid")
    if sid is None:
        return None
    return UserSession.objects.filter(pk=sid, revoked_at__isnull=True).first()


def revoke_sessions(user, *, keep=None):
    qs = UserSession.objects.filter(user=user, revoked_at__isnull=True)
    if keep is not None:
        qs = qs.exclude(pk=keep)
    ids = list(qs.values_list("pk", flat=True))
    n = UserSession.objects.filter(pk__in=ids).update(revoked_at=timezone.now())
    if keep is None:
        close_sockets(user_ids=[user.pk])  # every device, including pre-session tokens
    else:
        close_sockets(session_ids=ids)
    return n


def revoke_session(session_id, *, user=None):
    """Sign out one session (logout, or "sign out this device"). Returns whether it was live."""
    qs = UserSession.objects.filter(pk=session_id, revoked_at__isnull=True)
    if user is not None:
        qs = qs.filter(user=user)
    if not qs.update(revoked_at=timezone.now()):
        return False
    close_sockets(session_ids=[session_id])
    return True


def close_sockets(**kwargs):
    from apps.messaging.services import close_sockets as _close

    _close(**kwargs)


def check_new_password(user, password):
    policy = _security(user)
    errors = []
    if len(password) < policy["min_password_length"]:
        errors.append(f"Use at least {policy['min_password_length']} characters.")
    try:
        validate_password(password, user)
    except DjangoValidationError as exc:
        errors.extend(exc.messages)
    if errors:
        raise ValidationError({"new_password": errors})


def set_password(user, password):
    check_new_password(user, password)
    user.set_password(password)
    user.must_change_password = False
    user.password_changed_at = timezone.now()
    user.save(update_fields=["password", "must_change_password", "password_changed_at"])
