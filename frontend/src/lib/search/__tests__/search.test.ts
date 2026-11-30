import { describe, expect, it } from "vitest";

import type { AccessSubject } from "@/lib/access/evaluate";
import { NO_LINKS, type AccessLinks } from "@/lib/access/scope";

import { actionsFor, parseIntent } from "../intents";
import { mayFind } from "../permissions";
import { buildIndex, nearly, search, updateIndex } from "../rank";
import type { SearchDoc } from "../types";

const student = (id: string, title: string, sectionId: string): SearchDoc => ({ id, group: "people", kind: "student", title, subtitle: "Student", route: `/students/${id}`, permission: "students.view", resource: { studentId: id, sectionId } });

const DOCS: SearchDoc[] = [
  student("s1", "Aarav Sharma", "c8-A"),
  student("s2", "Aarati Thapa", "c9-B"),
  student("s3", "Bibek Aarav Rai", "c10-A"),
  { id: "r1", group: "finance", kind: "receipt", title: "RCP-2082-004812", subtitle: "Aarav Sharma", route: "/finance/payments?id=r1", permission: "fees.view", level: "school" },
  { id: "rep", group: "reports", kind: "report", title: "Mark Ledger", keywords: ["marks", "tabulation"], route: "/reports/run/mark-ledger", permission: "reports.view" },
  { id: "set", group: "settings", kind: "setting", title: "Date format", route: "/settings/regional?field=regional.dateFormat", byRoute: true },
];

const index = buildIndex(DOCS);
const titles = (q: string, options = {}) => search(index, q, options).flatMap((g) => g.hits.map((h) => h.doc.title));

const user = (roleId: string, links: Partial<AccessLinks> = {}): AccessSubject => ({ id: roleId, name: roleId, status: "active", roles: [{ roleId, source: "manual" }], twoStepEnabled: true, links: { ...NO_LINKS, ...links } });
const found = (q: string, who: AccessSubject) => titles(q, { allow: (d: SearchDoc) => mayFind(d, who, { now: "2025-11-26" }) });

describe("ranking", () => {
  it("puts an exact or leading name before one found inside", () => {
    expect(titles("aarav", { groups: ["people"] })).toEqual(["Aarav Sharma", "Bibek Aarav Rai", "Aarati Thapa"]);
    expect(titles("aarati thapa")[0]).toBe("Aarati Thapa");
  });

  it("finds receipts, reports and settings by what people type", () => {
    expect(titles("RCP-2082-004812")[0]).toBe("RCP-2082-004812");
    expect(titles("mark ledger")[0]).toBe("Mark Ledger");
    expect(titles("date format")[0]).toBe("Date format");
    expect(titles("tabulation")).toEqual(["Mark Ledger"]);
  });

  it("forgives one wrong letter, and needs every word to match", () => {
    expect(nearly("arav", "aarav")).toBe(true);
    expect(titles("sharmaa")).toContain("Aarav Sharma");
    expect(titles("aarav zzzz")).toEqual([]);
  });

  it("lifts what was opened recently", () => {
    expect(titles("aar", { groups: ["people"], recent: ["s2"] })[0]).toBe("Aarati Thapa");
  });

  it("takes in changes without rebuilding", () => {
    const own = buildIndex(DOCS);
    updateIndex(own, [student("s9", "Zoya Khan", "c1-A")], ["s1"]);
    expect(search(own, "zoya")[0].hits[0].doc.id).toBe("s9");
    expect(search(own, "sharma").flatMap((g) => g.hits.map((h) => h.doc.id))).not.toContain("s1");
  });
});

describe("permissions and scope", () => {
  it("shows a teacher only their own classes' students and no money", () => {
    const teacher = user("teacher", { recordId: "t1", teachesSectionIds: ["c8-A"] });
    expect(found("aar", teacher)).toEqual(["Aarav Sharma"]);
    expect(found("RCP-2082-004812", teacher)).toEqual([]);
  });

  it("shows a parent only their children", () => {
    const parent = user("parent", { childIds: ["s2"], childSectionIds: ["c9-B"] });
    expect(found("aar", parent)).toEqual(["Aarati Thapa"]);
    expect(found("mark ledger", parent)).toEqual([]);
    expect(found("date format", parent)).toEqual([]);
  });

  it("shows the School Admin everything", () => {
    expect(found("aar", user("school-admin"))).toHaveLength(4);
  });
});

describe("commands", () => {
  it("reads simple sentences", () => {
    expect(parseIntent("collect fee for Aarav")).toEqual({ id: "collect-fee", subject: "aarav" });
    expect(parseIntent("Mark attendance 8A")).toEqual({ id: "mark-attendance", classNo: 8, section: "A" });
    expect(parseIntent("open mark ledger class 10")).toEqual({ id: "mark-ledger", classNo: 10, section: undefined });
    expect(parseIntent("new notice")?.id).toBe("new-notice");
    expect(parseIntent("add student")?.id).toBe("add-student");
    expect(parseIntent("find receipt RCP-2082-004812")).toEqual({ id: "find-receipt", receipt: "RCP-2082-004812" });
    expect(parseIntent("aarav sharma")).toBeNull();
  });

  it("turns them into places to go", () => {
    expect(actionsFor(parseIntent("mark attendance 8A")!)[0].route).toBe("/attendance/students/c8/A");
    expect(actionsFor(parseIntent("collect fee for aarav")!, [{ id: "s1", name: "Aarav Sharma" }])[0]).toMatchObject({ title: "Collect fee for Aarav Sharma", route: "/finance/collect?student=s1" });
  });
});
