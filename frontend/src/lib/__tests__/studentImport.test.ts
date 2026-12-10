import { describe, expect, it } from "vitest";

import {
  autoFixValues,
  autoMapHeaders,
  IMPORT_FIELDS,
  missingRequired,
  normalizeDate,
  normalizeGender,
  normalizePhone,
  rowsFromTable,
  validateRows,
} from "../studentImport";

const CLASSES = Array.from({ length: 10 }, (_, i) => `Class ${i + 1}`);

describe("header matching", () => {
  it("maps common spellings and ignores unknown columns", () => {
    expect(autoMapHeaders(["Student Name", "Sex", "DOB", "Class", "Parent", "Mobile", "Notes"])).toEqual([
      "name", "gender", "dateOfBirth", "className", "guardianName", "phone", null,
    ]);
  });

  it("never maps two columns to the same field", () => {
    expect(autoMapHeaders(["Phone", "Mobile"])).toEqual(["phone", null]);
  });

  it("lists required fields that are not mapped", () => {
    expect(missingRequired(["name", "gender", null]).map((f) => f.field)).toEqual(["dateOfBirth", "guardianName", "phone"]);
  });

  it("round-trips the template headers", () => {
    expect(autoMapHeaders(IMPORT_FIELDS.map((f) => f.label))).toEqual(IMPORT_FIELDS.map((f) => f.field));
  });
});

describe("normalisers", () => {
  it("parses several date formats and rejects impossible dates", () => {
    expect(normalizeDate("2012-03-14")).toBe("2012-03-14");
    expect(normalizeDate("14/03/2012")).toBe("2012-03-14");
    expect(normalizeDate("12 May 2012")).toBe("2012-05-12");
    expect(normalizeDate("31/02/2012")).toBeNull();
    expect(normalizeDate("yesterday")).toBeNull();
  });

  it("normalises gender and Nepali mobile numbers", () => {
    expect(normalizeGender("F")).toBe("Female");
    expect(normalizeGender("unknown")).toBeNull();
    expect(normalizePhone("9841234567")).toBe("+977 9841234567");
    expect(normalizePhone("+977 980-112-3456")).toBe("+977 9801123456");
    expect(normalizePhone("98012AB345")).toBeNull();
    expect(normalizePhone("+977 981112233")).toBeNull();
  });
});

describe("row validation", () => {
  const table = [
    ["Name", "Gender", "DOB", "Class", "Guardian", "Phone"],
    ["Aarav Sharma", "Male", "14 Mar 2012", "Class 8", "Ramesh Sharma", "+977 9841234567"],
    ["Rohan Karki", "Male", "12 May 2012", "Class 8", "Hari Karki", "98012AB345"],
    ["Anita Gupta", "Female", "", "Class 8", "Anita Gupta", "+977 9811122334"],
    ["Aarav Sharma", "Male", "2012-03-14", "8", "Ramesh Sharma", "9841234567"],
    ["", "", "", "", "", ""],
  ];
  const rows = rowsFromTable(table, autoMapHeaders(table[0]));
  const validated = validateRows(rows, { classNames: CLASSES, hasTargetClass: true });

  it("drops blank lines and keeps file row numbers", () => {
    expect(rows.map((r) => r.rowNo)).toEqual([1, 2, 3, 4]);
  });

  it("flags each problem on the right field", () => {
    expect(validated[0].errors).toEqual([]);
    expect(validated[1].errors).toEqual([{ field: "phone", message: "Invalid phone number" }]);
    expect(validated[2].errors).toEqual([{ field: "dateOfBirth", message: "Date of birth missing" }]);
    expect(validated[3].errors).toEqual([{ field: "name", message: "Duplicate of row 1" }]);
  });

  it("requires a class only when no target class is chosen", () => {
    const noClass = rowsFromTable([table[0], ["Sita Thapa", "F", "2012-01-01", "", "Ram Thapa", "9841000000"]], autoMapHeaders(table[0]));
    expect(validateRows(noClass, { classNames: CLASSES, hasTargetClass: true })[0].errors).toEqual([]);
    expect(validateRows(noClass, { classNames: CLASSES, hasTargetClass: false })[0].errors[0].field).toBe("className");
  });
});

describe("auto-fix", () => {
  const blank = Object.fromEntries(IMPORT_FIELDS.map((f) => [f.field, ""])) as Parameters<typeof autoFixValues>[0];
  it("fixes case, spacing, gender, dates, phones, classes and blood groups", () => {
    const fixed = autoFixValues(
      { ...blank, name: "  maya   TAMRAKAR ", gender: "f", dateOfBirth: "14/03/2012", phone: "9841234567", className: "8", section: "a", email: "Maya@School.COM", bloodGroup: "b positive", guardianName: "HIRA TAMRAKAR" },
      CLASSES,
    );
    expect(fixed).toMatchObject({ name: "Maya Tamrakar", gender: "Female", dateOfBirth: "2012-03-14", phone: "+977 9841234567", className: "Class 8", section: "A", email: "maya@school.com", bloodGroup: "B+", guardianName: "Hira Tamrakar" });
  });

  it("leaves values it cannot be sure about", () => {
    const fixed = autoFixValues({ ...blank, name: "McDonald Rai", gender: "x", dateOfBirth: "31/02/2012", phone: "12345", className: "Class 14" }, CLASSES);
    expect(fixed).toMatchObject({ name: "McDonald Rai", gender: "x", dateOfBirth: "31/02/2012", phone: "12345", className: "Class 14" });
  });
});
