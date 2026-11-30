"""Fee operations: bulk billing, overdue marking, the student ledger and the
per-student fee roster."""
from datetime import timedelta
from decimal import Decimal

from django.db import transaction
from django.db.models import (
    Case,
    CharField,
    DecimalField,
    Exists,
    ExpressionWrapper,
    F,
    OuterRef,
    Q,
    Subquery,
    Sum,
    Value,
    When,
)
from django.db.models.functions import Coalesce
from django.utils import timezone

from apps.core.sequences import next_document_number
from apps.core.tenancy import school_timezones

from .models import FeeDiscount, Invoice, InvoiceItem, Payment

ZERO = Decimal("0")
OPEN = (Invoice.Status.UNPAID, Invoice.Status.PARTIAL, Invoice.Status.OVERDUE)


@transaction.atomic
def generate_invoices(*, organization_id, actor, students, structures, issue_date, due_date, billing_period):
    """One invoice per student for `billing_period`, with an item per applicable
    fee structure (structures without a class apply to every class).

    Idempotent: students already billed for the period (by a non-cancelled
    invoice) are skipped, so a run can safely be repeated.
    """
    already = set(
        Invoice.objects.filter(
            organization_id=organization_id, billing_period=billing_period, student__in=students,
        ).exclude(status=Invoice.Status.CANCELLED).values_list("student_id", flat=True)
    )
    created, skipped, empty = [], [], []
    for student in students:
        if student.id in already:
            skipped.append(student)
            continue
        lines = [
            s for s in structures
            if s.class_level_id in (None, student.class_level_id)
            and s.academic_year_id == student.academic_year_id
        ]
        if not lines:
            empty.append(student)
            continue
        invoice = Invoice.objects.create(
            organization_id=organization_id, school_id=student.school_id, student=student,
            number=next_document_number(organization_id, "INV"), billing_period=billing_period,
            issue_date=issue_date, due_date=due_date, created_by=actor, updated_by=actor,
        )
        InvoiceItem.objects.bulk_create([
            InvoiceItem(
                organization_id=organization_id, invoice=invoice, category=s.category,
                description=s.name, quantity=1, unit_price=s.amount, amount=s.amount,
                created_by=actor, updated_by=actor,
            )
            for s in lines
        ])
        invoice.total_amount = sum((s.amount for s in lines), ZERO)
        invoice.save(update_fields=["total_amount"])
        invoice.recalculate()
        created.append(invoice)
    return {"created": created, "skipped": skipped, "no_applicable_fees": empty}


def mark_overdue(organization_id=None):
    """Flip open invoices whose due date has passed to OVERDUE. Returns count.

    "Passed" is judged by each school's own calendar day (School.timezone)."""
    count = 0
    for tz, in_zone in school_timezones(organization_id):
        qs = Invoice.objects.filter(in_zone).filter(
            status__in=(Invoice.Status.UNPAID, Invoice.Status.PARTIAL),
            due_date__lt=timezone.localdate(timezone=tz),
        )
        if organization_id:
            qs = qs.filter(organization_id=organization_id)
        count += qs.update(status=Invoice.Status.OVERDUE, updated_at=timezone.now())
    return count


def apply_late_fees(organization_id=None):
    """Add the school's late fee (Settings → Fees) once to each open invoice that is
    past its due date by more than the grace period. Returns how many were charged.

    A fixed fee adds `late_fee_amount`; a percentage fee charges that percent of
    the balance outstanding at the time.
    """
    from apps.orgsettings.services import org_settings

    orgs = Invoice.objects.filter(status__in=OPEN, due_date__isnull=False)
    if organization_id:
        orgs = orgs.filter(organization_id=organization_id)
    charged = 0
    for org_id in orgs.values_list("organization_id", flat=True).distinct():
        cfg = org_settings(org_id)["fees"]
        amount = Decimal(str(cfg["late_fee_amount"] or 0))
        if not cfg["late_fee_enabled"] or amount <= 0:
            continue
        due = Invoice.objects.none()
        for tz, in_zone in school_timezones(org_id):  # each school's own "today"
            cutoff = timezone.localdate(timezone=tz) - timedelta(days=int(cfg["grace_period_days"] or 0))
            due = due | Invoice.objects.filter(in_zone, organization_id=org_id, status__in=OPEN, due_date__lt=cutoff)
        due = due.exclude(items__is_late_fee=True, items__is_active=True).distinct()
        for inv in due:
            with transaction.atomic():
                inv = Invoice.objects.select_for_update().get(pk=inv.pk)
                inv.recalculate(commit=False)
                if inv.balance <= 0 or inv.items.filter(is_late_fee=True, is_active=True).exists():
                    continue
                fee = amount if cfg["late_fee_type"] == "fixed" else (inv.balance * amount / 100).quantize(Decimal("0.01"))
                if fee <= 0:
                    continue
                InvoiceItem.objects.create(
                    organization_id=org_id, invoice=inv, description=f"Late fee (due {inv.due_date})",
                    quantity=1, unit_price=fee, amount=fee, is_late_fee=True,
                )
                inv.total_amount = inv.items.filter(is_active=True).aggregate(t=Sum("amount"))["t"] or ZERO
                inv.recalculate(commit=False)
                inv.save(update_fields=["total_amount", "discount_amount", "paid_amount", "status", "updated_at"])
                charged += 1
    return charged


