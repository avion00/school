"""Student records (school.md §7.3).

Constraints enforce real-world rules (school.md §8.2):
  - admission_number unique per organization
  - roll_number unique per (organization, class_level, section, academic_year)
"""
from django.conf import settings
from django.db import models

from apps.core.models import TenantBaseModel


class Student(TenantBaseModel):
    SCHOOL_FROM = ("section", "class_level")  # inherit the school (apps.core.tenancy)
    SCHOOL_REQUIRED = True

    class Gender(models.TextChoices):
        MALE = "male", "Male"
        FEMALE = "female", "Female"
        OTHER = "other", "Other"

    class Status(models.TextChoices):
        ACTIVE = "active", "Active"
        GRADUATED = "graduated", "Graduated"
        TRANSFERRED = "transferred", "Transferred"
        SUSPENDED = "suspended", "Suspended"
        LEFT = "left", "Left"
        INACTIVE = "inactive", "Inactive"

    # Identity
    first_name = models.CharField(max_length=80)
    middle_name = models.CharField(max_length=80, blank=True)
    last_name = models.CharField(max_length=80)
    date_of_birth = models.DateField(null=True, blank=True)
    gender = models.CharField(max_length=10, choices=Gender.choices, blank=True)
    blood_group = models.CharField(max_length=8, blank=True)
    nationality = models.CharField(max_length=64, blank=True)
    religion = models.CharField(max_length=64, blank=True)

    # Contact
    address = models.TextField(blank=True)  # current address
    permanent_address = models.TextField(blank=True)
    city = models.CharField(max_length=80, blank=True)
    state = models.CharField(max_length=80, blank=True)
    country = models.CharField(max_length=80, blank=True)
    postal_code = models.CharField(max_length=20, blank=True)
    phone = models.CharField(max_length=32, blank=True)
    email = models.EmailField(blank=True)

    # Enrollment
    admission_number = models.CharField(max_length=40)
    registration_number = models.CharField(max_length=40, blank=True)
    admission_date = models.DateField(null=True, blank=True)
    roll_number = models.CharField(max_length=20, blank=True)
    house = models.CharField(max_length=40, blank=True)
    previous_school = models.CharField(max_length=255, blank=True)

    # Health / emergency (school.md §7.3 — sensitive; staff-only)
    medical_conditions = models.TextField(blank=True)
    allergies = models.TextField(blank=True)
    emergency_contact_name = models.CharField(max_length=120, blank=True)
    emergency_contact_phone = models.CharField(max_length=32, blank=True)
    regular_medication = models.TextField(blank=True)
    medical_note = models.TextField(blank=True)
    doctor_name = models.CharField(max_length=120, blank=True)
    doctor_phone = models.CharField(max_length=32, blank=True)
    height_cm = models.PositiveSmallIntegerField(null=True, blank=True)
    weight_kg = models.DecimalField(max_digits=5, decimal_places=1, null=True, blank=True)

    student_type = models.CharField(max_length=20, blank=True)  # e.g. day scholar, boarder
    admin_notes = models.TextField(blank=True)  # staff-only
    photo = models.ForeignKey(
        "files.StoredFile", null=True, blank=True, on_delete=models.SET_NULL, related_name="student_photos"
    )
    academic_year = models.ForeignKey(
        "academics.AcademicYear", on_delete=models.PROTECT, related_name="students"
    )
    class_level = models.ForeignKey(
        "academics.ClassLevel", on_delete=models.PROTECT, related_name="students"
    )
    section = models.ForeignKey(
        "academics.Section", null=True, blank=True,
        on_delete=models.SET_NULL, related_name="students",
    )
    # Optional login account so the student can access their own portal.
    user = models.OneToOneField(
        settings.AUTH_USER_MODEL, null=True, blank=True,
        on_delete=models.SET_NULL, related_name="student_profile",
    )

    status = models.CharField(
        max_length=16, choices=Status.choices, default=Status.ACTIVE, db_index=True
    )

    class Meta:
        ordering = ["first_name", "last_name"]
        constraints = [
            models.UniqueConstraint(
                fields=["organization", "admission_number"],
                name="uniq_admission_number_per_org",
            ),
            models.UniqueConstraint(
                fields=["organization", "registration_number"],
                condition=~models.Q(registration_number=""),
                name="uniq_registration_number_per_org",
            ),
            models.UniqueConstraint(
                fields=["organization", "class_level", "section", "academic_year", "roll_number"],
                condition=~models.Q(roll_number=""),
                name="uniq_roll_number_per_class_section_year",
            ),
        ]
        indexes = [
            models.Index(fields=["organization", "status"]),
            models.Index(fields=["class_level", "section"]),
        ]

    def __str__(self):
        return f"{self.full_name} ({self.admission_number})"

    @property
    def full_name(self):
        parts = [self.first_name, self.middle_name, self.last_name]
        return " ".join(p for p in parts if p)

    @property
    def primary_guardian(self):
        link = next(
            (g for g in self.guardian_links.all() if g.is_primary and g.is_active), None
        )
        return link.guardian if link else None


class StudentHistory(TenantBaseModel):
    """Timeline of status changes and promotions (school.md §7.3: students are
    never silently moved — every change is recorded with who, when and why)."""
    SCHOOL_FROM = ("student",)  # inherit the school (apps.core.tenancy)

    class Kind(models.TextChoices):
        STATUS_CHANGE = "status_change", "Status change"
        PROMOTION = "promotion", "Promotion"

    student = models.ForeignKey(Student, on_delete=models.CASCADE, related_name="history")
    kind = models.CharField(max_length=16, choices=Kind.choices)
    effective_date = models.DateField()
    reason = models.CharField(max_length=255, blank=True)
    from_status = models.CharField(max_length=16, blank=True)
    to_status = models.CharField(max_length=16, blank=True)
    from_academic_year = models.ForeignKey(
        "academics.AcademicYear", null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    to_academic_year = models.ForeignKey(
        "academics.AcademicYear", null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    from_class_level = models.ForeignKey(
        "academics.ClassLevel", null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    to_class_level = models.ForeignKey(
        "academics.ClassLevel", null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    from_section = models.ForeignKey(
        "academics.Section", null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    to_section = models.ForeignKey(
        "academics.Section", null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )

    class Meta:
        ordering = ["-effective_date", "-created_at"]
        verbose_name_plural = "student history"

    def __str__(self):
        return f"{self.student_id} {self.kind} {self.effective_date}"


class StudentDocument(TenantBaseModel):
    """An admission / identity document on file for a student."""
    SCHOOL_FROM = ("student",)  # inherit the school (apps.core.tenancy)

    class Kind(models.TextChoices):
        BIRTH_CERTIFICATE = "birth_certificate", "Birth Certificate"
        TRANSFER_CERTIFICATE = "transfer_certificate", "Transfer Certificate"
        PREVIOUS_MARKSHEET = "previous_marksheet", "Previous Marksheet"
        PARENT_ID = "parent_id", "Parent / Guardian ID"
        MEDICAL_FORM = "medical_form", "Medical Form"
        ADDRESS_PROOF = "address_proof", "Address Proof"
        OTHER = "other", "Other"

    student = models.ForeignKey(Student, on_delete=models.CASCADE, related_name="documents")
    kind = models.CharField(max_length=24, choices=Kind.choices)
    file = models.ForeignKey("files.StoredFile", on_delete=models.PROTECT, related_name="student_documents")
    verified_by = models.ForeignKey(
        "accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    verified_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["kind", "-created_at"]
