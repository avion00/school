"""Server-side lists: the stats endpoints behind the summary cards, and the
filters / ordering the list screens now rely on instead of loading every row."""
import datetime
from decimal import Decimal

import pytest
from django.utils import timezone

from apps.communications.models import Notice, Notification
from apps.fees.models import Invoice, Payment
from apps.finance.models import Expense
from apps.guardians.models import Guardian, StudentGuardian
from apps.helpdesk.models import Ticket
from apps.students.models import Student

pytestmark = pytest.mark.django_db
TODAY = timezone.localdate()


def rows(res):
    assert res.status_code == 200, res.content
    body = res.json()
    return body["results"] if isinstance(body, dict) and "results" in body else body


@pytest.fixture
def principal(api, tenant):
    return api(tenant.users["Principal"])


# --- students ------------------------------------------------------------------

def test_student_stats_and_server_filters(principal, tenant):
    Student.objects.create(organization=tenant.org, first_name="Zed", last_name="Lama", admission_number="ADM-2",
                           academic_year=tenant.year, class_level=tenant.other_grade, status="inactive")
    stats = principal.get("/api/v1/students/stats/").json()
    assert stats["total"] == 2 and stats["by_status"]["active"] == 1 and stats["by_status"]["inactive"] == 1
    assert {c["name"]: c["count"] for c in stats["by_class"]} == {"Grade 8": 1, "Grade 9": 1}

    assert [r["admission_number"] for r in rows(principal.get("/api/v1/students/", {"status": "inactive"}))] == ["ADM-2"]
    names = [r["first_name"] for r in rows(principal.get("/api/v1/students/", {"ordering": "-first_name"}))]
    assert names == ["Zed", "Asha"]
    assert rows(principal.get("/api/v1/students/", {"section__name": "A"}))[0]["admission_number"] == "ADM-1"


def test_student_search_matches_guardian_name(principal, tenant):
    g = Guardian.objects.create(organization=tenant.org, full_name="Kamala Thapa")
    StudentGuardian.objects.create(organization=tenant.org, student=tenant.student, guardian=g, relation="mother")
    assert [r["admission_number"] for r in rows(principal.get("/api/v1/students/", {"search": "Kamala"}))] == ["ADM-1"]


def test_teacher_sees_stats_only_for_their_students(api, tenant):
    Student.objects.create(organization=tenant.org, first_name="Other", admission_number="ADM-9",
                           academic_year=tenant.year, class_level=tenant.other_grade)
    stats = api(tenant.users["Teacher"]).get("/api/v1/students/stats/").json()
    assert stats["total"] == 1


# --- guardians -----------------------------------------------------------------

def test_guardian_stats_filters_and_children_ordering(principal, tenant):
    one = Guardian.objects.create(organization=tenant.org, full_name="One Child", occupation="Farmer")
    two = Guardian.objects.create(organization=tenant.org, full_name="Two Children", occupation="Teacher", status="inactive")
    sibling = Student.objects.create(organization=tenant.org, first_name="Sib", admission_number="ADM-3",
                                     academic_year=tenant.year, class_level=tenant.other_grade)
    StudentGuardian.objects.create(organization=tenant.org, student=tenant.student, guardian=one, relation="father")
    for s in (tenant.student, sibling):
        StudentGuardian.objects.create(organization=tenant.org, student=s, guardian=two, relation="mother")

    stats = principal.get("/api/v1/guardians/stats/").json()
    assert stats["total"] == 2 and stats["with_multiple_children"] == 1
    assert stats["by_occupation"] == {"Farmer": 1, "Teacher": 1} and stats["classes"] == ["Grade 8", "Grade 9"]

    in_grade_9 = rows(principal.get("/api/v1/guardians/", {"student_links__student__class_level__name": "Grade 9"}))
    assert [r["full_name"] for r in in_grade_9] == ["Two Children"]
    by_kids = rows(principal.get("/api/v1/guardians/", {"ordering": "-children_count"}))
    assert [r["full_name"] for r in by_kids] == ["Two Children", "One Child"]
    # a guardian matching through two children is listed once
    assert len(rows(principal.get("/api/v1/guardians/", {"search": "Children"}))) == 1


