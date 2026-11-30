"""Sign-in throttling (apps.accounts.login_guard): no account-lockout DoS, no user
enumeration, and trusted devices keep working while an account is attacked."""
import pytest
from django.core import mail
from django.test import override_settings
from rest_framework.test import APIClient

from apps.orgsettings.services import get_setting
from tests.conftest import PASSWORD

pytestmark = pytest.mark.django_db
LOGIN = "/api/v1/auth/login/"


def attempt(client, email, password, ip="10.0.0.1", **extra):
    return client.post(LOGIN, {"email": email, "password": password}, format="json", REMOTE_ADDR=ip, **extra)


@pytest.fixture
def limit(tenant):
    return get_setting(tenant.org.id, "security", "max_login_attempts")


def test_untrusted_client_is_blocked_without_checking_the_password(tenant, limit):
    email, client = tenant.users["Teacher"].email, APIClient()
    assert [attempt(client, email, "wrong").status_code for _ in range(limit)] == [401] * limit
    res = attempt(client, email, PASSWORD)  # right password, still refused
    assert res.status_code == 429 and res.json()["code"] == "login_throttled"
    assert int(res["Retry-After"]) > 0


def test_unknown_email_gets_exactly_the_same_answers(tenant, limit):
    known, unknown = APIClient(), APIClient()
    known_codes = [attempt(known, tenant.users["Teacher"].email, "wrong", ip="10.0.0.1").status_code
                   for _ in range(limit + 1)]
    unknown_codes = [attempt(unknown, "nobody@alpha.test", "wrong", ip="10.0.0.2").status_code
                     for _ in range(limit + 1)]
    assert known_codes == unknown_codes == [401] * limit + [429]
    a = attempt(known, tenant.users["Teacher"].email, "wrong", ip="10.0.0.1").json()
    b = attempt(unknown, "nobody@alpha.test", "wrong", ip="10.0.0.2").json()
    assert a == b


def test_attacker_cannot_lock_the_owner_out(tenant, limit):
    email = tenant.users["Teacher"].email
    owner = APIClient()
    assert attempt(owner, email, PASSWORD, ip="10.1.1.1").status_code == 200
    assert owner.cookies["device_token"]["httponly"]

    # A distributed attack: one guess from each of many addresses.
    from django.conf import settings
    for i in range(settings.LOGIN_UNTRUSTED_ACCOUNT_LIMIT):
        attempt(APIClient(), email, "wrong", ip=f"172.16.0.{i + 1}")
    # Any new, untrusted client is now blocked for this account ...
    assert attempt(APIClient(), email, PASSWORD, ip="192.168.9.9").status_code == 429
    # ... but the owner's own browser signs straight in.
    assert attempt(owner, email, PASSWORD, ip="10.1.1.1").status_code == 200


def test_trusted_device_failures_block_only_that_device(tenant, limit):
    email = tenant.users["Teacher"].email
    owner = APIClient()
    attempt(owner, email, PASSWORD)
    for _ in range(limit):
        attempt(owner, email, "wrong")
    assert attempt(owner, email, PASSWORD).status_code == 429
    assert attempt(APIClient(), email, PASSWORD, ip="10.9.9.9").status_code == 200


def test_success_clears_the_clients_own_counter(tenant, limit):
    email, client = tenant.users["Teacher"].email, APIClient()
    for _ in range(limit - 1):
        attempt(client, email, "wrong")
    assert attempt(client, email, PASSWORD).status_code == 200
    client.cookies.clear()  # back to an untrusted client on the same IP
    assert [attempt(client, email, "wrong").status_code for _ in range(limit - 1)] == [401] * (limit - 1)


def test_forged_device_cookie_is_ignored(tenant, limit):
    email, client = tenant.users["Teacher"].email, APIClient()
    for _ in range(limit):
        attempt(client, email, "wrong")
    client.cookies["device_token"] = "forged"
    assert attempt(client, email, PASSWORD).status_code == 429


def test_spoofed_forwarded_for_does_not_reset_the_ip_counter(tenant, limit):
    email, client = tenant.users["Teacher"].email, APIClient()
    for i in range(limit):
        attempt(client, email, "wrong", HTTP_X_FORWARDED_FOR=f"1.2.3.{i}")
    assert attempt(client, email, PASSWORD, HTTP_X_FORWARDED_FOR="9.9.9.9").status_code == 429


@override_settings(TRUSTED_PROXY_COUNT=1)
def test_client_ip_behind_a_trusted_proxy_is_the_last_hop(tenant, limit):
    email, client = tenant.users["Teacher"].email, APIClient()
    for _ in range(limit):  # the client forges a left-hand hop; the proxy appends the real one
        attempt(client, email, "wrong", ip="10.0.0.254", HTTP_X_FORWARDED_FOR="6.6.6.6, 203.0.113.7")
    assert attempt(client, email, PASSWORD, ip="10.0.0.254",
                   HTTP_X_FORWARDED_FOR="7.7.7.7, 203.0.113.7").status_code == 429
    assert attempt(client, email, PASSWORD, ip="10.0.0.254",
                   HTTP_X_FORWARDED_FOR="203.0.113.8").status_code == 200


def test_password_reset_lifts_the_account_wide_block(tenant):
    import re

    from django.conf import settings

    email = tenant.users["Teacher"].email
    for i in range(settings.LOGIN_UNTRUSTED_ACCOUNT_LIMIT):
        attempt(APIClient(), email, "wrong", ip=f"172.16.1.{i + 1}")
    assert attempt(APIClient(), email, PASSWORD, ip="192.168.0.1").status_code == 429

    APIClient().post("/api/v1/auth/password-reset/", {"email": email}, format="json")
    uid, token = re.search(r"uid=([^&\s]+)&token=([^\s]+)", mail.outbox[-1].body).groups()
    new = "Brand-new-Passw0rd!"
    res = APIClient().post("/api/v1/auth/password-reset/confirm/",
                           {"uid": uid, "token": token, "new_password": new}, format="json")
    assert res.status_code == 200
    assert attempt(APIClient(), email, new, ip="192.168.0.2").status_code == 200
