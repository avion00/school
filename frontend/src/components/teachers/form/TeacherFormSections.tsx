import { useContext, useEffect, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Plus, Trash2 } from "lucide-react";
import { Controller, useFieldArray, useWatch } from "react-hook-form";
import { toast } from "sonner";

import { AutoFilledTag } from "@/components/ai/AiBits";
import { Button } from "@/components/ui/button";
import { DateInput } from "@/components/ui/DateInput";
import { FileDropzone, FileRow } from "@/components/ui/FileDropzone";
import { FormField } from "@/components/ui/form-field";
import { IconButton } from "@/components/ui/icon-button";
import { Input } from "@/components/ui/input";
import { PhoneInput } from "@/components/ui/PhoneInput";
import { PhotoUpload } from "@/components/ui/PhotoUpload";
import { PremiumSelect } from "@/components/ui/PremiumSelect";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Switch } from "@/components/ui/switch";
import { DEPARTMENTS, DEPARTMENT_SUBJECTS } from "@/lib/teachers";
import { highlightFlash } from "@/lib/motion";
import { cn } from "@/lib/utils";

import { TeacherFormContext, type TeacherFormContextValue } from "./teacherFormContext";
import type { TeacherFieldName } from "./teacherFormSchema";


function useTeacherForm(): TeacherFormContextValue {
  const ctx = useContext(TeacherFormContext);
  if (!ctx) throw new Error("Teacher form sections must be inside TeacherFormContext");
  return ctx;
}

/**
 * FormField bound to the form: error, "Edited" (edit mode, or an auto-filled
 * value the user changed), "✨ auto-filled" tag, and a one-off highlight
 * flash when auto-fill writes the field.
 */
function Field({ name, label, required, hint, className, aside, children }: { name: TeacherFieldName; label: string; required?: boolean; hint?: string; className?: string; aside?: ReactNode; children: ReactNode }) {
  const { form, mode, autoFilled } = useTeacherForm();
  const { errors, dirtyFields } = form.formState;
  const value = useWatch({ control: form.control, name });
  const filledBy = name in autoFilled;
  const changedAfterFill = filledBy && JSON.stringify(autoFilled[name]) !== JSON.stringify(value);
  const edited = mode === "edit" ? Boolean((dirtyFields as Partial<Record<TeacherFieldName, unknown>>)[name]) : changedAfterFill;
  const error = errors[name];
  return (
    <div className={cn("relative", className)}>
      <AnimatePresence>
        {filledBy && !changedAfterFill && (
          <motion.span
            key="flash"
            aria-hidden
            variants={highlightFlash}
            initial="hidden"
            animate="show"
            className="pointer-events-none absolute -inset-2 rounded-tile bg-ai-light"
          />
        )}
      </AnimatePresence>
      <FormField
        label={label}
        required={required}
        hint={hint}
        error={typeof error?.message === "string" ? error.message : undefined}
        edited={edited}
        labelAside={aside ?? (filledBy && !changedAfterFill ? <AutoFilledTag /> : undefined)}
        className="relative"
      >
        {children}
      </FormField>
    </div>
  );
}

function Grid({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("grid gap-x-6 gap-y-5 sm:grid-cols-2", className)}>{children}</div>;
}

function Group({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <fieldset className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <legend className="text-base font-semibold text-fg">{title}</legend>
        {action}
      </div>
      {children}
    </fieldset>
  );
}

const GENDERS = [
  { value: "male" as const, label: "Male" },
  { value: "female" as const, label: "Female" },
  { value: "other" as const, label: "Other" },
];
const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"].map((v) => ({ value: v, label: v }));
const EMPLOYMENT = [
  { value: "full-time" as const, label: "Full-time" },
  { value: "part-time" as const, label: "Part-time" },
  { value: "contract" as const, label: "Contract" },
];
const DOCUMENT_SLOTS = ["Citizenship", "Teaching License", "Degree Certificate", "Employment Contract"];
const DOC_ACCEPT = ".pdf,.jpg,.jpeg,.png";
const DOC_MAX = 5 * 1024 * 1024;

/* ── Personal ─────────────────────────────────────────────────────────── */

