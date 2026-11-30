"""Sign-in brute-force protection without account lockout (OWASP "device cookies").

A hard account lock lets anyone lock a teacher out by typing wrong passwords for
their email. Instead, failures are counted per *client*:

  * Trusted device: a browser that has signed in to this account before carries a
    signed, HttpOnly device cookie listing the accounts it signed in to. Its
    failures count against that device alone, so a stranger guessing elsewhere
    never blocks the owner's own browser.
  * Untrusted client: failures count against (account, IP) at the school's
    `max_login_attempts`, and against the account across *all* untrusted clients
    at a higher ceiling (LOGIN_UNTRUSTED_ACCOUNT_LIMIT) to stop distributed
    guessing. Hitting either blocks only untrusted clients, for
    `lockout_duration_mins`.

No user enumeration: counters are keyed by the normalized email, never by whether
an account exists, and a blocked attempt returns the same 429 for every email
without checking the password. Policy numbers come from the account's school
settings when the account exists and from the defaults otherwise.

Counters live in the cache (Redis in production, so every worker shares them).
"""
from __future__ import annotations

import hashlib
import secrets
from dataclasses import dataclass

from django.conf import settings
from django.core import signing
from django.core.cache import cache

from apps.core.context import get_client_ip

DEVICE_COOKIE = "device_token"
DEVICE_COOKIE_MAX_AGE = 365 * 24 * 3600
_DEVICE_SALT = "accounts.login_guard.device"
_MAX_ACCOUNTS_PER_DEVICE = 8  # shared computers (school office, labs)


def _email_key(email):
    normalized = (email or "").strip().lower()
    return hashlib.sha256(f"{settings.SECRET_KEY}:{normalized}".encode()).hexdigest()[:32]


def _policy(user):
    from apps.orgsettings.defaults import DEFAULTS
    from apps.orgsettings.services import get_setting

    if user is not None and user.organization_id:
        attempts = get_setting(user.organization_id, "security", "max_login_attempts")
        minutes = get_setting(user.organization_id, "security", "lockout_duration_mins")
    else:
        attempts = DEFAULTS["security"]["max_login_attempts"]
        minutes = DEFAULTS["security"]["lockout_duration_mins"]
    return int(attempts), int(minutes) * 60


def _read_device(request):
    raw = request.COOKIES.get(DEVICE_COOKIE)
    if not raw:
        return None
    try:
        data = signing.loads(raw, salt=_DEVICE_SALT, max_age=DEVICE_COOKIE_MAX_AGE)
    except signing.BadSignature:
        return None
    if not isinstance(data, dict) or not isinstance(data.get("d"), str) or not isinstance(data.get("a"), list):
        return None
    return data


@dataclass
class LoginAttempt:
    """One sign-in attempt: `blocked()` before checking the password, then
    `failed()` or `succeeded(response)`."""

    request: object
    email: str
    user: object = None  # the account with this email, if any (policy only)

    def __post_init__(self):
        self.account = _email_key(self.email)
        self.ip = get_client_ip(self.request) or "unknown"
        self.device = _read_device(self.request)
        self.limit, self.window = _policy(self.user)

    @property
    def trusted(self):
        return self.device is not None and self.account in self.device["a"]

    def _counters(self):
        """(cache key, limit) pairs this attempt is judged and counted against."""
        if self.trusted:
            return [(f"login:dev:{self.device['d']}:{self.account}", self.limit)]
        return [
            (f"login:ip:{self.account}:{self.ip}", self.limit),
            (f"login:acct:{self.account}", max(self.limit, settings.LOGIN_UNTRUSTED_ACCOUNT_LIMIT)),
        ]

    def blocked(self):
        """Seconds to wait if this client may not try now, else None."""
        values = cache.get_many([key for key, _ in self._counters()])
        for key, limit in self._counters():
            if values.get(key, 0) >= limit:
                return self.window
        return None

    def failed(self):
        for key, _ in self._counters():
            cache.add(key, 0, self.window)  # fixed window from the first failure
            try:
                cache.incr(key)
            except ValueError:  # expired between add and incr
                cache.set(key, 1, self.window)

    def succeeded(self, response):
        """Clear this client's counters (not the account-wide one, which an attacker
        may still be feeding) and remember this browser as trusted for the account."""
        if self.trusted:
            cache.delete(self._counters()[0][0])
        else:
            cache.delete(f"login:ip:{self.account}:{self.ip}")
        device = self.device or {"d": secrets.token_urlsafe(16), "a": []}
        accounts = [a for a in device["a"] if a != self.account] + [self.account]
        value = signing.dumps({"d": device["d"], "a": accounts[-_MAX_ACCOUNTS_PER_DEVICE:]}, salt=_DEVICE_SALT)
        response.set_cookie(
            DEVICE_COOKIE, value, max_age=DEVICE_COOKIE_MAX_AGE, httponly=True,
            secure=settings.AUTH_COOKIE_SECURE, samesite="Lax", path="/api/v1/auth/",
            domain=settings.AUTH_COOKIE_DOMAIN,
        )


def forgive(email):
    """Clear the account-wide counter, e.g. after the owner reset their password
    (proving control of the mailbox). Per-device / per-IP counters expire on their own."""
    cache.delete(f"login:acct:{_email_key(email)}")
