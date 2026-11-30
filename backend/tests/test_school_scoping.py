"""School-level isolation inside one organization (apps.core.tenancy): reads,
writes, permissions, role assignment and per-school timezones."""
import datetime
from decimal import Decimal

import pytest
from django.core.exceptions import ValidationError
from django.utils import timezone
from rest_framework.test import APIClient

from apps.academics.models import ClassLevel, Section
from apps.accounts.models import School, User
from apps.attendance.models import Attendance, Holiday
from apps.fees.models import Invoice, InvoiceItem
from apps.fees.services import mark_overdue
from apps.rbac.catalog import ROLE_PERMISSIONS
from apps.rbac.models import UserRole
from apps.students.models import Student
from tests.conftest import session_token

pytestmark = pytest.mark.django_db

AHEAD, BEHIND = "Pacific/Kiritimati", "Pacific/Pago_Pago"  # UTC+14 and UTC-11


def client_for(user, school=None):
    """Authenticates like the SPA does (through CookieJWTAuthentication)."""
    client = APIClient()
    token, _ = session_token(user)
    extra = {"HTTP_X_SCHOOL_ID": str(school.pk)} if school is not None else {}
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}", **extra)
    return client


@pytest.fixture
def group(tenant):
    """Turn the tenant into a two-school group; school B has its own class and student."""
    a = tenant.school
    b = School.objects.create(organization=tenant.org, name="Beta Campus", code="BC")
    grade_b = ClassLevel.objects.create(organization=tenant.org, school=b, name="Grade 8", order=8)
    section_b = Section.objects.create(organization=tenant.org, class_level=grade_b, name="A")
    student_b = Student.objects.create(
        organization=tenant.org, first_name="Bina", last_name="Gurung", admission_number="ADM-B1",
        academic_year=tenant.year, class_level=grade_b, section=section_b,
    )
    invoice_b = Invoice.objects.create(organization=tenant.org, student=student_b, number="INV-B1",
                                       issue_date=timezone.localdate(), total_amount=Decimal("500.00"))
    return {"a": a, "b": b, "grade_b": grade_b, "section_b": section_b, "student_b": student_b, "invoice_b": invoice_b}


def bound_user(tenant, email, *assignments):
    """A user whose roles are bound to schools: assignments = (role name, school)."""
    user = User.objects.create_user(email=email, password="x", organization=tenant.org, full_name=email)
    for role, school in assignments:
        UserRole.objects.create(user=user, role=tenant.roles[role], school=school)
    return user


def student_ids(client, path="/api/v1/students/"):
    res = client.get(path, {"page_size": 200})
    assert res.status_code == 200, res.content
    body = res.json()
    rows = body["results"] if isinstance(body, dict) and "results" in body else body
    return {r.get("id") or r.get("student_id") or r.get("student") for r in rows}


# --- writes: every new row lands in a school -----------------------------------

def test_new_rows_inherit_their_school(tenant, group):
    assert tenant.student.school_id == tenant.school.id         # the organization's only school (then)
    assert tenant.invoice.school_id == tenant.school.id
    assert InvoiceItem.objects.get(invoice=tenant.invoice).school_id == tenant.school.id
    assert group["section_b"].school_id == group["b"].id         # section <- its class
    assert group["student_b"].school_id == group["b"].id         # student <- section
    assert group["invoice_b"].school_id == group["b"].id         # invoice <- student


def test_bulk_create_is_stamped_too(tenant, group):
    Attendance.objects.bulk_create([
        Attendance(organization=tenant.org, student=group["student_b"], date=timezone.localdate(), status="present"),
    ])
    assert Attendance.all_objects.get(student=group["student_b"]).school_id == group["b"].id


def test_rows_in_the_active_school(tenant, group):
    res = client_for(tenant.users["Principal"], group["b"]).post(
        "/api/v1/holidays/", {"name": "Founders day", "start_date": "2026-12-01"}, format="json")
    assert res.status_code == 201, res.content
    assert Holiday.objects.get(pk=res.json()["id"]).school_id == group["b"].id