export function PersonalSection() {
  const { form, mode } = useTeacherForm();
  const { register, control, setValue, getValues } = form;
  const [first, last, gender] = useWatch({ control, name: ["firstName", "lastName", "gender"] });

  // Title follows gender unless the user picked "Dr.".
  useEffect(() => {
    if (getValues("title") === "Dr.") return;
    const next = gender === "female" ? "Ms." : "Mr.";
    if (getValues("title") !== next) setValue("title", next, { shouldDirty: mode === "edit" });
  }, [gender, getValues, setValue, mode]);

  return (
    <div className="grid gap-8 lg:grid-cols-[12rem_minmax(0,1fr)]">
      <Controller
        control={control}
        name="photo"
        render={({ field }) => (
          <PhotoUpload
            value={field.value}
            onChange={field.onChange}
            name={`${first} ${last}`.trim() || undefined}
            onError={(m) => toast.error(m)}
            className="lg:pt-6"
          />
        )}
      />
      <Grid>
        <Field name="firstName" label="First Name" required>
          <Input inputSize="lg" autoComplete="given-name" {...register("firstName")} />
        </Field>
        <Field name="lastName" label="Last Name" required>
          <Input inputSize="lg" autoComplete="family-name" {...register("lastName")} />
        </Field>
        <Field name="gender" label="Gender" required>
          <Controller
            control={control}
            name="gender"
            render={({ field }) => <SegmentedControl options={GENDERS} value={field.value} onChange={field.onChange} semantics="radio" size="md" ariaLabel="Gender" stretch />}
          />
        </Field>
        <Field name="dateOfBirth" label="Date of Birth" required>
          <DateInput max={new Date().toISOString().slice(0, 10)} openTo={`${new Date().getFullYear() - 30}-01-01`} {...register("dateOfBirth")} />
        </Field>
        <Field name="phone" label="Phone" required>
          <PhoneInput {...register("phone")} />
        </Field>
        <Field name="email" label="Email" required>
          <Input inputSize="lg" type="email" autoComplete="email" {...register("email")} />
        </Field>
        <Field name="address" label="Address" required>
          <Input inputSize="lg" autoComplete="street-address" {...register("address")} />
        </Field>
        <Field name="citizenshipNo" label="Citizenship No." required>
          <Input inputSize="lg" {...register("citizenshipNo")} />
        </Field>
        <Field name="bloodGroup" label="Blood Group">
          <Controller control={control} name="bloodGroup" render={({ field }) => <PremiumSelect value={field.value} onChange={field.onChange} options={BLOOD_GROUPS} placeholder="Select" />} />
        </Field>
      </Grid>
    </div>
  );
}

/* ── Qualification & experience ───────────────────────────────────────── */

