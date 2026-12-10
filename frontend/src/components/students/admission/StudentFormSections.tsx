import { useEffect, type ReactNode } from "react";
import { Controller, useWatch, type UseFormReturn } from "react-hook-form";
import { toast } from "sonner";

import { Checkbox } from "@/components/ui/checkbox";
import { DateInput } from "@/components/ui/DateInput";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { PhoneInput } from "@/components/ui/PhoneInput";
import { PhotoUpload } from "@/components/ui/PhotoUpload";
import { PremiumSelect } from "@/components/ui/PremiumSelect";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import type { AcademicOptions } from "@/types/student";
import { useOptionalGroups, useSections } from "@/hooks/academics";

import { DocumentSlots } from "./DocumentSlots";
import type { StudentFormValues } from "./studentFormSchema";

type Form = UseFormReturn<StudentFormValues>;
type Mode = "create" | "edit";
type Name = keyof StudentFormValues;

const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"].map((v) => ({ value: v, label: v }));
const RELIGIONS = ["Hindu", "Buddhist", "Muslim", "Christian", "Kirat", "Other"].map((v) => ({ value: v, label: v }));
const NATIONALITIES = ["Nepali", "Indian", "Other"].map((v) => ({ value: v, label: v }));
const GENDERS = [
  { value: "Male" as const, label: "Male" },
  { value: "Female" as const, label: "Female" },
  { value: "Other" as const, label: "Other" },
];


/** FormField bound to the form: error, required marker and the "Edited" dot (edit mode). */
function useFieldProps(form: Form, mode: Mode) {
  const { errors, dirtyFields } = form.formState;
  return (name: Name) => ({
    error: errors[name]?.message as string | undefined,
    edited: mode === "edit" && !!(dirtyFields as Partial<Record<Name, unknown>>)[name],
  });
}

function Grid({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("grid gap-x-6 gap-y-5 sm:grid-cols-2", className)}>{children}</div>;
}

/* ── Student info ─────────────────────────────────────────────────────── */

export function StudentInfoSection({ form, mode }: { form: Form; mode: Mode }) {
  const f = useFieldProps(form, mode);
  const { register, control, setValue } = form;
  const [same, current, first, last] = useWatch({ control, name: ["sameAddress", "currentAddress", "firstName", "lastName"] });

  // Keep the permanent address in sync while "Same as current address" is ticked.
  useEffect(() => {
    if (same) setValue("permanentAddress", current, { shouldDirty: mode === "edit" });
  }, [same, current, setValue, mode]);

  return (
    <div className="grid gap-8 2xl:grid-cols-[12rem_minmax(0,1fr)]">
      <Controller
        control={control}
        name="photo"
        render={({ field }) => (
          <PhotoUpload
            value={field.value}
            onChange={field.onChange}
            name={mode === "edit" ? `${first} ${last}`.trim() || undefined : undefined}
            onError={(m) => toast.error(m)}
            className="2xl:pt-6"
          />
        )}
      />
      <Grid>
        <FormField label="First Name" required {...f("firstName")}>
          <Input inputSize="lg" autoComplete="given-name" {...register("firstName")} />
        </FormField>
        <FormField label="Last Name" required {...f("lastName")}>
          <Input inputSize="lg" autoComplete="family-name" {...register("lastName")} />
        </FormField>
        <FormField label="Date of Birth" required {...f("dateOfBirth")}>
          <DateInput max={new Date().toISOString().slice(0, 10)} openTo={`${new Date().getFullYear() - 10}-01-01`} {...register("dateOfBirth")} />
        </FormField>
        <FormField label="Gender" required {...f("gender")}>
          <Controller
            control={control}
            name="gender"
            render={({ field }) => (
              <SegmentedControl options={GENDERS} value={field.value} onChange={field.onChange} semantics="radio" size="md" ariaLabel="Gender" stretch />
            )}
          />
        </FormField>
        <FormField label="Blood Group" {...f("bloodGroup")}>
          <Controller control={control} name="bloodGroup" render={({ field }) => <PremiumSelect value={field.value} onChange={field.onChange} options={BLOOD_GROUPS} placeholder="Select" />} />
        </FormField>
        <FormField label="Religion" {...f("religion")}>
          <Controller control={control} name="religion" render={({ field }) => <PremiumSelect value={field.value} onChange={field.onChange} options={RELIGIONS} placeholder="Select" />} />
        </FormField>
        <FormField label="Nationality" {...f("nationality")}>
          <Controller control={control} name="nationality" render={({ field }) => <PremiumSelect value={field.value} onChange={field.onChange} options={NATIONALITIES} />} />
        </FormField>
        <FormField label="Phone" required {...f("phone")}>
          <PhoneInput {...register("phone")} />
        </FormField>
        <FormField label="Email" {...f("email")}>
          <Input inputSize="lg" type="email" autoComplete="email" {...register("email")} />
        </FormField>
        <FormField label="Current Address" {...f("currentAddress")}>
          <Textarea rows={2} autoComplete="street-address" {...register("currentAddress")} />
        </FormField>
        <FormField
          label="Permanent Address"
          className="sm:col-span-2"
          {...f("permanentAddress")}
          labelAside={
            <Controller
              control={control}
              name="sameAddress"
              render={({ field }) => (
                <label className="flex items-center gap-2 text-body text-fg">
                  <Checkbox checked={field.value} onCheckedChange={(v) => field.onChange(v === true)} />
                  Same as current address
                </label>
              )}
            />
          }
        >
          <Textarea rows={2} readOnly={same} {...register("permanentAddress")} />
        </FormField>
      </Grid>
    </div>
  );
}

