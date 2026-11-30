import { useEffect, type ReactNode } from "react";
import { Controller, useWatch, type UseFormReturn } from "react-hook-form";
import { toast } from "sonner";

import { Checkbox } from "@/components/ui/checkbox";
import { DateInput } from "@/components/ui/DateInput";
import { FileDropzone, FileRow } from "@/components/ui/FileDropzone";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { PhoneInput } from "@/components/ui/PhoneInput";
import { PhotoUpload } from "@/components/ui/PhotoUpload";
import { PremiumSelect } from "@/components/ui/PremiumSelect";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import type { AcademicOptions } from "@/types/student";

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

const DOCUMENT_SLOTS = ["Birth Certificate", "Transfer Certificate", "Previous Marksheet", "Passport Photo"];
const DOC_ACCEPT = ".pdf,.jpg,.jpeg,.png";
const DOC_MAX = 5 * 1024 * 1024;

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
    <div className="grid gap-8 lg:grid-cols-[12rem_minmax(0,1fr)]">
      <Controller
        control={control}
        name="photo"
        render={({ field }) => (
          <PhotoUpload
            value={field.value}
            onChange={field.onChange}
            name={mode === "edit" ? `${first} ${last}`.trim() || undefined : undefined}
            onError={(m) => toast.error(m)}
            className="lg:pt-6"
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
          <DateInput max={new Date().toISOString().slice(0, 10)} {...register("dateOfBirth")} />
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
      <FormField label="Section" required {...f("sectionId")} hint={classId ? undefined : "Choose a class first"}>
        <Controller control={control} name="sectionId" render={({ field }) => (
          <PremiumSelect value={field.value} onChange={field.onChange} options={sections.map((s) => ({ value: s.id, label: `Section ${s.name}` }))} placeholder="Select section" disabled={!classId} />
        )} />
      </FormField>
      <FormField label="Roll No." {...f("roll")} hint="Leave empty to assign later">
        <Input inputSize="lg" inputMode="numeric" {...register("roll")} />
      </FormField>
      <FormField label="Previous School" {...f("previousSchool")}>
        <Input inputSize="lg" {...register("previousSchool")} />
      </FormField>
    </Grid>
  );
}

/* ── Documents ────────────────────────────────────────────────────────── */

export function DocumentsSection({ form }: { form: Form }) {
  return (
    <Controller
      control={form.control}
      name="documents"
      render={({ field }) => {
        const docs = field.value;
        const set = (kind: string, file: File | null) =>
          field.onChange(file ? [...docs.filter((d) => d.kind !== kind), { kind, fileName: file.name, size: file.size, file }] : docs.filter((d) => d.kind !== kind));
        return (
          <div className="grid gap-5 md:grid-cols-2">
            {DOCUMENT_SLOTS.map((kind) => {
              const doc = docs.find((d) => d.kind === kind);
              return (
                <div key={kind} className="space-y-2">
                  <p className="text-sm font-medium text-fg">{kind}</p>
                  {doc ? (
                    <div className="rounded-tile border border-border p-3">
                      <FileRow name={doc.fileName} size={doc.size} status="Ready" onRemove={() => set(kind, null)} />
                    </div>
                  ) : (
                    <FileDropzone compact accept={DOC_ACCEPT} maxBytes={DOC_MAX} hint="PDF, JPG or PNG · Max 5 MB" onFiles={([file]) => set(kind, file)} onError={(m) => toast.error(m)} />
                  )}
                </div>
              );
            })}
          </div>
        );
      }}
    />
  );
}
