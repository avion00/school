"""Thread-local request context.

Lets non-view code (e.g. audit logging) reach the current request for IP /
user-agent / actor without threading it through every call. Set and cleared by
RequestContextMiddleware.
"""
import threading

_local = threading.local()


def set_current_request(request):
    _local.request = request


def get_current_request():
    return getattr(_local, "request", None)


def clear_current_request():
    if hasattr(_local, "request"):
        del _local.request


def get_current_user():
    request = get_current_request()
    if request is None:
        return None
    user = getattr(request, "user", None)
    if user is not None and getattr(user, "is_authenticated", False):
        return user
    return None


def get_client_ip(request):
    """The client's IP. Only the last TRUSTED_PROXY_COUNT X-Forwarded-For hops
    (added by our own proxies) are believed; anything to their left was supplied
    by the client and could be forged. Same rule as DRF's NUM_PROXIES."""
    from django.conf import settings

    if request is None:
        return None
    proxies = getattr(settings, "TRUSTED_PROXY_COUNT", 0)
    forwarded = request.META.get("HTTP_X_FORWARDED_FOR")
    if proxies and forwarded:
        hops = [h.strip() for h in forwarded.split(",") if h.strip()]
        if hops:
            return hops[-min(proxies, len(hops))]
    return request.META.get("REMOTE_ADDR")