/* ── Parents / guardian ───────────────────────────────────────────────── */

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="space-y-4">
      <legend className="mb-3 text-base font-semibold text-fg">{title}</legend>
      {children}
    </fieldset>
  );
}

export function ParentsSection({ form, mode }: { form: Form; mode: Mode }) {
  const f = useFieldProps(form, mode);
  const { register } = form;
  return (
    <div className="space-y-8">
      <Group title="Father">
        <Grid className="sm:grid-cols-3">
          <FormField label="Full name" {...f("fatherName")}>
            <Input inputSize="lg" {...register("fatherName")} />
          </FormField>
          <FormField label="Phone" {...f("fatherPhone")}>
            <PhoneInput {...register("fatherPhone")} />
          </FormField>
          <FormField label="Occupation" {...f("fatherOccupation")}>
            <Input inputSize="lg" {...register("fatherOccupation")} />
          </FormField>
        </Grid>
      </Group>
      <Group title="Mother">
        <Grid className="sm:grid-cols-3">
          <FormField label="Full name" {...f("motherName")}>
            <Input inputSize="lg" {...register("motherName")} />
          </FormField>
          <FormField label="Phone" {...f("motherPhone")}>
            <PhoneInput {...register("motherPhone")} />
          </FormField>
          <FormField label="Occupation" {...f("motherOccupation")}>
            <Input inputSize="lg" {...register("motherOccupation")} />
          </FormField>
        </Grid>
      </Group>
      <Group title="Other guardian (optional)">
        <Grid className="sm:grid-cols-3">
          <FormField label="Full name" {...f("guardianName")}>
            <Input inputSize="lg" {...register("guardianName")} />
          </FormField>
          <FormField label="Relation" {...f("guardianRelation")}>
            <Input inputSize="lg" placeholder="e.g. Uncle" {...register("guardianRelation")} />
          </FormField>
          <FormField label="Phone" {...f("guardianPhone")}>
            <PhoneInput {...register("guardianPhone")} />
          </FormField>
        </Grid>
      </Group>
      <Group title="Emergency contact">
        <Grid>
          <FormField label="Name" required {...f("emergencyContactName")}>
            <Input inputSize="lg" {...register("emergencyContactName")} />
          </FormField>
          <FormField label="Phone" required {...f("emergencyContactPhone")}>
            <PhoneInput {...register("emergencyContactPhone")} />
          </FormField>
        </Grid>
      </Group>
    </div>
  );
}

