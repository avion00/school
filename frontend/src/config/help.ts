/** Short "how to" articles, shown in the help panel for the page you're on. */
export interface HelpArticle {
  id: string;
  title: string;
  steps: string[];
}

interface PageHelp {
  match: RegExp;
  articles: HelpArticle[];
}

const article = (id: string, title: string, ...steps: string[]): HelpArticle => ({ id, title, steps });
const on = (match: RegExp, ...articles: HelpArticle[]): PageHelp => ({ match, articles });

export const SHORTCUTS: { keys: string; does: string }[] = [
  { keys: "Ctrl / ⌘ + K", does: "Search and quick actions" },
  { keys: "↑ ↓ then Enter", does: "Move through results and open one" },
  { keys: "Tab", does: "Next group in search; next field in forms" },
  { keys: "Esc", does: "Close a panel, dialog or search" },
  { keys: "P · A · L · E", does: "Mark present, absent, late or excused in a register" },
];

const PAGES: PageHelp[] = [
  on(/^\/dashboard/, article("dash", "Read the dashboard", "The top cards show today's headline figures.", "Press the arrow on a card to open the records behind it.", "Use Week, Month or Year on a chart to change the period.", "Switch between Overview, Finance and Academics at the top.")),
  on(/^\/students\/new/, article("add-student", "Add a student", "Fill in the student's details, then move to the next step.", "Add at least one guardian with a phone number.", "Check the summary, then press Save.", "The parent's account is created and their login sent automatically.")),
  on(/^\/students\/promotion/, article("promote", "Promote students", "Choose the class to promote from and to.", "Review the suggested Retain list.", "Move anyone who should repeat or leave.", "Confirm; records for the new year are created.")),
  on(/^\/students\/id-cards/, article("id-cards", "Print ID cards", "Choose a class or pick students.", "Pick a card design and colour.", "Check the preview, front and back.", "Press Print and choose card size paper.")),
  on(/^\/students\/[^/]+$/, article("student-profile", "Use a student profile", "Switch tabs for attendance, results, fees and documents.", "Press Edit to change details.", "Open the History tab to see who changed the record.")),
  on(/^\/students/, article("students", "Find and manage students", "Search by name or admission number.", "Filter by class, section or status.", "Tick students to promote, message or export them together.", "Open a row for the full profile.")),
  on(/^\/parents\/visits/, article("visits", "Book visits and log visitors", "Press + Book Appointment, find the parent and pick a free time.", "Confirm or suggest another time for requests from the parent app.", "Drag an appointment to move it; the parent is told.", "Check visitors in and out from the Visitor Log and print a pass.")),
  on(/^\/parents\/volunteers/, article("volunteers", "Organise volunteers", "Add a shift to an event with + Add Volunteer Shift.", "Use Auto-match preview to see who fits; untick anyone, then ask.", "Check volunteers in on the day, then close the shift to add their hours.", "Tick volunteers to send a thank-you or print certificates.")),
  on(/^\/parents\/aid/, article("aid", "Review financial aid", "Open an application and check the documents.", "Adjust the score if something isn't captured; it's a guide, not the decision.", "One person recommends, a second person approves.", "On approval the concession is applied in Fees and the family is told.")),
  on(/^\/teachers\/leave/, article("teacher-leave", "Approve teacher leave", "Open a pending request.", "Check which periods are affected.", "Approve to assign substitutes automatically, or reject with a reason.", "The teacher and substitutes are notified.")),
  on(/^\/teachers/, article("teachers", "Manage teachers", "Search the list or filter by department.", "Open a teacher for classes, timetable and leave.", "Use Class Assignments to balance periods.")),
  on(/^\/attendance\/students\//, article("register", "Mark a class register", "Choose the date.", "Press P, A, L or E for each student, or use Mark all present.", "Press Save. Parents of absent students are told.", "Without a connection your changes are kept and sent later.")),
  on(/^\/attendance\/leave/, article("student-leave", "Decide student leave", "Open a pending request and read the reason.", "Approve to mark those days excused.", "Reject with a short reason; the family is told.")),
  on(/^\/attendance\/alerts/, article("alerts", "Follow up on alerts", "Check who is at risk or often absent.", "Message the parents or ask the class teacher to call.", "Mark a follow-up resolved when done.")),
  on(/^\/attendance/, article("attendance", "Take and review attendance", "Open a class from the overview to see its register.", "Use Live Monitor to watch arrivals.", "Set cut-off times in Rules.", "Export reports from Reports.")),
  on(/^\/timetable\/generate/, article("generate", "Generate a timetable", "Check the rules and choose the classes.", "Press Generate and compare the score.", "Apply the draft.", "Publish it when you're happy.")),
  on(/^\/timetable/, article("timetable", "Work with the timetable", "Open a class or teacher to see their week.", "Drag a lesson to move it; clashes are shown.", "Use Daily Adjustments for substitutes.", "Publish so everyone sees the new version.")),
  on(/^\/exams\/[^/]+\/papers/, article("papers", "Review question papers", "Open a submitted paper.", "Read the checks and add comments to questions.", "Approve it, or ask for a redo with a note.")),
  on(/^\/exams\/[^/]+\/marks/, article("marks", "Enter and check marks", "Pick the class and subject.", "Type marks; invalid values are flagged.", "Return a sheet with a note, or approve it.", "Publish results once every sheet is approved.")),
  on(/^\/exams/, article("exams", "Run an exam", "Create the exam and set marks for each subject.", "Collect and approve question papers.", "Publish the routine and seat plan.", "Enter marks, compute results and publish them.")),
  on(/^\/finance\/collect/, article("collect", "Collect a fee", "Find the student by name or class.", "Tick the dues being paid or type an amount.", "Choose how they paid and confirm.", "Print or send the receipt.")),
  on(/^\/finance\/payments/, article("payments", "Find and correct payments", "Filter by date, class or method.", "Open a receipt to preview, print or send it.", "Ask to refund or void; another person approves.", "Voided receipts stay on record.")),
  on(/^\/finance\/dues/, article("dues", "Chase unpaid fees", "Filter by how long fees are overdue.", "Select families and send a reminder.", "Record a promise to pay.")),
  on(/^\/finance\/reconciliation/, article("reconcile", "Match bank payments", "Upload the bank statement.", "Review suggested matches.", "Confirm each match to create its receipt.")),
  on(/^\/finance/, article("finance", "Run the school's money", "The overview shows collections, dues and expenses.", "Set what each class pays in Fee Structure.", "Close the cash day before leaving.")),
  on(/^\/reports\/certificates/, article("certificates", "Issue a certificate", "Choose the type and the students.", "Check the preview and signatures.", "Generate; each gets a serial number.", "Reprints are marked Duplicate.")),
  on(/^\/reports/, article("reports", "Run a report", "Search the library by name.", "Choose the filters.", "Print, or download as Excel or CSV.", "Schedule it to arrive by itself.")),
  on(/^\/academics\/classes\/[^/]+\/sections\//, article("section", "Manage a section", "See its students, class teacher and room.", "Assign missing subject teachers from the list.", "Open the register or timetable from the page.", "Change seats or the room with Edit.")),
  on(/^\/academics\/classes\/[^/]+$/, article("class", "Set up a class", "Add sections and set their seats.", "On Curriculum, set periods a week and full marks for each subject.", "On Optional Subjects, record who takes what.", "A change during the year shows what it affects before saving.")),
  on(/^\/academics\/classes/, article("classes", "Classes and sections", "Each card shows students, seats and class teachers.", "Open a class for its sections and curriculum.", "Anything still to be set up is listed.", "Past years can be read but not changed.")),
  on(/^\/academics\/subjects/, article("subjects", "Subjects and curriculum", "Add each subject once, with its colour and code.", "On Curriculum, choose which classes study it, with periods and marks.", "Copy a class's curriculum to another to save typing.", "A subject in use is archived instead of deleted.")),
  on(/^\/academics\/syllabus/, article("syllabus", "Track the syllabus", "Choose a class and subject.", "On Chapters, list the chapters, their weight and target month.", "On Progress, tick chapters as each section finishes them.", "Sections behind the plan are marked Behind.")),
  on(/^\/academics\/houses/, article("houses", "Run the houses", "Auto-assign spreads students evenly and keeps siblings together.", "Choose house masters and captains with Edit.", "Award points with a reason, and an event if there was one.", "Fix a mistake with a correction entry; entries are never edited.")),
  on(/^\/communication\/compose/, article("compose", "Send a message or notice", "Choose who should get it.", "Write the title and message.", "Pick channels and check the SMS cost.", "Send now, schedule it or save a draft.")),
  on(/^\/communication\/inbox/, article("inbox", "Answer parents", "Open a conversation.", "Reply, or use a suggested reply.", "Assign it to a colleague or mark it resolved.")),
  on(/^\/communication/, article("communication", "Keep people informed", "Compose notices and messages.", "Check delivery in Campaigns.", "Plan events on the calendar.", "Let automations send routine alerts.")),
  on(/^\/users\/roles/, article("roles", "Change what a role can do", "Choose a role.", "Tick or untick permissions.", "Read the summary of what changes.", "Save; it applies at once.")),
  on(/^\/users/, article("users", "Manage accounts", "Search for a person.", "Open them to change roles or sign them out.", "Add accounts from school records.", "Answer access requests on the person's page.")),
  on(/^\/settings/, article("settings", "Change settings", "Search for a setting by name.", "Change it; a bar appears to save or discard.", "Confirm sensitive changes with your code.", "Undo a change from Change History.")),
  on(/^\/notifications/, article("notifications", "Handle notifications", "Action needed lists what is waiting for you.", "Approve or reject straight from the row.", "Snooze, mute or archive from the ⋮ menu.", "Choose channels and a daily digest in My Notifications.")),
  on(/^\/activity/, article("activity", "Check your activity", "Choose the period.", "Review your changes, approvals and exports.", "If you don't recognise a sign-in, change your password.")),
  on(/^\/audit/, article("audit", "Investigate a change", "Filter by module, person or date.", "Open a row to see before and after.", "Press Verify Integrity to check nothing was altered.", "Export needs your 2-step code and is itself recorded.")),
];

const GENERAL = article("basics", "Getting around", "Use the sidebar to open a module.", "Press Ctrl / ⌘ + K to find anything.", "The bell shows what needs your attention.", "Your account menu has your profile and activity.");

export function helpFor(pathname: string): HelpArticle[] {
  const found = PAGES.find((p) => p.match.test(pathname));
  return found ? [...found.articles, GENERAL] : [GENERAL];
}
