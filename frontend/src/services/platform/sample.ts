/**
 * Made-up people for previews and examples, in the current school's names so no
 * other school's names appear on its screens.
 */
import { seedProfile } from "@/mocks/schools";

export interface SamplePeople {
  student: string;
  first: string;
  father: string;
  mother: string;
  teacher: string;
  cashier: string;
}

export function samplePeople(): SamplePeople {
  const p = seedProfile();
  if (p.pinned) return { student: "Aarav Thapa", first: "Aarav", father: "Hari Thapa", mother: "Sita Thapa", teacher: "Bikash Rai", cashier: "Sagar Shah" };
  const surname = p.surnames[0];
  return {
    student: `${p.boyNames[0]} ${surname}`,
    first: p.boyNames[0],
    father: `${p.fatherNames[0]} ${surname}`,
    mother: `${p.motherNames[0]} ${surname}`,
    teacher: `${p.teacherFemale[0]} ${p.teacherSurnames[1]}`,
    cashier: p.empty ? "Cashier" : p.cashier.name,
  };
}
