"""A deactivated account loses its live connections immediately.

REST requests already fail for inactive users (SimpleJWT checks is_active), but
an open WebSocket would otherwise keep receiving messages. Users are deactivated
from several places (user admin, student / guardian / teacher removal), so this
hooks the model rather than each view.
"""
from django.db.models.signals import post_delete, post_save
from django.dispatch import receiver

from apps.core.tenancy import forget_default_school

from .models import School, User


@receiver([post_save, post_delete], sender=School, dispatch_uid="accounts.forget_default_school")
def school_changed(sender, instance, **kwargs):
    # New rows default to the organization's only school; that answer may change.
    forget_default_school(instance.organization_id)


@receiver(post_save, sender=User, dispatch_uid="accounts.close_sockets_on_deactivate")
def close_sockets_on_deactivate(sender, instance, created, update_fields=None, **kwargs):
    if created or instance.is_active:
        return
    if update_fields is not None and "is_active" not in update_fields:
        return
    from .sessions import close_sockets

    close_sockets(user_ids=[instance.pk])