/* ── Academic ─────────────────────────────────────────────────────────── */

export function AcademicSection({ form, mode, academics }: { form: Form; mode: Mode; academics: AcademicOptions | undefined }) {
  const f = useFieldProps(form, mode);
  const { register, control, setValue } = form;
  const classId = useWatch({ control, name: "classId" });
  const sections = (academics?.sections ?? []).filter((s) => s.classId === classId);
  const sectionId = useWatch({ control, name: "sectionId" });
  // Seats left, from Academics: the emptiest section is suggested.
  const live = useSections().data ?? [];
  const free = new Map(live.filter((s) => s.classId === classId).map((s) => [s.id, s.capacity - s.students]));
  const suggested = [...sections].filter((s) => (free.get(s.id) ?? 0) > 0).sort((a, b) => (free.get(b.id) ?? 0) - (free.get(a.id) ?? 0))[0];
  const groups = useOptionalGroups(classId).data ?? [];
  const seats = (id: string) => (free.has(id) ? ((free.get(id) ?? 0) > 0 ? ` · ${free.get(id)} seats free` : " · full") : "");
  return (
    <Grid>
      <FormField label="Academic Year" required {...f("academicYearId")}>
        <Controller control={control} name="academicYearId" render={({ field }) => (
          <PremiumSelect value={field.value} onChange={field.onChange} options={(academics?.years ?? []).map((y) => ({ value: y.id, label: y.name }))} placeholder="Select year" />
        )} />
      </FormField>
      <FormField label="Admission Date" required {...f("admissionDate")}>
        <DateInput {...register("admissionDate")} />
      </FormField>
      <FormField label="Class" required {...f("classId")}>
        <Controller control={control} name="classId" render={({ field }) => (
          <PremiumSelect
            value={field.value}
            onChange={(v) => {
              field.onChange(v);
              setValue("sectionId", "", { shouldDirty: true });
            }}
            options={(academics?.classes ?? []).map((c) => ({ value: c.id, label: c.name }))}
            placeholder="Select class"
          />
        )} />
      </FormField>
      <FormField
        label="Section"
        required
        {...f("sectionId")}
        hint={
          !classId ? (
            "Choose a class first"
          ) : mode === "create" && suggested && suggested.id !== sectionId ? (
            <button type="button" className="font-medium text-primary underline-offset-2 hover:underline" onClick={() => setValue("sectionId", suggested.id, { shouldDirty: true, shouldValidate: true })}>
              Use Section {suggested.name} (most free seats)
            </button>
          ) : undefined
        }
      >
        <Controller control={control} name="sectionId" render={({ field }) => (
          <PremiumSelect value={field.value} onChange={field.onChange} options={sections.map((s) => ({ value: s.id, label: `Section ${s.name}${seats(s.id)}` }))} placeholder="Select section" disabled={!classId} />
        )} />
      </FormField>
      <FormField label="Roll No." {...f("roll")} hint="Leave empty to assign later">
        <Input inputSize="lg" inputMode="numeric" {...register("roll")} />
      </FormField>
      <FormField label="Previous School" {...f("previousSchool")}>
        <Input inputSize="lg" {...register("previousSchool")} />
      </FormField>
      {groups.length > 0 && (
        <p className="col-span-full text-sm text-fg-muted">
          {groups.map((g) => `${g.name}: students choose ${g.chooseCount} of ${g.subjects.map((s) => s.name).join(", ")}.`).join(" ")} Record the choice under Classes › Optional Subjects after admission.
        </p>
      )}
    </Grid>
  );
}

/* ── Documents ────────────────────────────────────────────────────────── */

export function DocumentsSection({ form }: { form: Form }) {
  return <Controller control={form.control} name="documents" render={({ field }) => <DocumentSlots docs={field.value} onChange={field.onChange} />} />;
}
