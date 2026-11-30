import { useEffect, useState } from "react";
import { GitCompareArrows, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { PermissionMatrix } from "@/components/access/PermissionMatrix";
import { withTwoStep } from "@/components/access/twoStep";
import { ConfirmDialog } from "@/components/ui/confirm-modal";
import { Drawer } from "@/components/ui/drawer";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { PremiumSelect } from "@/components/ui/PremiumSelect";
import { StatusChip } from "@/components/ui/StatusChip";
import { Textarea } from "@/components/ui/textarea";
import { useAccessWrite } from "@/hooks/access/useAccessData";
import { permissionLabel } from "@/lib/access/permissions";
import { validateRoleName } from "@/lib/access/roles";
import { accessService } from "@/services/accessService";
import type { Role, RoleSummary } from "@/types/access";

const options = (roles: RoleSummary[]) => roles.map((r) => ({ value: r.role.id, label: r.role.name }));

/** "+ New Role" and "Duplicate": a copy that can then be changed freely. */
export function NewRoleDialog({ open, copyFrom, roles, onOpenChange, onCreated }: { open: boolean; copyFrom: string; roles: RoleSummary[]; onOpenChange: (open: boolean) => void; onCreated: (role: Role) => void }) {
  const [name, setName] = useState("");
  const [source, setSource] = useState(copyFrom);
  const [description, setDescription] = useState("");
  const [touched, setTouched] = useState(false);
  const create = useAccessWrite(accessService.createRole);
  useEffect(() => {
    if (!open) return;
    setName("");
    setDescription("");
    setTouched(false);
    setSource(copyFrom);
  }, [open, copyFrom]);
  const problem = validateRoleName(name, roles.map((r) => r.role));

  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      icon={Plus}
      title="New role"
      description="Start from an existing role, then change what it can do."
      confirmLabel="Create role"
      loading={create.isPending}
      onConfirm={() => {
        setTouched(true);
        if (problem) return;
        withTwoStep("users.create", () =>
          create.mutate(
            { name, copyFrom: source, description },
            {
              onSuccess: (role) => {
                toast.success(`${role.name} created.`);
                onOpenChange(false);
                onCreated(role);
              },
            },
          ),
        );
      }}
    >
      <div className="space-y-3">
        <FormField label="Name" required error={touched ? problem ?? undefined : undefined}>
          <Input value={name} onChange={(e) => setName(e.target.value)} onBlur={() => name && setTouched(true)} placeholder="e.g. Vice Principal" />
        </FormField>
        <FormField label="Copy from">
          <PremiumSelect aria-label="Copy from role" value={source} onChange={setSource} options={options(roles)} />
        </FormField>
        <FormField label="Description">
          <Textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={2} placeholder="What is this role for?" />
        </FormField>
      </div>
    </ConfirmDialog>
  );
}

export function RenameRoleDialog({ role, roles, onClose }: { role: Role | null; roles: RoleSummary[]; onClose: () => void }) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const rename = useAccessWrite(({ id }: { id: string }) => accessService.renameRole(id, name, description));
  useEffect(() => {
    setName(role?.name ?? "");
    setDescription(role?.description ?? "");
  }, [role]);
  const problem = role ? validateRoleName(name, roles.map((r) => r.role), role.id) : null;
  return (
    <ConfirmDialog
      open={!!role}
      onOpenChange={(o) => !o && onClose()}
      icon={Pencil}
      title="Rename role"
      confirmLabel="Save name"
      confirmDisabled={!!problem}
      loading={rename.isPending}
      onConfirm={() => role && withTwoStep("users.edit", () => rename.mutate({ id: role.id }, { onSuccess: () => { toast.success("Role renamed."); onClose(); } }))}
    >
      <div className="space-y-3">
        <FormField label="Name" required error={problem ?? undefined}>
          <Input value={name} onChange={(e) => setName(e.target.value)} />
        </FormField>
        <FormField label="Description">
          <Textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={2} />
        </FormField>
      </div>
    </ConfirmDialog>
  );
}

