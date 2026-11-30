from django.db import models


class SoftDeleteQuerySet(models.QuerySet):
    def active(self):
        return self.filter(is_active=True)

    def dead(self):
        return self.filter(is_active=False)


class SoftDeleteManager(models.Manager):
    """Default manager — returns only non-deleted (is_active=True) rows."""

    def get_queryset(self):
        return SoftDeleteQuerySet(self.model, using=self._db).filter(is_active=True)


class AllObjectsManager(models.Manager):
    """Escape hatch — includes soft-deleted rows."""

    def get_queryset(self):
        return SoftDeleteQuerySet(self.model, using=self._db)


class TenantQuerySet(SoftDeleteQuerySet):
    """School-scoped queryset (see apps.core.tenancy).

    The scope is applied when the queryset is created through the manager *and*
    again on every `.all()`. The second matters because DRF views and related
    fields declare `queryset = Model.objects.all()` once, at import time, outside
    any request, then call `.all()` on it per request. Re-applying is idempotent:
    the filter is added only if this queryset isn't already narrowed to the same
    schools.
    """

    _scoped_to = None  # the school-id set this queryset is already filtered to

    def _clone(self):
        clone = super()._clone()
        clone._scoped_to = self._scoped_to
        return clone

    def scoped(self):
        from apps.core.tenancy import current_scope, school_filter

        scope = current_scope()
        ids = scope.visible_school_ids if scope is not None else None
        if ids is None or self._scoped_to == ids:
            return self
        qs = self.filter(school_filter(ids))
        qs._scoped_to = ids
        return qs

    def all(self):
        return super().all().scoped()

    def bulk_create(self, objs, *args, **kwargs):
        # bulk_create skips Model.save(), so stamp schools here too.
        from apps.core.tenancy import stamp_schools

        objs = list(objs)
        stamp_schools(objs)
        return super().bulk_create(objs, *args, **kwargs)


class TenantManager(models.Manager.from_queryset(TenantQuerySet)):
    """Default manager for tenant rows: non-deleted, narrowed to the schools the
    current request may see."""

    def get_queryset(self):
        return super().get_queryset().filter(is_active=True).scoped()


class TenantAllObjectsManager(models.Manager.from_queryset(TenantQuerySet)):
    """Includes soft-deleted rows, still school-scoped."""

    def get_queryset(self):
        return super().get_queryset().scoped()