export function QualificationSection() {
  const { form } = useTeacherForm();
  const { register, control, formState } = form;
  const quals = useFieldArray({ control, name: "qualifications" });
  const exp = useFieldArray({ control, name: "experience" });
  const qErr = formState.errors.qualifications;
  const eErr = formState.errors.experience;
  return (
    <div className="space-y-8">
      <Group
        title="Qualifications"
        action={
          <Button variant="outline-primary" size="sm" shape="pill" onClick={() => quals.append({ degree: "", institution: "", year: "", grade: "" })}>
            <Plus aria-hidden />
            Add degree
          </Button>
        }
      >
        {quals.fields.length === 0 && <p className="rounded-tile bg-surface-muted px-4 py-3 text-sm text-fg-muted">No degrees yet. Add one, or upload a CV to fill this in.</p>}
        {quals.fields.map((q, i) => (
          <div key={q.id} className="grid items-end gap-3 rounded-tile border border-border/60 p-4 sm:grid-cols-[2fr_2fr_1fr_1fr_auto]">
            <FormField label="Degree" required error={qErr?.[i]?.degree?.message}>
              <Input {...register(`qualifications.${i}.degree`)} placeholder="M.Sc. Physics" />
            </FormField>
            <FormField label="Institution">
              <Input {...register(`qualifications.${i}.institution`)} placeholder="Tribhuvan University" />
            </FormField>
            <FormField label="Year" error={qErr?.[i]?.year?.message}>
              <Input inputMode="numeric" {...register(`qualifications.${i}.year`)} />
            </FormField>
            <FormField label="Grade">
              <Input {...register(`qualifications.${i}.grade`)} />
            </FormField>
            <IconButton icon={Trash2} label={`Remove degree ${i + 1}`} variant="outline" size="sm" onClick={() => quals.remove(i)} className="mb-1.5" />
          </div>
        ))}
      </Group>

      <Group
        title="Experience"
        action={
          <Button variant="outline-primary" size="sm" shape="pill" onClick={() => exp.append({ school: "", role: "Teacher", from: "", to: "" })}>
            <Plus aria-hidden />
            Add job
          </Button>
        }
      >
        <Field name="experienceYears" label="Total years of teaching" className="max-w-xs">
          <Input inputMode="numeric" {...register("experienceYears")} />
        </Field>
        {exp.fields.map((e, i) => (
          <div key={e.id} className="grid items-end gap-3 rounded-tile border border-border/60 p-4 sm:grid-cols-[2fr_1.5fr_1fr_1fr_auto]">
            <FormField label="School" required error={eErr?.[i]?.school?.message}>
              <Input {...register(`experience.${i}.school`)} />
            </FormField>
            <FormField label="Role">
              <Input {...register(`experience.${i}.role`)} />
            </FormField>
            <FormField label="From" error={eErr?.[i]?.from?.message}>
              <Input inputMode="numeric" {...register(`experience.${i}.from`)} />
            </FormField>
            <FormField label="To" hint="Empty = now" error={eErr?.[i]?.to?.message}>
              <Input inputMode="numeric" {...register(`experience.${i}.to`)} />
            </FormField>
            <IconButton icon={Trash2} label={`Remove job ${i + 1}`} variant="outline" size="sm" onClick={() => exp.remove(i)} className="mb-1.5" />
          </div>
        ))}
      </Group>
    </div>
  );
}

/* ── Subjects & classes ───────────────────────────────────────────────── */

const toggle = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

function ToggleChip({ pressed, onClick, children, label }: { pressed: boolean; onClick: () => void; children: ReactNode; label?: string }) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      aria-label={label}
      onClick={onClick}
      className={cn(
        "inline-flex h-9 min-w-9 items-center justify-center rounded-pill border px-3 text-sm font-medium transition-colors duration-fast",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 active:scale-[0.97]",
        pressed ? "border-primary bg-primary text-primary-foreground" : "border-border bg-surface text-fg hover:bg-surface-muted",
      )}
    >
      {children}
    </button>
  );
}

export function SubjectsSection() {
  const { form, sections } = useTeacherForm();
  const { register, control, setValue } = form;
  const [department, sectionIds] = useWatch({ control, name: ["department", "sectionIds"] });
  const classes = Array.from(new Set(sections.map((s) => s.classOrder))).sort((a, b) => a - b);
  // A class teacher must teach that class (toInput drops it otherwise).
  const chosen = sections.filter((s) => sectionIds.includes(s.id));

  return (
    <div className="space-y-8">
      <Grid>
        <Field name="department" label="Department" required>
          <Controller
            control={control}
            name="department"
            render={({ field }) => (
              <PremiumSelect
                value={field.value}
                onChange={(v) => {
                  field.onChange(v);
                  setValue("subjects", [], { shouldDirty: true });
                }}
                options={DEPARTMENTS.map((d) => ({ value: d.id, label: d.name }))}
              />
            )}
          />
        </Field>
        <Field name="designation" label="Designation">
          <Input inputSize="lg" {...register("designation")} />
        </Field>
      </Grid>

      <Field name="subjects" label="Subjects" required hint="Choose every subject this teacher can teach.">
        <Controller
          control={control}
          name="subjects"
          render={({ field }) => (
            <div role="group" aria-label="Subjects" className="flex flex-wrap gap-2">
              {DEPARTMENT_SUBJECTS[department].map((s) => (
                <ToggleChip key={s} pressed={field.value.includes(s)} onClick={() => field.onChange(toggle(field.value, s))}>
                  {s}
                </ToggleChip>
              ))}
            </div>
          )}
        />
      </Field>

      <Field name="sectionIds" label="Classes" hint={`${chosen.length} selected · the ${DEPARTMENTS.find((d) => d.id === department)?.short} period of each class goes to this teacher where it's free.`}>
        <Controller
          control={control}
          name="sectionIds"
          render={({ field }) => (
            <div role="group" aria-label="Classes" className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
              {classes.map((c) => (
                <div key={c} className="flex items-center gap-2 rounded-tile border border-border/60 px-3 py-2">
                  <span className="w-16 shrink-0 text-sm text-fg">Class {c}</span>
                  {sections
                    .filter((s) => s.classOrder === c)
                    .map((s) => (
                      <ToggleChip key={s.id} pressed={field.value.includes(s.id)} label={s.label} onClick={() => field.onChange(toggle(field.value, s.id).sort())}>
                        {s.section}
                      </ToggleChip>
                    ))}
                </div>
              ))}
            </div>
          )}
        />
      </Field>

      <Field name="classTeacherOf" label="Class teacher of" className="max-w-sm" hint={chosen.length ? undefined : "Pick classes first"}>
        <Controller
          control={control}
          name="classTeacherOf"
          render={({ field }) => (
            <PremiumSelect
              value={field.value}
              onChange={field.onChange}
              disabled={!chosen.length}
              options={[{ value: "", label: "Not a class teacher" }, ...chosen.map((s) => ({ value: s.id, label: s.label }))]}
              placeholder="Not a class teacher"
            />
          )}
        />
      </Field>
    </div>
  );
}