export function DeleteRoleDialog({ target, roles, onClose, onDeleted }: { target: RoleSummary | null; roles: RoleSummary[]; onClose: () => void; onDeleted: (movedTo: string) => void }) {
  const [moveTo, setMoveTo] = useState("");
  const remove = useAccessWrite(({ id }: { id: string }) => accessService.deleteRole(id, moveTo));
  useEffect(() => setMoveTo(target?.role.basedOn ?? "staff"), [target]);
  return (
    <ConfirmDialog
      open={!!target}
      onOpenChange={(o) => !o && onClose()}
      variant="danger"
      icon={Trash2}
      title={`Delete the ${target?.role.name} role?`}
      description={target?.users ? `${target.users} ${target.users === 1 ? "person has" : "people have"} this role. Choose the role they get instead.` : "Nobody has this role."}
      confirmLabel="Delete role"
      confirmDisabled={!moveTo}
      loading={remove.isPending}
      onConfirm={() => target && withTwoStep("users.delete", () => remove.mutate({ id: target.role.id }, { onSuccess: () => { toast.success("Role deleted."); onClose(); onDeleted(moveTo); } }))}
    >
      <FormField label="Move its users to">
        <PremiumSelect aria-label="Move users to" value={moveTo} onChange={setMoveTo} options={options(roles.filter((r) => r.role.id !== target?.role.id))} />
      </FormField>
    </ConfirmDialog>
  );
}

/** How many differences are named before "and N more". */
const SHOWN = 6;

/** Two roles side by side; boxes that differ are tinted. */
export function CompareRolesDrawer({ open, onOpenChange, roles, initial }: { open: boolean; onOpenChange: (open: boolean) => void; roles: RoleSummary[]; initial: string }) {
  const [left, setLeft] = useState(initial);
  const [right, setRight] = useState("teacher");
  useEffect(() => {
    if (!open) return;
    setLeft(initial);
    setRight((r) => (r === initial ? roles.find((x) => x.role.id !== initial)?.role.id ?? r : r));
  }, [open, initial, roles]);

  const a = roles.find((r) => r.role.id === left)?.role;
  const b = roles.find((r) => r.role.id === right)?.role;
  const diff = a && b ? accessService.compareRoles(a.id, b.id) : null;
  const highlight = new Set(diff ? [...diff.onlyA, ...diff.onlyB] : []);

  return (
    <Drawer open={open} onOpenChange={onOpenChange} title="Compare roles" description="Tinted boxes are different." widthClassName="max-w-[88rem]" headerAction={<StatusChip tone={highlight.size ? "warning" : "success"}><GitCompareArrows className="h-3.5 w-3.5" aria-hidden /> {highlight.size} differences</StatusChip>}>
      <div className="grid gap-grid p-5 xl:grid-cols-2">
        {[
          { role: a, value: left, set: setLeft, label: "First role", only: diff?.onlyA ?? [] },
          { role: b, value: right, set: setRight, label: "Second role", only: diff?.onlyB ?? [] },
        ].map((side) => (
          <section key={side.label} className="min-w-0 space-y-3" aria-label={side.label}>
            <PremiumSelect aria-label={side.label} value={side.value} onChange={side.set} options={options(roles)} />
            {side.role && (
              <>
                <p className="text-xs text-fg-muted" aria-live="polite">
                  {side.only.length
                    ? `Only ${side.role.plural} (${side.only.length}): ${side.only.slice(0, SHOWN).map(permissionLabel).join(", ")}${side.only.length > SHOWN ? ` and ${side.only.length - SHOWN} more` : ""}`
                    : "Nothing extra."}
                </p>
                <PermissionMatrix value={side.role.permissions} subject={side.role.plural} caption={`Permissions of ${side.role.name}`} highlight={highlight} compact />
              </>
            )}
          </section>
        ))}
      </div>
    </Drawer>
  );
}
