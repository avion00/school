from django.conf import settings
from rest_framework.authentication import CSRFCheck
from rest_framework.exceptions import AuthenticationFailed, PermissionDenied
from rest_framework_simplejwt.authentication import JWTAuthentication

from apps.core import tenancy

from .sessions import active_session


class CookieJWTAuthentication(JWTAuthentication):
    """Reads the JWT access token from an HttpOnly cookie.

    Falls back to the Authorization header (useful for API clients / Swagger).

    Browsers attach cookies to cross-site requests, so a cookie-authenticated
    request must also pass Django's CSRF check (the SPA echoes the `csrftoken`
    cookie in the X-CSRFToken header). Header-authenticated requests don't need
    it: another site cannot make the browser send an Authorization header.
    """

    def authenticate(self, request):
        header = self.get_header(request)
        from_cookie = header is None
        if from_cookie:
            raw_token = request.COOKIES.get(settings.AUTH_COOKIE_ACCESS)
        else:
            raw_token = self.get_raw_token(header)
        if raw_token is None:
            return None
        validated_token = self.get_validated_token(raw_token)
        session = active_session(validated_token)
        if not session:
            raise AuthenticationFailed("This session was signed out.", code="session_revoked")
        user = self.get_user(validated_token)
        if from_cookie:
            enforce_csrf(request)
        # Establish the school scope as identity is established: validates
        # X-School-ID and switches "today" to the school's timezone.
        tenancy.bind(request, user)
        return user, validated_token


def enforce_csrf(request):
    """Same check DRF's SessionAuthentication runs (safe methods always pass)."""
    def dummy_get_response(request):  # pragma: no cover - never called
        return None

    check = CSRFCheck(dummy_get_response)
    check.process_request(request)  # populates request.META["CSRF_COOKIE"]
    reason = check.process_view(request, None, (), {})
    if reason:
        raise PermissionDenied(f"CSRF Failed: {reason}")