/* ── Salary & contract ────────────────────────────────────────────────── */

export function SalarySection() {
  const { form } = useTeacherForm();
  const { register, control } = form;
  const employment = useWatch({ control, name: "employmentType" });
  return (
    <Grid>
      <Field name="employmentType" label="Employment Type" required className="sm:col-span-2">
        <Controller
          control={control}
          name="employmentType"
          render={({ field }) => <SegmentedControl options={EMPLOYMENT} value={field.value} onChange={field.onChange} semantics="radio" size="md" ariaLabel="Employment type" />}
        />
      </Field>
      <Field name="joinedOn" label="Joining Date" required>
        <DateInput {...register("joinedOn")} />
      </Field>
      {employment !== "full-time" && (
        <Field name="contractEnd" label="Contract Ends">
          <DateInput {...register("contractEnd")} />
        </Field>
      )}
      <Field name="basicSalary" label="Basic Salary (Rs / month)" required>
        <Input inputSize="lg" inputMode="decimal" {...register("basicSalary")} />
      </Field>
      <Field name="allowances" label="Allowances (Rs / month)">
        <Input inputSize="lg" inputMode="decimal" {...register("allowances")} />
      </Field>
      <Field name="bankName" label="Bank">
        <Input inputSize="lg" {...register("bankName")} />
      </Field>
      <Field name="accountNo" label="Account No.">
        <Input inputSize="lg" inputMode="numeric" {...register("accountNo")} />
      </Field>
      <Field name="panNo" label="PAN No.">
        <Input inputSize="lg" inputMode="numeric" {...register("panNo")} />
      </Field>
    </Grid>
  );
}

/* ── Documents ────────────────────────────────────────────────────────── */

export function DocumentsSection() {
  const { form } = useTeacherForm();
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

/* ── Login ────────────────────────────────────────────────────────────── */

export function LoginSection() {
  const { form, mode } = useTeacherForm();
  const { register, control } = form;
  return (
    <Grid>
      <Field name="loginEmail" label="Login Email" hint={mode === "create" ? "Generated from the name; you can change it." : "Used to sign in to the teacher portal."}>
        <Input inputSize="lg" type="email" {...register("loginEmail")} />
      </Field>
      <Field name="sendLoginDetails" label="Send login details">
        <Controller
          control={control}
          name="sendLoginDetails"
          render={({ field }) => (
            <label className="flex h-11 items-center gap-3 text-sm text-fg">
              <Switch checked={field.value} onCheckedChange={field.onChange} />
              By SMS and email when saved
            </label>
          )}
        />
      </Field>
    </Grid>
  );
}