# --- fees ----------------------------------------------------------------------

def _pay(tenant, invoice, amount, days_ago=0, reversed_=False, method="cash"):
    Payment.objects.create(organization=tenant.org, invoice=invoice, amount=Decimal(amount), method=method,
                           receipt_number=f"RCP-{Payment.objects.count() + 1}", is_reversed=reversed_,
                           paid_at=timezone.now() - datetime.timedelta(days=days_ago))


def test_invoice_stats_and_balance_ordering(principal, tenant):
    Invoice.objects.filter(pk=tenant.invoice.pk).update(paid_amount=Decimal("400"), status="partial")
    Invoice.objects.create(organization=tenant.org, student=tenant.student, number="INV-2",
                           issue_date=TODAY, total_amount=Decimal("300"), status="unpaid")
    Invoice.objects.create(organization=tenant.org, student=tenant.student, number="INV-3", issue_date=TODAY,
                           total_amount=Decimal("999"), status="cancelled")
    stats = principal.get("/api/v1/fees/invoices/stats/").json()
    assert stats["count"] == 3 and stats["by_status"] == {"partial": 1, "unpaid": 1, "cancelled": 1}
    assert Decimal(stats["billed"]) == 1300 and Decimal(stats["collected"]) == 400
    assert Decimal(stats["outstanding"]) == 900  # cancelled invoices add no money
    ordered = [r["number"] for r in rows(principal.get("/api/v1/fees/invoices/", {"ordering": "balance_due"}))]
    assert ordered.index("INV-2") < ordered.index("INV-1")  # 300 due before 600 due
    assert [r["number"] for r in rows(principal.get(
        "/api/v1/fees/invoices/", {"student__class_level__name": "Grade 9"}))] == []


def test_payment_stats_and_date_range(principal, tenant):
    _pay(tenant, tenant.invoice, "100", method="cash")
    _pay(tenant, tenant.invoice, "50", method="bank", days_ago=40)
    _pay(tenant, tenant.invoice, "70", reversed_=True)
    stats = principal.get("/api/v1/fees/payments/stats/").json()
    assert stats["count"] == 2 and stats["reversed"] == 1 and Decimal(stats["total"]) == 150
    assert {k: Decimal(v) for k, v in stats["by_method"].items()} == {"cash": 100, "bank": 50}
    recent = rows(principal.get("/api/v1/fees/payments/", {"paid_at__date__gte": str(TODAY - datetime.timedelta(days=7))}))
    assert len(recent) == 2


def test_fee_roster_status_filter_and_stats(principal, tenant):
    unpaid = Student.objects.create(organization=tenant.org, first_name="Due", admission_number="ADM-4",
                                    academic_year=tenant.year, class_level=tenant.grade)
    Invoice.objects.create(organization=tenant.org, student=unpaid, number="INV-4", issue_date=TODAY,
                           total_amount=Decimal("200"), status="unpaid")
    Invoice.objects.filter(pk=tenant.invoice.pk).update(paid_amount=Decimal("1000"), status="paid")

    due = rows(principal.get("/api/v1/fees/student-fees/", {"status": "due"}))
    assert [r["name"] for r in due] == ["Due"]
    ordered = rows(principal.get("/api/v1/fees/student-fees/", {"ordering": "-due"}))
    assert ordered[0]["name"] == "Due"
    stats = principal.get("/api/v1/fees/student-fees/stats/").json()
    assert stats["students"] == 2 and stats["by_status"] == {"paid": 1, "due": 1}
    assert stats["paid"] == 1000 and stats["due"] == 200
    assert [d["name"] for d in stats["top_dues"]] == ["Due"]


