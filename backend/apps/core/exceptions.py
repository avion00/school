"""DRF exception handler: model-layer validation errors become 400 responses.

Domain rules enforced in models (e.g. a record that must belong to a school,
apps.core.tenancy) raise django.core.exceptions.ValidationError, which DRF would
otherwise turn into a 500.
"""
from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework.exceptions import ValidationError
from rest_framework.views import exception_handler as drf_exception_handler


def exception_handler(exc, context):
    if isinstance(exc, DjangoValidationError):
        detail = exc.message_dict if hasattr(exc, "error_dict") else exc.messages
        exc = ValidationError(detail)
    return drf_exception_handler(exc, context)