def test_student_cannot_be_created_as_shared_in_a_group(tenant, group):
    shared = ClassLevel.objects.create(organization=tenant.org, name="Shared", order=1)
    assert shared.school_id is None  # two schools and no request: organization-shared
    with pytest.raises(ValidationError):
        Student.objects.create(organization=tenant.org, first_name="X", admission_number="ADM-X",
                               academic_year=tenant.year, class_level=shared)


# --- reads ---------------------------------------------------------------------

def test_school_bound_staff_see_only_their_school(tenant, group):
    principal_a = bound_user(tenant, "pa@alpha.test", ("Principal", group["a"]))
    client = client_for(principal_a)
    ids = student_ids(client)
    assert str(tenant.student.id) in ids and str(group["student_b"].id) not in ids
    assert client.get(f"/api/v1/students/{group['student_b'].id}/").status_code == 404
    assert client.get(f"/api/v1/fees/invoices/{group['invoice_b'].id}/").status_code == 404
    assert client.get(f"/api/v1/fees/invoices/{tenant.invoice.id}/").status_code == 200


def test_hand_written_views_are_scoped_as_well(tenant, group):
    def names(user):
        body = client_for(user).get("/api/v1/fees/student-fees/").json()
        return {r["name"] for r in (body["results"] if isinstance(body, dict) else body)}

    assert "Bina Gurung" in names(tenant.users["Principal"])  # control: visible org-wide
    principal_a = bound_user(tenant, "pa@alpha.test", ("Principal", group["a"]))
    assert names(principal_a) == {"Asha Rai"}


def test_org_wide_principal_sees_all_and_can_narrow(tenant, group):
    principal = tenant.users["Principal"]
    both = student_ids(client_for(principal))
    assert {str(tenant.student.id), str(group["student_b"].id)} <= both
    only_b = student_ids(client_for(principal, group["b"]))
    assert str(group["student_b"].id) in only_b and str(tenant.student.id) not in only_b


def test_cannot_switch_into_a_school_you_have_no_role_in(tenant, group):
    principal_a = bound_user(tenant, "pa@alpha.test", ("Principal", group["a"]))
    assert client_for(principal_a, group["b"]).get("/api/v1/students/").status_code == 403


def test_cannot_reference_another_schools_rows(tenant, group):
    accountant_a = bound_user(tenant, "acc@alpha.test", ("Accountant", group["a"]))
    payload = {"issue_date": str(timezone.localdate()), "due_date": str(timezone.localdate())}
    res = client_for(accountant_a).post("/api/v1/fees/invoices/", {**payload, "student": str(group["student_b"].id)},
                                        format="json")
    assert res.status_code == 400 and "student" in res.json()
    own = client_for(accountant_a).post("/api/v1/fees/invoices/", {**payload, "student": str(tenant.student.id)},
                                        format="json")
    assert own.status_code == 201, own.content


def test_me_lists_the_switchable_schools(tenant, group):
    me = client_for(tenant.users["Principal"]).get("/api/v1/auth/me/").json()
    assert {s["id"] for s in me["schools"]} == {str(group["a"].id), str(group["b"].id)}
    assert me["active_school"] is None and me["can_view_all_schools"] is True
    me_a = client_for(bound_user(tenant, "pa@alpha.test", ("Principal", group["a"]))).get("/api/v1/auth/me/").json()
    assert [s["id"] for s in me_a["schools"]] == [str(group["a"].id)]
    assert me_a["active_school"] == str(group["a"].id) and me_a["can_view_all_schools"] is False


def test_cannot_create_records_in_or_edit_another_school(tenant, group):
    principal_a = bound_user(tenant, "pa@alpha.test", ("Principal", group["a"]))
    client = client_for(principal_a)
    res = client.post("/api/v1/academics/class-levels/", {"school": str(group["b"].id), "name": "Grade 1", "order": 1},
                      format="json")
    assert res.status_code == 400 and "school" in res.json()
    # The school profile follows the scope too (a School row isn't a tenant row).
    assert client.get("/api/v1/settings/school/", {"school": str(group["b"].id)}).status_code == 400
    assert client.get("/api/v1/settings/school/").json()["id"] == str(group["a"].id)
    assert client_for(tenant.users["Principal"], group["b"]).get("/api/v1/settings/school/").json()["id"] == str(group["b"].id)