def test_expense_stats(api, tenant):
    accountant = api(tenant.users["Principal"])
    for amount, cat, status in (("100", "rent", "paid"), ("40", "internet", "pending"), ("999", "rent", "rejected")):
        Expense.objects.create(organization=tenant.org, code=f"EXP-{amount}", category=cat, amount=Decimal(amount),
                               description="x", expense_date=TODAY, status=status)
    stats = accountant.get("/api/v1/finance/expenses/stats/").json()
    assert Decimal(stats["total"]) == 140  # rejected excluded
    assert {k: Decimal(v) for k, v in stats["by_category"].items()} == {"rent": 100, "internet": 40}
    assert stats["by_status"] == {"paid": 1, "pending": 1, "rejected": 1}
    assert [r["code"] for r in rows(accountant.get("/api/v1/finance/expenses/", {"ordering": "-amount"}))][0] == "EXP-999"


# --- help desk -----------------------------------------------------------------

def _ticket(tenant, requester, **kw):
    t = Ticket(organization=tenant.org, requester=requester, subject="Help", description="...", **kw)
    t.code = f"TKT-{Ticket.objects.count() + 1}"
    t.set_sla()
    t.save()
    return t


def test_helpdesk_inbox_filters_and_stats(principal, tenant):
    overdue = _ticket(tenant, tenant.users["Student"], priority="urgent")
    Ticket.objects.filter(pk=overdue.pk).update(due_at=timezone.now() - datetime.timedelta(hours=1))
    _ticket(tenant, tenant.users["Teacher"], priority="low", assignee=tenant.users["Principal"])
    done = _ticket(tenant, tenant.users["Teacher"], status="resolved")
    Ticket.objects.filter(pk=done.pk).update(first_response_at=timezone.now(), resolved_at=timezone.now())

    codes = lambda **p: {r["code"] for r in rows(principal.get("/api/v1/helpdesk/tickets/", p))}  # noqa: E731
    assert codes(sla="overdue") == {overdue.code}
    assert codes(unassigned=1) == {overdue.code, done.code}
    assert codes(requester_role="Student") == {overdue.code}
    assert len(codes(requester_role="Teacher")) == 2

    stats = principal.get("/api/v1/helpdesk/tickets/stats/").json()
    assert stats["total"] == 3 and stats["overdue"] == 1 and stats["resolved_today"] == 1
    assert stats["by_requester_role"]["Teacher"] == 2 and len(stats["trend"]) == 14


# --- notices and notifications -----------------------------------------------------

def test_notice_stats_and_date_filter(principal, tenant):
    Notice.objects.create(organization=tenant.org, code="NTC-1", title="Old", status="published", priority="urgent",
                          publish_at=timezone.now() - datetime.timedelta(days=30), requires_acknowledgement=True)
    Notice.objects.create(organization=tenant.org, code="NTC-2", title="Draft", status="draft")
    stats = principal.get("/api/v1/notices/stats/").json()
    assert stats == {"total": 2, "by_status": {"published": 1, "draft": 1}, "high_priority": 1, "awaiting_acknowledgement": 1}
    recent = rows(principal.get("/api/v1/notices/", {"publish_at__date__gte": str(TODAY - datetime.timedelta(days=7))}))
    assert recent == []


def test_notification_tabs_and_counts(api, tenant):
    user = tenant.users["Teacher"]
    make = lambda **kw: Notification.objects.create(organization=tenant.org, user=user, title="n", **kw)  # noqa: E731
    make(category="fees")
    make(category="approvals", read_at=timezone.now())
    make(priority="urgent", category="system")
    make(category="fees", archived_at=timezone.now())
    client = api(user)
    assert client.get("/api/v1/me/notifications/stats/").json() == {
        "all": 3, "unread": 2, "urgent": 1, "approvals": 1, "fees": 1, "system": 1, "archived": 1}
    assert len(rows(client.get("/api/v1/me/notifications/", {"tab": "fees"}))) == 1
    assert len(rows(client.get("/api/v1/me/notifications/", {"tab": "archived"}))) == 1
    assert len(rows(client.get("/api/v1/me/notifications/", {"tab": "unread", "category": "system"}))) == 1
