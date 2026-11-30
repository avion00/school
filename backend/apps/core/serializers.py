from rest_framework import serializers


def merged_value(attrs, instance, name):
    """Value of `name` after this write: the submitted value (even if None) or the
    instance's current one. Unlike `attrs.get(name) or ...`, an explicit null wins."""
    if name in attrs:
        return attrs[name]
    return getattr(instance, name, None)


class TenantPrimaryKeyRelatedField(serializers.PrimaryKeyRelatedField):
    """A related field whose choices are limited to the caller's organization.

    Prevents IDOR (school.md §11.2): a user cannot reference another tenant's
    rows by guessing their IDs. Superusers / platform admins are unrestricted.
    School-scoped rows are already narrowed by their manager (apps.core.tenancy);
    a reference to a School itself is limited to the schools the user can access.
    """

    def get_queryset(self):
        qs = super().get_queryset()
        request = self.context.get("request")
        user = getattr(request, "user", None)
        if not user:
            return qs.none()
        if user.is_superuser or getattr(user, "is_platform_admin", False):
            return qs
        org_id = getattr(user, "organization_id", None)
        if org_id is None:
            return qs.none()
        qs = qs.filter(organization_id=org_id)
        if qs.model._meta.label == "accounts.School":
            from apps.core.tenancy import scope_of

            scope = scope_of(user)
            if scope is not None and scope.allowed_school_ids is not None:
                qs = qs.filter(pk__in=scope.allowed_school_ids)
        return qs
