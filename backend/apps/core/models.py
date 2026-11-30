"""Reusable abstract base models (school.md §8.1).

Every important record gets: UUID pk, created/updated timestamps, created_by /
updated_by, and soft delete. Tenant-scoped records additionally carry
organization (and optionally school) for multi-tenant isolation (school.md §6).
"""
import uuid

from django.conf import settings
from django.db import models
from django.utils import timezone

from apps.core.managers import AllObjectsManager, SoftDeleteManager, TenantAllObjectsManager, TenantManager


class UUIDModel(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)

    class Meta:
        abstract = True


class TimeStampedModel(models.Model):
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        abstract = True


class AuthorStampedModel(models.Model):
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, editable=False,
        related_name="+", on_delete=models.SET_NULL,
    )
    updated_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, editable=False,
        related_name="+", on_delete=models.SET_NULL,
    )

    class Meta:
        abstract = True


class SoftDeleteModel(models.Model):
    is_active = models.BooleanField(default=True, db_index=True)
    deleted_at = models.DateTimeField(null=True, blank=True, editable=False)

    objects = SoftDeleteManager()
    all_objects = AllObjectsManager()

    class Meta:
        abstract = True

    def soft_delete(self):
        self.is_active = False
        self.deleted_at = timezone.now()
        self.save(update_fields=["is_active", "deleted_at", "updated_at"])

    def restore(self):
        self.is_active = True
        self.deleted_at = None
        self.save(update_fields=["is_active", "deleted_at", "updated_at"])


class BaseModel(UUIDModel, TimeStampedModel, AuthorStampedModel, SoftDeleteModel):
    """UUID + timestamps + author + soft delete. Use for non-tenant records."""

    class Meta:
        abstract = True


class TenantBaseModel(BaseModel):
    """BaseModel + tenant scoping. Use for all per-school data.

    `school` NULL means the row is shared by every school in the organization.
    New rows get their school automatically (apps.core.tenancy.resolve_school):

      SCHOOL_FROM      FK names to inherit the school from, in order (an invoice
                       belongs to its student's school, a section to its class's).
      SCHOOL_REQUIRED  refuse to create the row as organization-shared when the
                       organization has several schools and none could be resolved.
    """

    SCHOOL_FROM: tuple[str, ...] = ()
    SCHOOL_REQUIRED = False

    organization = models.ForeignKey(
        "accounts.Organization", on_delete=models.CASCADE, related_name="%(class)ss",
    )
    school = models.ForeignKey(
        "accounts.School", null=True, blank=True,
        on_delete=models.CASCADE, related_name="%(class)ss",
    )

    objects = TenantManager()
    all_objects = TenantAllObjectsManager()

    class Meta:
        abstract = True

    def save(self, *args, **kwargs):
        if self._state.adding and self.school_id is None:
            from apps.core.tenancy import resolve_school

            self.school_id = resolve_school(self)
        super().save(*args, **kwargs)


class DocumentSequence(UUIDModel):
    """Per-tenant, gap-free counters for human-facing document numbers
    (invoice / receipt numbers). Allocate via `next_document_number`."""

    organization = models.ForeignKey(
        "accounts.Organization", on_delete=models.CASCADE, related_name="+",
    )
    key = models.CharField(max_length=40)  # e.g. "invoice:2026"
    last_value = models.PositiveBigIntegerField(default=0)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["organization", "key"], name="uniq_document_sequence"
            )
        ]

    def __str__(self):
        return f"{self.key}={self.last_value}"
