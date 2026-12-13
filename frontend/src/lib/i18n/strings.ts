/**
 * The UI strings that go through `t()`, with their English and Nepali text.
 * A starting point: shared labels first (sign-in, navigation, common
 * actions). Platform Settings → Languages & Translations edits them; edits
 * are kept in the platform settings store and laid over these.
 */
export interface UiString {
  key: string;
  module: string;
  en: string;
  /** Missing Nepali: shown in English until translated. */
  ne?: string;
}

export const UI_STRINGS: UiString[] = [
  { key: "auth.signIn", module: "Sign-in", en: "Sign in", ne: "साइन इन" },
  { key: "auth.secureSignIn", module: "Sign-in", en: "Secure sign-in", ne: "सुरक्षित साइन इन" },
  { key: "auth.needHelp", module: "Sign-in", en: "Need help?", ne: "सहयोग चाहियो?" },
  { key: "auth.contactSupport", module: "Sign-in", en: "Contact support", ne: "सहयोगमा सम्पर्क गर्नुहोस्" },
  { key: "auth.forgotPassword", module: "Sign-in", en: "Forgot password?", ne: "पासवर्ड बिर्सनुभयो?" },
  { key: "auth.encrypted", module: "Sign-in", en: "Encrypted", ne: "इन्क्रिप्टेड" },
  { key: "auth.twoStep", module: "Sign-in", en: "2-step protection", ne: "दुई-चरण सुरक्षा" },
  { key: "auth.anyDevice", module: "Sign-in", en: "Works on any device" },
  { key: "nav.dashboard", module: "Navigation", en: "Dashboard", ne: "ड्यासबोर्ड" },
  { key: "nav.students", module: "Navigation", en: "Students", ne: "विद्यार्थी" },
  { key: "nav.teachers", module: "Navigation", en: "Teachers", ne: "शिक्षक" },
  { key: "nav.attendance", module: "Navigation", en: "Attendance", ne: "हाजिरी" },
  { key: "nav.exams", module: "Navigation", en: "Exams", ne: "परीक्षा" },
  { key: "nav.finance", module: "Navigation", en: "Finance", ne: "आर्थिक" },
  { key: "nav.communication", module: "Navigation", en: "Communication", ne: "सञ्चार" },
  { key: "nav.timetable", module: "Navigation", en: "Timetable" },
  { key: "nav.reports", module: "Navigation", en: "Reports", ne: "प्रतिवेदन" },
  { key: "nav.settings", module: "Navigation", en: "Settings", ne: "सेटिङ" },
  { key: "common.save", module: "Common", en: "Save", ne: "सुरक्षित गर्नुहोस्" },
  { key: "common.cancel", module: "Common", en: "Cancel", ne: "रद्द गर्नुहोस्" },
  { key: "common.search", module: "Common", en: "Search", ne: "खोज्नुहोस्" },
  { key: "common.notifications", module: "Common", en: "Notifications", ne: "सूचनाहरू" },
  { key: "common.signOut", module: "Common", en: "Sign out", ne: "साइन आउट" },
  { key: "common.export", module: "Common", en: "Export" },
  { key: "common.print", module: "Common", en: "Print", ne: "प्रिन्ट" },
  { key: "students.admission", module: "Students", en: "New admission", ne: "नयाँ भर्ना" },
  { key: "students.class", module: "Students", en: "Class", ne: "कक्षा" },
  { key: "students.guardian", module: "Students", en: "Guardian", ne: "अभिभावक" },
  { key: "attendance.present", module: "Attendance", en: "Present", ne: "उपस्थित" },
  { key: "attendance.absent", module: "Attendance", en: "Absent", ne: "अनुपस्थित" },
  { key: "attendance.late", module: "Attendance", en: "Late", ne: "ढिलो" },
  { key: "finance.receipt", module: "Finance", en: "Receipt", ne: "रसिद" },
  { key: "finance.due", module: "Finance", en: "Due", ne: "बाँकी" },
  { key: "finance.paid", module: "Finance", en: "Paid", ne: "भुक्तानी भयो" },
  { key: "finance.collectFee", module: "Finance", en: "Collect fee" },
  { key: "exams.results", module: "Exams", en: "Results", ne: "नतिजा" },
  { key: "exams.marksEntry", module: "Exams", en: "Marks entry" },
  { key: "communication.compose", module: "Communication", en: "New message", ne: "नयाँ सन्देश" },
  { key: "student.home", module: "Student app", en: "Home", ne: "गृह" },
  { key: "student.timetable", module: "Student app", en: "Timetable", ne: "समय तालिका" },
  { key: "student.homework", module: "Student app", en: "Homework", ne: "गृहकार्य" },
  { key: "student.results", module: "Student app", en: "Results", ne: "नतिजा" },
  { key: "student.more", module: "Student app", en: "More", ne: "थप" },
  { key: "student.goodMorning", module: "Student app", en: "Good morning", ne: "शुभ प्रभात" },
  { key: "student.goodAfternoon", module: "Student app", en: "Good afternoon", ne: "शुभ दिन" },
  { key: "student.goodEvening", module: "Student app", en: "Good evening", ne: "शुभ साँझ" },
  { key: "student.now", module: "Student app", en: "Now", ne: "अहिले" },
  { key: "student.next", module: "Student app", en: "Next", ne: "अर्को" },
  { key: "student.today", module: "Student app", en: "Today", ne: "आज" },
  { key: "student.week", module: "Student app", en: "Week", ne: "हप्ता" },
  { key: "student.attendanceToday", module: "Student app", en: "Attendance today", ne: "आजको हाजिरी" },
  { key: "student.comingUp", module: "Student app", en: "Coming up", ne: "आउँदैछ" },
  { key: "student.notices", module: "Student app", en: "Latest notices", ne: "पछिल्ला सूचना" },
  { key: "student.homeworkDue", module: "Student app", en: "Homework due", ne: "बुझाउनुपर्ने गृहकार्य" },
  { key: "student.myId", module: "Student app", en: "My ID & Profile", ne: "मेरो परिचयपत्र" },
  { key: "student.exams", module: "Student app", en: "Exams", ne: "परीक्षा" },
  { key: "student.attendance", module: "Student app", en: "Attendance", ne: "हाजिरी" },
  { key: "student.noticesEvents", module: "Student app", en: "Notices & Events", ne: "सूचना र कार्यक्रम" },
  { key: "student.search", module: "Student app", en: "Search", ne: "खोज्नुहोस्" },
  { key: "student.submit", module: "Student app", en: "Submit", ne: "बुझाउनुहोस्" },
  { key: "student.reportCard", module: "Student app", en: "Report card", ne: "प्रगति विवरण" },
  { key: "student.settings", module: "Student app", en: "Settings", ne: "सेटिङ" },
  { key: "student.notifications", module: "Student app", en: "Notifications", ne: "सूचनाहरू" },
  { key: "student.notMarked", module: "Student app", en: "Not marked yet", ne: "अझै हाजिरी भएको छैन" },
  { key: "student.noSchool", module: "Student app", en: "No school today", ne: "आज विद्यालय बिदा" },
  { key: "student.seeAll", module: "Student app", en: "See all", ne: "सबै हेर्नुहोस्" },
  { key: "student.savedOffline", module: "Student app", en: "Saved for offline", ne: "अफलाइनका लागि सुरक्षित" },
];

export const UI_STRING_KEYS = new Set(UI_STRINGS.map((s) => s.key));
