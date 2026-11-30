from django.db import transaction
from django.db.models import Count, OuterRef, Q, Subquery
from django.utils import timezone
from drf_spectacular.utils import extend_schema, inline_serializer
from rest_framework import mixins, serializers, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.audit.services import record_audit
from apps.core.pagination import DefaultPagination
from apps.core.sequences import next_document_number
from apps.core.viewsets import TenantModelViewSet

from . import services
from .models import Notice, NoticeReceipt, Notification
from .serializers import MyNoticeSerializer, NoticeSerializer, NotificationSerializer

_MANAGE = {
    "list": "notice.manage",
    "retrieve": "notice.manage",
    "recipients": "notice.manage",
    "stats": "notice.manage",
    "create": "notice.manage",
    "update": "notice.manage",
    "partial_update": "notice.manage",
    "destroy": "notice.manage",
    "publish": "notice.publish",
    "archive": "notice.publish",
}


class NoticeViewSet(TenantModelViewSet):
    """Staff-side notice management. Readers use /me/notices/."""

    queryset = Notice.objects.select_related("published_by", "created_by").prefetch_related(
        "target_class_levels", "target_sections", "attachments"
    ).annotate(
        read_count=Count("receipts", distinct=True),
        acknowledged_count=Count("receipts", filter=Q(receipts__acknowledged_at__isnull=False), distinct=True),
    ).order_by("-pinned", "-created_at")
    serializer_class = NoticeSerializer
    audit_label = "notice"
    permission_required = _MANAGE
    filterset_fields = {
        "status": ["exact"], "category": ["exact"], "priority": ["exact"], "audience": ["exact"],
        "pinned": ["exact"], "publish_at": ["date__gte", "date__lte"],
    }
    search_fields = ["title", "summary", "code", "category", "published_by__full_name"]
    ordering_fields = ["code", "title", "category", "priority", "status", "publish_at", "published_by__full_name",
                       "created_at"]

    @extend_schema(operation_id="v1_notices_stats", responses=inline_serializer("NoticeStats", {
        "total": serializers.IntegerField(), "by_status": serializers.DictField(child=serializers.IntegerField()),
        "high_priority": serializers.IntegerField(), "awaiting_acknowledgement": serializers.IntegerField(),
    }))
    @action(detail=False, methods=["get"], filter_backends=[], pagination_class=None)
    def stats(self, request):
        """Notice board summary over every notice."""
        qs = Notice.objects.filter(pk__in=self.get_queryset().values("pk"))
        return Response({
            "total": qs.count(),
            "by_status": dict(qs.values_list("status").annotate(n=Count("pk")).order_by()),
            "high_priority": qs.exclude(status=Notice.Status.ARCHIVED).filter(priority__in=("high", "urgent")).count(),
            "awaiting_acknowledgement": qs.filter(status=Notice.Status.PUBLISHED, requires_acknowledgement=True).count(),
        })

    @transaction.atomic
    def perform_create(self, serializer):
        super().perform_create(serializer, code=next_document_number(self._require_org(), "NTC"))

    def perform_destroy(self, instance):
        if instance.status != Notice.Status.DRAFT:
            raise ValidationError("Only drafts can be deleted; archive published notices.")
        super().perform_destroy(instance)

    @action(detail=True, methods=["post"])
    def publish(self, request, pk=None):
        """Publish now, or schedule if publish_at is in the future."""
        notice = self.get_object()
        if notice.status in (Notice.Status.PUBLISHED, Notice.Status.ARCHIVED):
            raise ValidationError(f"Notice is already {notice.status}.")
        now = timezone.now()
        scheduled = notice.publish_at is not None and notice.publish_at > now
        notice.status = Notice.Status.SCHEDULED if scheduled else Notice.Status.PUBLISHED
        notice.publish_at = notice.publish_at or now
        notice.published_by = request.user
        notice.updated_by = request.user
        notice.save(update_fields=["status", "publish_at", "published_by", "updated_by", "updated_at"])
        sent = 0 if scheduled else services.notify_notice(notice)
        record_audit(action=f"notice.{notice.status}", actor=request.user, instance=notice,
                     request=request, organization=request.user.organization,
                     changes={"notified": sent})
        return Response({**NoticeSerializer(notice).data, "notified": sent})

    @action(detail=True, methods=["post"])
    def archive(self, request, pk=None):
        notice = self.get_object()
        notice.status = Notice.Status.ARCHIVED
        notice.updated_by = request.user
        notice.save(update_fields=["status", "updated_by", "updated_at"])
        record_audit(action="notice.archive", actor=request.user, instance=notice,
                     request=request, organization=request.user.organization)
        return Response(NoticeSerializer(notice).data)

    @action(detail=True, methods=["get"])
    def recipients(self, request, pk=None):
        """Audience with read / acknowledged state, plus totals."""
        notice = self.get_object()
        receipts = NoticeReceipt.objects.filter(notice=notice, user=OuterRef("pk"))
        users = services.audience_users(notice).select_related(
            "student_profile__class_level", "student_profile__section", "teacher_profile", "guardian_profile",
        ).annotate(
            read_at=Subquery(receipts.values("read_at")[:1]),
            acknowledged_at=Subquery(receipts.values("acknowledged_at")[:1]),
        ).order_by("full_name", "email")
        total = users.count()
        read = NoticeReceipt.objects.filter(notice=notice, user__in=users).count()
        acked = NoticeReceipt.objects.filter(notice=notice, user__in=users, acknowledged_at__isnull=False).count()
        paginator = DefaultPagination()
        page = paginator.paginate_queryset(users, request, view=self)
        response = paginator.get_paginated_response([
            {"user": str(u.id), "name": u.full_name or u.email, "email": u.email, **_role(u),
             "read_at": u.read_at, "acknowledged_at": u.acknowledged_at}
            for u in page
        ])
        response.data["stats"] = {"total": total, "read": read, "unread": total - read, "acknowledged": acked}
        return response


