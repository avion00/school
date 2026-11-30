"""Channels middleware: authenticate WebSockets with the JWT access cookie.

Applies the same rules as the REST API: the token must be valid, its user
active, and its session (`sid`) not signed out. The session id is kept on the
scope so the socket can be closed when that session is revoked later.
"""
from http.cookies import SimpleCookie

from channels.db import database_sync_to_async
from django.conf import settings
from django.contrib.auth.models import AnonymousUser


@database_sync_to_async
def _user_from_token(raw):
    from rest_framework_simplejwt.exceptions import TokenError
    from rest_framework_simplejwt.tokens import AccessToken

    from apps.accounts.models import User
    from apps.accounts.sessions import active_session

    try:
        token = AccessToken(raw)
    except TokenError:
        return AnonymousUser(), None
    if not active_session(token):
        return AnonymousUser(), None
    user = User.objects.filter(pk=token.get("user_id"), is_active=True).first()
    if user is None:
        return AnonymousUser(), None
    return user, token.get("sid")


class JWTCookieAuthMiddleware:
    def __init__(self, inner):
        self.inner = inner

    async def __call__(self, scope, receive, send):
        cookies = SimpleCookie()
        for name, value in scope.get("headers", []):
            if name == b"cookie":
                cookies.load(value.decode())
        morsel = cookies.get(settings.AUTH_COOKIE_ACCESS)
        user, session_id = await _user_from_token(morsel.value) if morsel else (AnonymousUser(), None)
        scope = dict(scope, user=user, session_id=session_id)
        return await self.inner(scope, receive, send)