# --- permissions ---------------------------------------------------------------

def test_school_bound_roles_apply_only_in_their_school(tenant, group):
    user = bound_user(tenant, "mixed@alpha.test", ("Principal", group["a"]), ("Teacher", group["b"]))
    principal, teacher = set(ROLE_PERMISSIONS["Principal"]), set(ROLE_PERMISSIONS["Teacher"])
    perms = lambda school=None: set(client_for(user, school).get("/api/v1/auth/me/").json()["permissions"])  # noqa: E731
    assert perms(group["a"]) == principal
    assert perms(group["b"]) == teacher
    assert perms() == principal & teacher  # ambiguous: never borrow A's powers for B's rows


def test_school_bound_admin_cannot_grant_org_wide_or_other_school_roles(tenant, group):
    principal_a = bound_user(tenant, "pa@alpha.test", ("Principal", group["a"]))
    target = User.objects.create_user(email="new@alpha.test", password="x", organization=tenant.org)
    client = client_for(principal_a)
    for school in (None, str(group["b"].id)):
        res = client.post("/api/v1/rbac/user-roles/", {"user": str(target.id), "role": str(tenant.roles["Teacher"].id),
                                                       "school": school}, format="json")
        assert res.status_code == 400, res.content
    ok = client.post("/api/v1/rbac/user-roles/", {"user": str(target.id), "role": str(tenant.roles["Teacher"].id),
                                                  "school": str(group["a"].id)}, format="json")
    assert ok.status_code == 201, ok.content


# --- time ----------------------------------------------------------------------

def _today(tz):
    return timezone.localdate(timezone=__import__("zoneinfo").ZoneInfo(tz))


def test_today_follows_the_schools_timezone(tenant, group):
    School.objects.filter(pk=group["a"].pk).update(timezone=BEHIND)
    School.objects.filter(pk=group["b"].pk).update(timezone=AHEAD)
    ahead_today = _today(AHEAD)  # always a later date than BEHIND's today
    principal = tenant.users["Principal"]
    assert client_for(principal, group["b"]).get("/api/v1/auth/me/").json()["school_timezone"] == AHEAD

    ok = client_for(principal, group["b"]).post("/api/v1/attendance/bulk/", {"date": str(ahead_today), "records": [
        {"student": str(group["student_b"].id), "status": "present"}]}, format="json")
    assert ok.status_code in (200, 201), ok.content
    future = client_for(principal, group["a"]).post("/api/v1/attendance/bulk/", {"date": str(ahead_today), "records": [
        {"student": str(tenant.student.id), "status": "present"}]}, format="json")
    assert future.status_code == 400 and "future" in str(future.json())


def test_overdue_job_uses_each_schools_calendar(tenant, group):
    School.objects.filter(pk=group["a"].pk).update(timezone=BEHIND)
    School.objects.filter(pk=group["b"].pk).update(timezone=AHEAD)
    due = _today(AHEAD) - datetime.timedelta(days=1)  # past in AHEAD, not yet in BEHIND
    Invoice.objects.filter(pk__in=[tenant.invoice.pk, group["invoice_b"].pk]).update(due_date=due, status="unpaid")
    mark_overdue()
    assert Invoice.objects.get(pk=group["invoice_b"].pk).status == "overdue"
    assert Invoice.objects.get(pk=tenant.invoice.pk).status == "unpaid"


def test_school_timezone_is_validated(tenant):
    res = client_for(tenant.users["Principal"]).patch("/api/v1/settings/school/", {"timezone": "Mars/Olympus"}, format="json")
    assert res.status_code == 400
    res = client_for(tenant.users["Principal"]).patch("/api/v1/settings/school/", {"timezone": "Asia/Kathmandu"}, format="json")
    assert res.status_code == 200 and res.json()["timezone"] == "Asia/Kathmandu"
