"""Give existing tenant rows a school, so school scoping (apps.core.tenancy) has
something to scope by. New rows are stamped automatically from now on.

  * Organization with exactly one school: every row belongs to it. (Without this,
    adding a second school later would expose all existing rows to it as
    "shared".)
  * Organization with several schools: rows inherit from their parent, in
    dependency order (section <- class, invoice <- student, item <- invoice ...).
    Top-level rows with nothing to inherit from stay organization-shared; give
    them a school from the admin if they belong to one.

Mirrors the SCHOOL_FROM declarations on the models (frozen here, as migrations
must not import live model code).
"""
from django.db import migrations
from django.db.models import OuterRef, Subquery
from django.db.models.functions import Coalesce

# (app, model, parent FK names in priority order), parents before children.
DERIVED = [
    ("academics", "Section", ("class_level",)),
    ("academics", "ClassSubject", ("class_level", "academic_year")),
    ("academics", "SyllabusUnit", ("class_level", "subject")),
    ("students", "Student", ("section", "class_level")),
    ("students", "StudentDocument", ("student",)),
    ("students", "StudentHistory", ("student",)),
    ("attendance", "Attendance", ("student",)),
    ("guardians", "StudentGuardian", ("student",)),
    ("helpdesk", "Ticket", ("related_student",)),
    ("exams", "Exam", ("academic_year",)),
    ("exams", "ExamSubject", ("exam", "class_level")),
    ("exams", "GradeBand", ("scale",)),
    ("exams", "Mark", ("exam_subject", "student")),
    ("fees", "FeeStructure", ("class_level", "academic_year")),
    ("fees", "Invoice", ("student",)),
    ("fees", "InvoiceItem", ("invoice",)),
    ("fees", "FeeDiscount", ("invoice",)),
    ("fees", "Payment", ("invoice",)),
    ("finance", "SalaryStructure", ("teacher",)),
    ("finance", "Payslip", ("run", "teacher")),
    ("finance", "Expense", ("payroll_run", "vendor")),
    ("lms", "Assignment", ("section", "class_level")),
    ("lms", "LessonPlan", ("section", "class_level")),
    ("lms", "Material", ("section", "class_level")),
    ("lms", "Submission", ("assignment", "student")),
    ("teachers", "StaffAttendance", ("teacher",)),
    ("teachers", "TeacherAssignment", ("section", "class_level")),
    ("timetable", "RoutineEntry", ("section",)),
]


def _tenant_models(apps):
    for model in apps.get_models():
        names = {f.name for f in model._meta.fields}
        if {"organization", "school"} <= names and model._meta.get_field("organization").related_model._meta.label == "accounts.Organization":
            yield model


def backfill(apps, schema_editor):
    School = apps.get_model("accounts", "School")
    by_org = {}
    for org_id, school_id in School.objects.filter(is_active=True).values_list("organization_id", "id"):
        by_org.setdefault(org_id, []).append(school_id)

    single = {org: ids[0] for org, ids in by_org.items() if len(ids) == 1}
    for model in _tenant_models(apps):
        for org_id, school_id in single.items():
            model.objects.filter(organization_id=org_id, school__isnull=True).update(school_id=school_id)

    multi = [org for org, ids in by_org.items() if len(ids) > 1]
    if not multi:
        return
    for app_label, name, parents in DERIVED:
        model = apps.get_model(app_label, name)
        sources = []
        for path in parents:
            parent_model = model._meta.get_field(path).related_model
            sources.append(Subquery(parent_model.objects.filter(pk=OuterRef(f"{path}_id")).values("school_id")[:1]))
        value = sources[0] if len(sources) == 1 else Coalesce(*sources)
        model.objects.filter(organization_id__in=multi, school__isnull=True).update(school_id=value)


class Migration(migrations.Migration):
    dependencies = [
        ("core", "0001_initial"),
        ("accounts", "0004_school_timezone_and_device_throttling"),
        ("academics", "0002_class_subject_syllabus_and_metadata"),
        ("attendance", "0002_holidays_and_soft_delete_safe_uniqueness"),
        ("communications", "0003_notification_email"),
        ("exams", "0002_schedule_rooms_components_and_grading"),
        ("fees", "0003_invoiceitem_is_late_fee"),
        ("finance", "0001_initial"),
        ("guardians", "0003_guardian_notes"),
        ("helpdesk", "0001_initial"),
        ("lms", "0001_initial"),
        ("students", "0006_student_documents"),
        ("teachers", "0003_teacher_career_fields"),
        ("timetable", "0001_initial"),
    ]

    operations = [migrations.RunPython(backfill, migrations.RunPython.noop)]
