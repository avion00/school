"""Cookie-based JWT auth flow."""
import pytest
from rest_framework.test import APIClient

from tests.conftest import PASSWORD

pytestmark = pytest.mark.django_db

LOGIN = "/api/v1/auth/login/"


def login(client, email, password=PASSWORD):
    return client.post(LOGIN, {"email": email, "password": password}, format="json")


def test_login_sets_httponly_cookies_and_me_works(tenant):
    client = APIClient()
    res = login(client, tenant.users["Principal"].email)
    assert res.status_code == 200
    assert res.cookies["access_token"]["httponly"]
    assert res.cookies["refresh_token"]["httponly"]
    me = client.get("/api/v1/auth/me/")
    assert me.status_code == 200 and me.json()["email"] == tenant.users["Principal"].email


def test_bad_password_401(tenant):
    assert login(APIClient(), tenant.users["Principal"].email, "nope").status_code == 401


def test_refresh_rotates_and_old_token_is_blacklisted(tenant):
    client = APIClient()
    login(client, tenant.users["Principal"].email)
    old = client.cookies["refresh_token"].value
    assert client.post("/api/v1/auth/refresh/").status_code == 200
    assert client.cookies["refresh_token"].value != old
    replay = APIClient()
    replay.cookies["refresh_token"] = old
    assert replay.post("/api/v1/auth/refresh/").status_code == 401


def test_refresh_rejected_for_deactivated_user(tenant):
    client = APIClient()
    user = tenant.users["Teacher"]
    login(client, user.email)
    user.is_active = False
    user.save()
    assert client.post("/api/v1/auth/refresh/").status_code == 401


def test_logout_blacklists_refresh(tenant):
    client = APIClient()
    login(client, tenant.users["Principal"].email)
    token = client.cookies["refresh_token"].value
    assert client.post("/api/v1/auth/logout/").status_code == 200
    replay = APIClient()
    replay.cookies["refresh_token"] = token
    assert replay.post("/api/v1/auth/refresh/").status_code == 401


def test_login_is_rate_limited(tenant):
    # Per-IP flood throttle; a different email each time so the per-account
    # sign-in guard (login_guard) doesn't kick in first.
    client = APIClient()
    codes = [login(client, f"nobody{i}@nowhere.test", "wrong").status_code for i in range(11)]
    assert codes[:10] == [401] * 10
    assert codes[10] == 429


# --- CSRF: cookie-authenticated writes must echo the csrftoken cookie ---------

def test_login_issues_csrf_cookie_readable_by_js(tenant):
    res = login(APIClient(), tenant.users["Principal"].email)
    assert res.cookies["csrftoken"].value
    assert not res.cookies["csrftoken"]["httponly"]


def test_cookie_auth_write_without_csrf_token_is_refused(tenant):
    client = APIClient(enforce_csrf_checks=True)
    login(client, tenant.users["Principal"].email)
    assert client.get("/api/v1/auth/me/").status_code == 200  # safe methods need no token
    res = client.post("/api/v1/auth/logout/")
    assert res.status_code == 403 and "CSRF" in res.json()["detail"]


def test_cookie_auth_write_with_csrf_token_works(tenant):
    client = APIClient(enforce_csrf_checks=True)
    login(client, tenant.users["Principal"].email)
    token = client.cookies["csrftoken"].value
    assert client.post("/api/v1/auth/logout/", HTTP_X_CSRFTOKEN=token).status_code == 200


def test_me_issues_csrf_cookie_for_existing_sessions(tenant):
    client = APIClient(enforce_csrf_checks=True)
    login(client, tenant.users["Principal"].email)
    del client.cookies["csrftoken"]  # a session from before CSRF enforcement
    assert client.get("/api/v1/auth/me/").cookies["csrftoken"].value


def test_bearer_token_needs_no_csrf(tenant):
    from tests.conftest import session_token

    client = APIClient(enforce_csrf_checks=True)
    token, _ = session_token(tenant.users["Principal"])
    res = client.post("/api/v1/auth/logout/", HTTP_AUTHORIZATION=f"Bearer {token}")
    assert res.status_code == 200


def test_token_without_a_session_is_refused(tenant):
    """Every token the app issues names its session; a bare one is forged or stale."""
    from rest_framework_simplejwt.tokens import AccessToken

    client = APIClient()
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {AccessToken.for_user(tenant.users['Principal'])}")
    assert client.get("/api/v1/auth/me/").status_code == 401
