/** Every value below resolves to a CSS variable from src/styles/theme.css,
 *  so utility classes stay theme-aware (runtime color / font / size changes).
 *  @type {import('tailwindcss').Config} */
const token = (name) => `hsl(var(--color-${name}) / <alpha-value>)`;
const legacy = (name) => `hsl(var(--${name}) / <alpha-value>)`;

export default {
  darkMode: ["class"],
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    container: {
      center: true,
      padding: "2rem",
      screens: { "2xl": "1400px" },
    },
    extend: {
      fontFamily: {
        sans: ["var(--font-family)"],
        display: ["var(--font-family)"],
      },
      fontSize: {
        "2xs": ["var(--text-2xs)", { lineHeight: "1rem" }],
        xs: ["var(--text-xs)", { lineHeight: "1rem" }],
        body: ["var(--text-body)", { lineHeight: "1.25rem" }],
        sm: ["var(--text-sm)", { lineHeight: "1.25rem" }],
        base: ["var(--text-base)", { lineHeight: "1.5rem" }],
        title: ["var(--text-title)", { lineHeight: "1.5rem" }],
        lg: ["var(--text-lg)", { lineHeight: "1.75rem" }],
        xl: ["var(--text-xl)", { lineHeight: "1.75rem" }],
        "2xl": ["var(--text-2xl)", { lineHeight: "2rem" }],
        "3xl": ["var(--text-3xl)", { lineHeight: "2.25rem" }],
        kpi: ["var(--text-kpi)", { lineHeight: "1", letterSpacing: "-0.03em" }],
        display: ["var(--text-display)", { lineHeight: "1.1", letterSpacing: "-0.03em" }],
      },
      colors: {
        // ── Design tokens ──────────────────────────────────────────────
        bg: token("bg"),
        shell: token("shell"),
        surface: { DEFAULT: token("surface"), muted: token("surface-muted") },
        fg: { DEFAULT: token("text"), muted: token("text-muted") },
        hatch: token("hatch"),
        success: { DEFAULT: token("success"), soft: token("success-soft") },
        warning: { DEFAULT: token("warning"), soft: token("warning-soft") },
        danger: { DEFAULT: token("danger"), soft: token("danger-soft") },
        info: { DEFAULT: token("info"), soft: token("info-soft") },
        /** Attendance status colours (aliases of the status tokens, see theme.css). */
        attendance: {
          present: { DEFAULT: token("present"), soft: token("present-soft") },
          late: { DEFAULT: token("late"), soft: token("late-soft") },
          absent: { DEFAULT: token("absent"), soft: token("absent-soft") },
          excused: { DEFAULT: token("excused"), soft: token("excused-soft") },
          holiday: { DEFAULT: token("holiday"), soft: token("holiday-soft") },
        },
        /** Exam lifecycle statuses (aliases of the status tokens): bg-exam-approved-soft text-exam-approved. */
        exam: {
          "draft": { DEFAULT: token("exam-draft"), soft: token("exam-draft-soft") },
          "in-progress": { DEFAULT: token("exam-in-progress"), soft: token("exam-in-progress-soft") },
          "pending-review": { DEFAULT: token("exam-pending-review"), soft: token("exam-pending-review-soft") },
          "approved": { DEFAULT: token("exam-approved"), soft: token("exam-approved-soft") },
          "redo": { DEFAULT: token("exam-redo"), soft: token("exam-redo-soft") },
          "published": { DEFAULT: token("exam-published"), soft: token("exam-published-soft") },
          "locked": { DEFAULT: token("exam-locked"), soft: token("exam-locked-soft") },
        },
        /** Notification priorities: bg-priority-urgent-soft text-priority-urgent. */
        priority: {
          urgent: { DEFAULT: token("priority-urgent"), soft: token("priority-urgent-soft") },
          action: { DEFAULT: token("priority-action"), soft: token("priority-action-soft") },
          info: { DEFAULT: token("priority-info"), soft: token("priority-info-soft") },
          done: { DEFAULT: token("priority-done"), soft: token("priority-done-soft") },
        },
        /** Fees & Finance statuses: bg-fin-overdue-soft text-fin-overdue. */
        fin: {
          paid: { DEFAULT: token("fin-paid"), soft: token("fin-paid-soft") },
          partial: { DEFAULT: token("fin-partial"), soft: token("fin-partial-soft") },
          due: { DEFAULT: token("fin-due"), soft: token("fin-due-soft") },
          overdue: { DEFAULT: token("fin-overdue"), soft: token("fin-overdue-soft") },
          void: { DEFAULT: token("fin-void"), soft: token("fin-void-soft") },
          pending: { DEFAULT: token("fin-pending"), soft: token("fin-pending-soft") },
        },
        /** Payment method colours (dots, donut slices): bg-pay-esewa. */
        pay: {
          cash: token("pay-cash"),
          esewa: token("pay-esewa"),
          khalti: token("pay-khalti"),
          fonepay: token("pay-fonepay"),
          connectips: token("pay-connectips"),
          bank: token("pay-bank"),
          cheque: token("pay-cheque"),
        },
        /** Communication: channels (bg-ch-sms-soft text-ch-sms), message statuses (msg-*), event categories (evt-*). */
        ch: {
          app: { DEFAULT: token("ch-app"), soft: token("ch-app-soft") },
          sms: { DEFAULT: token("ch-sms"), soft: token("ch-sms-soft") },
          email: { DEFAULT: token("ch-email"), soft: token("ch-email-soft") },
          voice: { DEFAULT: token("ch-voice"), soft: token("ch-voice-soft") },
        },
        msg: {
          draft: { DEFAULT: token("msg-draft"), soft: token("msg-draft-soft") },
          queued: { DEFAULT: token("msg-queued"), soft: token("msg-queued-soft") },
          scheduled: { DEFAULT: token("msg-scheduled"), soft: token("msg-scheduled-soft") },
          sending: { DEFAULT: token("msg-sending"), soft: token("msg-sending-soft") },
          sent: { DEFAULT: token("msg-sent"), soft: token("msg-sent-soft") },
          delivered: { DEFAULT: token("msg-delivered"), soft: token("msg-delivered-soft") },
          read: { DEFAULT: token("msg-read"), soft: token("msg-read-soft") },
          acted: { DEFAULT: token("msg-acted"), soft: token("msg-acted-soft") },
          failed: { DEFAULT: token("msg-failed"), soft: token("msg-failed-soft") },
        },
        evt: {
          academic: { DEFAULT: token("evt-academic"), soft: token("evt-academic-soft") },
          exams: { DEFAULT: token("evt-exams"), soft: token("evt-exams-soft") },
          sports: { DEFAULT: token("evt-sports"), soft: token("evt-sports-soft") },
          cultural: { DEFAULT: token("evt-cultural"), soft: token("evt-cultural-soft") },
          meeting: { DEFAULT: token("evt-meeting"), soft: token("evt-meeting-soft") },
          holiday: { DEFAULT: token("evt-holiday"), soft: token("evt-holiday-soft") },
        },
        /** Role colours: bg-role-teacher-soft text-role-teacher. */
        role: {
          "school-admin": { DEFAULT: token("role-school-admin"), soft: token("role-school-admin-soft") },
          "principal": { DEFAULT: token("role-principal"), soft: token("role-principal-soft") },
          "accountant": { DEFAULT: token("role-accountant"), soft: token("role-accountant-soft") },
          "teacher": { DEFAULT: token("role-teacher"), soft: token("role-teacher-soft") },
          "staff": { DEFAULT: token("role-staff"), soft: token("role-staff-soft") },
          "student": { DEFAULT: token("role-student"), soft: token("role-student-soft") },
          "parent": { DEFAULT: token("role-parent"), soft: token("role-parent-soft") },
        },
        /** Report areas: bg-area-exams-soft text-area-exams. */
        area: {
          students: { DEFAULT: token("area-students"), soft: token("area-students-soft") },
          attendance: { DEFAULT: token("area-attendance"), soft: token("area-attendance-soft") },
          exams: { DEFAULT: token("area-exams"), soft: token("area-exams-soft") },
          fees: { DEFAULT: token("area-fees"), soft: token("area-fees-soft") },
          staff: { DEFAULT: token("area-staff"), soft: token("area-staff-soft") },
          official: { DEFAULT: token("area-official"), soft: token("area-official-soft") },
        },
        urgent: { DEFAULT: token("urgent"), soft: token("urgent-soft") },
        emergency: { DEFAULT: token("emergency"), soft: token("emergency-soft") },
        /** Grade colours A+ … NG: bg-grade-a-plus-soft text-grade-a-plus. */
        grade: {
          "a-plus": { DEFAULT: token("grade-a-plus"), soft: token("grade-a-plus-soft") },
          "a": { DEFAULT: token("grade-a"), soft: token("grade-a-soft") },
          "b-plus": { DEFAULT: token("grade-b-plus"), soft: token("grade-b-plus-soft") },
          "b": { DEFAULT: token("grade-b"), soft: token("grade-b-soft") },
          "c-plus": { DEFAULT: token("grade-c-plus"), soft: token("grade-c-plus-soft") },
          "c": { DEFAULT: token("grade-c"), soft: token("grade-c-soft") },
          "d": { DEFAULT: token("grade-d"), soft: token("grade-d-soft") },
          "ng": { DEFAULT: token("grade-ng"), soft: token("grade-ng-soft") },
        },
        /** Subject colours for timetable lessons: bg-subject-N / text-subject-N-fg (see theme.css). */
        subject: {
          1: token("subject-1-bg"),
          "1-fg": token("subject-1-fg"),
          2: token("subject-2-bg"),
          "2-fg": token("subject-2-fg"),
          3: token("subject-3-bg"),
          "3-fg": token("subject-3-fg"),
          4: token("subject-4-bg"),
          "4-fg": token("subject-4-fg"),
          5: token("subject-5-bg"),
          "5-fg": token("subject-5-fg"),
          6: token("subject-6-bg"),
          "6-fg": token("subject-6-fg"),
          7: token("subject-7-bg"),
          "7-fg": token("subject-7-fg"),
          8: token("subject-8-bg"),
          "8-fg": token("subject-8-fg"),
          9: token("subject-9-bg"),
          "9-fg": token("subject-9-fg"),
          10: token("subject-10-bg"),
          "10-fg": token("subject-10-fg"),
        },
        chart: {
          1: token("chart-1"),
          2: token("chart-2"),
          3: token("chart-3"),
          4: token("chart-4"),
          5: token("chart-5"),
        },
        house: {
          1: token("house-1"),
          2: token("house-2"),
          3: token("house-3"),
          4: token("house-4"),
          5: token("house-5"),
        },
        series: {
          1: token("series-1"),
          2: token("series-2"),
          3: token("series-3"),
          4: token("series-4"),
          5: token("series-5"),
        },
        /** AI accent: only for AI / automation features (see theme.css). */
        ai: {
          DEFAULT: token("ai"),
          foreground: token("ai-foreground"),
          light: token("ai-light"),
          from: token("ai-gradient-from"),
          to: token("ai-gradient-to"),
          glow: token("ai-glow"),
        },
        primary: {
          DEFAULT: token("primary"),
          foreground: token("primary-foreground"),
          dark: token("primary-dark"),
          mid: token("primary-mid"),
          light: token("primary-light"),
          soft: token("primary-soft"),
          glow: token("primary-glow"),
        },
        accent: {
          DEFAULT: legacy("accent"),
          foreground: legacy("accent-foreground"),
          violet: token("violet"),
          "violet-soft": token("violet-soft"),
          orange: token("orange"),
          "orange-soft": token("orange-soft"),
          gold: token("gold"),
          yellow: token("accent-yellow"),
          "yellow-foreground": token("accent-yellow-foreground"),
          pink: token("accent-pink"),
          "pink-foreground": token("accent-pink-foreground"),
        },
        // ── Legacy shadcn names (aliases of the tokens, see theme.css) ──
        border: legacy("border"),
        input: legacy("input"),
        ring: legacy("ring"),
        background: legacy("background"),
        foreground: legacy("foreground"),
        secondary: { DEFAULT: legacy("secondary"), foreground: legacy("secondary-foreground") },
        destructive: { DEFAULT: legacy("destructive"), foreground: legacy("destructive-foreground") },
        muted: { DEFAULT: legacy("muted"), foreground: legacy("muted-foreground") },
        card: { DEFAULT: legacy("card"), foreground: legacy("card-foreground") },
        popover: { DEFAULT: legacy("popover"), foreground: legacy("popover-foreground") },
        sidebar: {
          DEFAULT: legacy("sidebar-background"),
          foreground: legacy("sidebar-foreground"),
          primary: legacy("sidebar-primary"),
          "primary-foreground": legacy("sidebar-primary-foreground"),
          accent: legacy("sidebar-accent"),
          "accent-foreground": legacy("sidebar-accent-foreground"),
          border: legacy("sidebar-border"),
          ring: legacy("sidebar-ring"),
        },
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
        /* Tailwind's larger radii, tied to the tokens so Corner style reaches them. */
        xl: "var(--radius-md)",
        "2xl": "var(--radius-lg)",
        "3xl": "calc(var(--radius-md) * 2)",
        control: "var(--radius-md)",
        tile: "var(--radius-lg)",
        card: "var(--radius-xl)",
        shell: "var(--radius-2xl)",
        pill: "var(--radius-full)",
      },
      spacing: {
        card: "var(--space-card)",
        "card-body": "var(--space-card-body)",
        grid: "var(--space-grid)",
        shell: "var(--space-shell)",
        sidebar: "var(--sidebar-width)",
        "sidebar-collapsed": "var(--sidebar-width-collapsed)",
        topbar: "var(--topbar-height)",
      },
      /* Dashboard row proportions, measured from the reference designs
         (relative card widths per row). Used at xl and up. */
      gridTemplateColumns: {
        "dash-2-1-1": "minmax(0,2fr) minmax(0,1fr) minmax(0,1fr)",
        "dash-10-7-7": "minmax(0,10fr) minmax(0,7fr) minmax(0,7fr)",
        "dash-9-7": "minmax(0,9fr) minmax(0,7fr)",
        "dash-4-3-3": "minmax(0,4fr) minmax(0,3fr) minmax(0,3fr)",
        "dash-11-10-8": "minmax(0,11fr) minmax(0,10fr) minmax(0,8fr)",
        "dash-12-10-7": "minmax(0,12fr) minmax(0,10fr) minmax(0,7fr)",
        "dash-12-17": "minmax(0,12fr) minmax(0,17fr)",
        "dash-3-2": "minmax(0,3fr) minmax(0,2fr)",
        "dash-1-2": "minmax(0,1fr) minmax(0,2fr)",
        /** Fee counter: find · details · payment. */
        counter: "minmax(0,0.9fr) minmax(0,1.35fr) minmax(0,1fr)",
        /** Wide table + preview panel (payments). */
        "table-aside": "minmax(0,2.5fr) minmax(0,1fr)",
        /** Fee categories + class-wise amounts. */
        "fee-structure": "minmax(0,1fr) minmax(0,1.8fr)",
        /** Defaulter table + aging summary. */
        "dues": "minmax(0,3.1fr) minmax(0,1fr)",
        /** Form + side column (Add / Edit student). */
        "form-aside": "minmax(0,2fr) minmax(0,1fr)",
        /* Reports: a wide page preview beside a narrow rail; report cards beside favorites. */
        "main-rail": "minmax(0,1fr) 16rem",
        "main-aside": "minmax(0,3fr) minmax(0,1fr)",
        /* Certificates: people · preview · options. */
        "cert": "minmax(0,10fr) minmax(0,17fr) minmax(0,9fr)",
        /** ID cards: list · preview · settings. */
        "id-cards": "minmax(0,1fr) minmax(0,1.45fr) minmax(0,0.95fr)",
      },
      boxShadow: {
        card: "var(--shadow-card)",
        "card-hover": "var(--shadow-card-hover)",
        pop: "var(--shadow-pop)",
        shell: "var(--shadow-shell)",
        "ai-glow": "var(--shadow-ai-glow)",
      },
      transitionDuration: {
        fast: "var(--duration-fast)",
        normal: "var(--duration-normal)",
        slow: "var(--duration-slow)",
      },
      transitionTimingFunction: {
        out: "var(--ease-out)",
        spring: "var(--ease-spring)",
      },
      keyframes: {
        "accordion-down": {
          from: { height: "0" },
          to: { height: "var(--radix-accordion-content-height)" },
        },
        "accordion-up": {
          from: { height: "var(--radix-accordion-content-height)" },
          to: { height: "0" },
        },
      },
      animation: {
        "accordion-down": "accordion-down 0.2s ease-out",
        "accordion-up": "accordion-up 0.2s ease-out",
      },
    },
  },
  plugins: [require("tailwindcss-animate")],
};