def _role(user):
    """Reader's role and (for students) class, for the recipients list."""
    student = getattr(user, "student_profile", None) if hasattr(user, "student_profile") else None
    if student:
        cls = " ".join(filter(None, [student.class_level.name if student.class_level_id else "",
                                     student.section.name if student.section_id else ""]))
        return {"role": "student", "class_section": cls}
    if hasattr(user, "guardian_profile"):
        return {"role": "parent", "class_section": ""}
    if hasattr(user, "teacher_profile"):
        return {"role": "teacher", "class_section": ""}
    return {"role": "staff", "class_section": ""}


class MyNoticeViewSet(mixins.ListModelMixin, mixins.RetrieveModelMixin, viewsets.GenericViewSet):
    """Notices the current user may read, with their own read/ack state."""

    serializer_class = MyNoticeSerializer
    permission_classes = [IsAuthenticated]
    filterset_fields = ["category", "priority", "pinned"]
    search_fields = ["title", "summary"]

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return Notice.objects.none()
        user = self.request.user
        mine = NoticeReceipt.objects.filter(notice=OuterRef("pk"), user=user)
        qs = services.visible_notices(user).select_related("published_by").prefetch_related("attachments").annotate(
            read_at=Subquery(mine.values("read_at")[:1]),
            acknowledged_at=Subquery(mine.values("acknowledged_at")[:1]),
        )
        unread = self.request.query_params.get("unread")
        if unread in ("1", "true"):
            qs = qs.filter(read_at__isnull=True)
        return qs.order_by("-pinned", "-publish_at")

    def retrieve(self, request, *args, **kwargs):
        notice = self.get_object()
        NoticeReceipt.objects.get_or_create(notice=notice, user=request.user)  # opening = reading
        return Response(self.get_serializer(self.get_queryset().get(pk=notice.pk)).data)

    @action(detail=True, methods=["post"])
    def acknowledge(self, request, pk=None):
        notice = self.get_object()
        receipt, _ = NoticeReceipt.objects.get_or_create(notice=notice, user=request.user)
        if receipt.acknowledged_at is None:
            receipt.acknowledged_at = timezone.now()
            receipt.save(update_fields=["acknowledged_at", "updated_at"])
        return Response({"acknowledged_at": receipt.acknowledged_at})


