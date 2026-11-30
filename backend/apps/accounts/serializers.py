from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from apps.core.tenancy import build_scope, scope_of
from apps.rbac.services import permission_codes_in_scope, user_permission_codes, user_role_names

from .models import Organization, User


class OrganizationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Organization
        fields = ["id", "name", "slug", "region"]


class ScopeSchoolSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    name = serializers.CharField()
    code = serializers.CharField()
    timezone = serializers.CharField()


class UserSerializer(serializers.ModelSerializer):
    organization = OrganizationSerializer(read_only=True)
    schools = serializers.SerializerMethodField(help_text="Schools this user may switch between (X-School-ID).")
    active_school = serializers.SerializerMethodField(
        help_text="School the request is scoped to; null means every accessible school.")
    can_view_all_schools = serializers.SerializerMethodField()
    school_timezone = serializers.SerializerMethodField(help_text="Timezone that decides 'today'.")
    roles = serializers.SerializerMethodField()
    permissions = serializers.SerializerMethodField()
    is_student = serializers.SerializerMethodField()
    is_guardian = serializers.SerializerMethodField()
    is_teacher = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            "id", "email", "full_name", "phone", "timezone", "language", "password_changed_at",
            "last_login", "is_platform_admin", "is_superuser",
            "must_change_password", "is_student", "is_guardian", "is_teacher", "organization",
            "schools", "active_school", "can_view_all_schools", "school_timezone", "roles", "permissions",
        ]

    def _scope(self, obj):
        scope = scope_of(obj)
        if scope is None:  # e.g. right after login, before this request authenticated
            scope = build_scope(obj)
        return scope

    @extend_schema_field(ScopeSchoolSerializer(many=True))
    def get_schools(self, obj):
        return ScopeSchoolSerializer(self._scope(obj).accessible_schools, many=True).data

    def get_active_school(self, obj) -> str | None:
        active = self._scope(obj).active_school_id
        return str(active) if active else None

    def get_can_view_all_schools(self, obj) -> bool:
        scope = self._scope(obj)
        return scope.allowed_school_ids is None or len(scope.allowed_school_ids) > 1

    def get_school_timezone(self, obj) -> str:
        return self._scope(obj).timezone

    def get_roles(self, obj) -> list[str]:
        return user_role_names(obj)

    def get_permissions(self, obj) -> list[str]:
        if scope_of(obj) is None:
            return sorted(permission_codes_in_scope(obj, self._scope(obj)))
        return sorted(user_permission_codes(obj))

    def get_is_student(self, obj) -> bool:
        try:
            return obj.student_profile is not None
        except Exception:
            return False

    def get_is_teacher(self, obj) -> bool:
        try:
            return obj.teacher_profile is not None
        except Exception:
            return False

    def get_is_guardian(self, obj) -> bool:
        try:
            return obj.guardian_profile is not None
        except Exception:
            return False


class LoginSerializer(serializers.Serializer):
    email = serializers.EmailField()
    password = serializers.CharField(
        style={"input_type": "password"}, trim_whitespace=False
    )
