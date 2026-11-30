from apps.core import tenancy
from apps.core.context import clear_current_request, set_current_request


class RequestContextMiddleware:
    """Stores the current request in thread-local storage for the request's
    lifetime, and resets the per-request tenancy state (timezone) afterwards so
    nothing leaks to the next request served by this thread."""

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        set_current_request(request)
        try:
            return self.get_response(request)
        finally:
            tenancy.unbind()
            clear_current_request()