# Inbox tabs (besides "all"); each is a filter on the user's notifications.
_TABS = {
    "unread": Q(read_at__isnull=True),
    "urgent": Q(priority="urgent"),
    "approvals": Q(category=Notification.Category.APPROVALS) | Q(type=Notification.Type.APPROVAL),
    "fees": Q(category=Notification.Category.FEES),
    "system": Q(category__in=(Notification.Category.SYSTEM, Notification.Category.SECURITY)),
    "archived": Q(archived_at__isnull=False),
}


class NotificationViewSet(mixins.ListModelMixin, viewsets.GenericViewSet):
    """The current user's notifications. ?status=unread|read|archived (default: not archived)."""

    serializer_class = NotificationSerializer
    permission_classes = [IsAuthenticated]
    filterset_fields = ["category", "type", "priority"]
    search_fields = ["title", "body", "related_type"]
    ordering = ["-created_at"]

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return Notification.objects.none()
        qs = Notification.objects.filter(user=self.request.user)
        params = self.request.query_params
        tab = params.get("tab")
        if tab in _TABS:
            qs = qs.filter(_TABS[tab])
        status = params.get("status")
        if status == "archived" or tab == "archived":
            qs = qs.filter(archived_at__isnull=False)
        else:
            qs = qs.filter(archived_at__isnull=True)
            if status == "unread":
                qs = qs.filter(read_at__isnull=True)
            elif status == "read":
                qs = qs.filter(read_at__isnull=False)
        if params.get("created_within_days", "").isdigit():
            qs = qs.filter(created_at__gte=timezone.now() - timezone.timedelta(days=int(params["created_within_days"])))
        return qs

    @extend_schema(operation_id="v1_me_notifications_stats", responses=inline_serializer("NotificationStats", {
        tab: serializers.IntegerField() for tab in ("all", *_TABS)}))
    @action(detail=False, methods=["get"], filter_backends=[], pagination_class=None)
    def stats(self, request):
        """Counts behind the inbox tabs and summary cards."""
        mine = Notification.objects.filter(user=request.user)
        live = mine.filter(archived_at__isnull=True)
        counts = {"all": live.count(), "archived": mine.filter(archived_at__isnull=False).count()}
        counts.update({tab: live.filter(q).count() for tab, q in _TABS.items() if tab != "archived"})
        return Response(counts)

    def _mine(self, pk):
        n = Notification.objects.filter(user=self.request.user, pk=pk).first()
        if n is None:
            from django.http import Http404
            raise Http404
        return n

    @action(detail=False, methods=["get"], url_path="unread-count")
    def unread_count(self, request):
        n = Notification.objects.filter(user=request.user, read_at__isnull=True, archived_at__isnull=True).count()
        return Response({"unread": n})

    @action(detail=True, methods=["post"])
    def read(self, request, pk=None):
        n = self._mine(pk)
        if n.read_at is None:
            n.read_at = timezone.now()
            n.save(update_fields=["read_at", "updated_at"])
        return Response(NotificationSerializer(n).data)

    @action(detail=True, methods=["post"])
    def unread(self, request, pk=None):
        n = self._mine(pk)
        n.read_at = None
        n.save(update_fields=["read_at", "updated_at"])
        return Response(NotificationSerializer(n).data)

    @action(detail=True, methods=["post"])
    def unarchive(self, request, pk=None):
        n = self._mine(pk)
        n.archived_at = None
        n.save(update_fields=["archived_at", "updated_at"])
        return Response(NotificationSerializer(n).data)

    @action(detail=False, methods=["post"], url_path="read-all")
    def read_all(self, request):
        n = Notification.objects.filter(user=request.user, read_at__isnull=True).update(read_at=timezone.now())
        return Response({"marked": n})

    @action(detail=True, methods=["post"])
    def archive(self, request, pk=None):
        n = self._mine(pk)
        n.archived_at = n.archived_at or timezone.now()
        n.read_at = n.read_at or n.archived_at
        n.save(update_fields=["archived_at", "read_at", "updated_at"])
        return Response(NotificationSerializer(n).data)
