import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// The mock scenario store reads localStorage; give the node test env a tiny one.
const store = new Map<string, string>();
vi.stubGlobal("localStorage", {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
});

const { mockSource, resetMockStudents } = await import("../student/mockSource");
import type { StudentInput } from "@/types/student";

async function run<T>(p: Promise<T>): Promise<T> {
  await vi.runAllTimersAsync();
  return p;
}

const INPUT: StudentInput = {
  firstName: "Nima", lastName: "Sherpa", dateOfBirth: "2013-05-01", gender: "Male", bloodGroup: "O+", religion: "Buddhist",
  nationality: "Nepali", phone: "+977 9841111111", email: "nima@school.com", currentAddress: "Kathmandu, Nepal",
  permanentAddress: "Kathmandu, Nepal", photo: null, academicYearId: "y-2025", classId: "c7", sectionId: "c7-A", roll: 30,
  admissionDate: new Date().toISOString().slice(0, 10), previousSchool: "",
  guardians: [{ relation: "father", name: "Pasang Sherpa", phone: "+977 9842222222", email: "", occupation: "Guide", isPrimary: true }],
  emergencyContactName: "Pasang Sherpa", emergencyContactPhone: "+977 9842222222", documents: [],
};

describe("mock student store", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    resetMockStudents();
  });
  afterEach(() => vi.useRealTimers());

  it("seeds ~60 students with the design's profile student", async () => {
    const stats = await run(mockSource.getStats());
    expect(stats?.total).toBe(60);
    const aarav = await run(mockSource.getStudent("stu-0001"));
    expect(aarav).toMatchObject({ name: "Aarav Thapa", className: "Class 8", section: "A", roll: 12, admissionNo: "A2025-1032" });
  });

  it("filters, searches, counts tabs and paginates", async () => {
    const page = await run(mockSource.getStudents({ classId: "c8", sectionId: "c8-A", page: 1, pageSize: 5, sort: { key: "roll", dir: "asc" } }));
    expect(page.rows).toHaveLength(5);
    expect(page.rows[0].roll).toBe(1);
    expect(page.counts.all).toBe(page.total);
    const search = await run(mockSource.getStudents({ search: "a2025-1032", page: 1, pageSize: 10 }));
    expect(search.rows.map((r) => r.name)).toEqual(["Aarav Thapa"]);
  });

  it("create, update, deactivate and delete change lists and stats", async () => {
    const created = await run(mockSource.createStudent(INPUT));
    expect((await run(mockSource.getStats()))?.total).toBe(61);
    expect((await run(mockSource.getStudents({ search: "nima", page: 1, pageSize: 10 }))).total).toBe(1);

    const updated = await run(mockSource.updateStudent(created.id, { ...INPUT, lastName: "Lama" }));
    expect(updated.name).toBe("Nima Lama");

    await run(mockSource.deactivateStudent(created.id, "Moved away"));
    expect((await run(mockSource.getStudent(created.id)))?.status).toBe("inactive");

    await run(mockSource.deleteStudent(created.id));
    expect(await run(mockSource.getStudent(created.id))).toBeNull();
    expect((await run(mockSource.getStats()))?.total).toBe(60);
  });

  it("suggests retention for failed students and promotes the rest", async () => {
    const scope = { yearId: "y-2025", classId: "c8", sectionId: "c8-A" };
    const candidates = await run(mockSource.getPromotionCandidates(scope));
    const failed = candidates.find((c) => c.name === "Anita Gupta");
    expect(failed?.result).toBe("fail");

    const actions = Object.fromEntries(candidates.map((c) => [c.id, c.result === "fail" ? "retain" : "promote"] as const));
    const result = await run(mockSource.promoteStudents({ from: scope, to: { yearId: "y-2026", classId: "c9", sectionId: "c9-A" }, actions }));
    expect(result.retained).toBe(1);
    expect(result.promoted).toBe(candidates.length - 1);
    expect((await run(mockSource.getStudent("stu-0001")))?.className).toBe("Class 9");
    expect((await run(mockSource.getStudent("stu-0005")))?.className).toBe("Class 8");
  });

  it("imports rows into the target class", async () => {
    const rows = [{ rowNo: 1, values: { name: "Pema Tamang", gender: "F", dateOfBirth: "2012-02-02", className: "", section: "", guardianName: "Dawa Tamang", phone: "9841000999", email: "", address: "Bhaktapur", bloodGroup: "" } }];
    const progress: number[] = [];
    const res = await run(mockSource.importStudents(rows, { yearId: "y-2025", classId: "c3", sectionId: "c3-B" }, (n) => progress.push(n)));
    expect(res.imported).toBe(1);
    expect(progress).toEqual([1]);
    const found = await run(mockSource.getStudents({ search: "pema", page: 1, pageSize: 5 }));
    expect(found.rows[0]).toMatchObject({ className: "Class 3", section: "B", gender: "Female", guardianPhone: "+977 9841000999" });
  });
});