def ledger(student):
    """Chronological debits/credits with a running balance (what the student owes)."""
    entries = []
    for inv in Invoice.objects.filter(student=student).exclude(status=Invoice.Status.CANCELLED):
        entries.append((inv.issue_date, inv.created_at, "invoice", inv.number, inv.total_amount, ZERO,
                        f"Invoice {inv.billing_period}".strip()))
    for d in FeeDiscount.objects.filter(
        invoice__student=student, status=FeeDiscount.Status.APPROVED
    ).select_related("invoice"):
        when = timezone.localtime(d.decided_at).date() if d.decided_at else d.created_at.date()
        entries.append((when, d.created_at, "discount", d.invoice.number, ZERO, d.amount, d.reason))
    for p in Payment.objects.filter(invoice__student=student).select_related("invoice"):
        when = timezone.localtime(p.paid_at).date()
        entries.append((when, p.created_at, "payment", p.receipt_number, ZERO, p.amount,
                        f"{p.get_method_display()} for {p.invoice.number}"))
        if p.is_reversed:
            entries.append((timezone.localtime(p.updated_at).date(), p.updated_at, "reversal",
                            p.receipt_number, p.amount, ZERO, p.reversed_reason or "Payment reversed"))
    entries.sort(key=lambda e: (e[0], e[1]))
    balance, rows = ZERO, []
    for date, _, kind, ref, debit, credit, note in entries:
        balance += debit - credit
        rows.append({
            "date": str(date), "type": kind, "reference": ref, "description": note,
            "debit": float(debit), "credit": float(credit), "balance": float(balance),
        })
    return rows


def _sum(qs, field):
    return Coalesce(
        Subquery(
            qs.filter(student=OuterRef("pk")).order_by().values("student")
            .annotate(t=Sum(field)).values("t"),
            output_field=DecimalField(max_digits=14, decimal_places=2),
        ),
        Value(ZERO),
    )


def annotate_student_fees(students):
    """Add billed / discount / paid / due / next_due_date to a Student queryset."""
    invoices = Invoice.objects.exclude(status=Invoice.Status.CANCELLED)
    next_due = (
        Invoice.objects.filter(student=OuterRef("pk"), status__in=OPEN, due_date__isnull=False)
        .order_by("due_date").values("due_date")[:1]
    )
    overdue = Invoice.objects.filter(student=OuterRef("pk"), status=Invoice.Status.OVERDUE)
    money = DecimalField(max_digits=14, decimal_places=2)
    return students.annotate(
        billed=_sum(invoices, "total_amount"),
        discount=_sum(invoices, "discount_amount"),
        paid=_sum(invoices, "paid_amount"),
        next_due_date=Subquery(next_due),
        has_overdue=Exists(overdue),
    ).annotate(
        due=ExpressionWrapper(F("billed") - F("discount") - F("paid"), output_field=money),
    ).annotate(
        # Same rules as fee_status(), in SQL so the roster can filter / sort / page in the database.
        fee_status=Case(
            When(billed=0, then=Value("no_fees")),
            When(Q(due__lte=0) & Q(paid=0) & Q(discount__gt=0), then=Value("waived")),
            When(due__lte=0, then=Value("paid")),
            When(has_overdue=True, then=Value("overdue")),
            When(paid__gt=0, then=Value("partial")),
            default=Value("due"),
            output_field=CharField(),
        ),
    )


def fee_status(row):
    due = row.billed - row.discount - row.paid
    if row.billed == 0:
        return "no_fees"
    if due <= 0:
        return "waived" if row.paid == 0 and row.discount > 0 else "paid"
    if row.has_overdue:
        return "overdue"
    return "partial" if row.paid > 0 else "due"
