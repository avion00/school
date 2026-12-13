# Component library

Reference for building pages in the dashboard design (Students, Teachers, Fees, …).
Everything here is presentational: data comes in through props, and every color, size,
radius, shadow and duration comes from the design tokens. **Never hard-code hex colors,
font sizes or font families in a component**; use the Tailwind classes listed below.

- [Theme and tokens](#theme-and-tokens)
- [Layout](#layout) · [Primitives](#primitives) · [Data display](#data-display) · [Charts](#charts) · [Loading, empty, error](#loading-empty-and-error) · [Motion](#motion)
- [Data layer: mocks → real API](#data-layer-mocks--real-api)
- [Sign-in and credentials](#sign-in-and-credentials): one login, the account store, credential card and slips
- [Settings module](#settings-module): `SettingRow`, the engine, formatters
- [Utility layer](#utility-layer-notifications-logs-system-pages-search-help): notifications, audit, system pages, search, help
- [Recipe: a new dashboard-style card](#recipe-a-new-card)

---

## Theme and tokens

All tokens live in **`src/styles/theme.css`** as HSL channels (`--color-primary: 150 56% 27%`).
Tailwind maps them in `tailwind.config.js`, so opacity modifiers work (`bg-primary/10`).

| Group | Tailwind classes |
|---|---|
| Brand | `primary`, `primary-dark`, `primary-mid`, `primary-light`, `primary-soft`, `primary-glow`, `primary-foreground` |
| Surfaces | `bg-bg` (page), `bg-shell` (content area), `bg-surface` (cards), `bg-surface-muted` |
| Text | `text-fg`, `text-fg-muted` |
| Status (text / soft background) | `success`, `warning`, `danger`, `info` + `-soft`; `accent-violet`, `accent-orange`, `accent-gold`, `accent-yellow`, `accent-pink` |
| Attendance status | `attendance-present`, `attendance-late`, `attendance-absent`, `attendance-excused`, `attendance-holiday` (+ `-soft`). CSS `--color-present/late/absent/excused/holiday`, aliases of success / warning / danger / info / muted, so a theme change or dark mode follows. Chip / icon tile / segment / ring / sparkline / calendar tone names: `present` `late` `absent` `excused` `holiday`. |
| Charts | `chart-1…5` (brand ramp), `series-1…5` (validated categorical colors, fixed order) |
| Exam statuses | `exam-draft`, `exam-in-progress`, `exam-pending-review`, `exam-approved`, `exam-redo`, `exam-published`, `exam-locked` (+ `-soft`). CSS `--color-exam-*`, aliases of muted / info / warning / success / danger / primary, so themes and dark mode follow. StatusChip tones of the same names (`ExamChipTone`); labels in `components/exams/meta.ts` (`EXAM_STATUS`, `PAPER_STATUS`). |
| Grades | `grade-a-plus`, `grade-a`, `grade-b-plus`, `grade-b`, `grade-c-plus`, `grade-c`, `grade-d`, `grade-ng` (+ `-soft`): a green → amber → rose ramp with light and dark sets (`--color-grade-*`; NG = muted). StatusChip tones of the same names (`GradeChipTone`); a scheme's bands carry their tone (`GradeBand.tone`), and `gradeTone(grade)` maps names. Never colour grades by hand. |
| Subject colours (timetable) | `subject-1…10` (tinted block background) + `subject-N-fg` (readable text / dot / bar fill), light and dark. CSS `--color-subject-N-bg/-fg`. Use the helpers in `lib/timetable/subjectColors.ts` (`subjectSurface`, `subjectDot`, `subjectBorder`, `subjectFillClass`, `subjectSvgFill`), never the classes by hand; a subject's index comes with its data (`SubjectInfo.colorIndex`). |
| Type scale (rem, scales with base size) | `text-2xs` 11 · `xs` 12 · `body` 13 · `sm` 14 · `base` 16 · `title` 17 · `lg` 18 · `xl` 20 · `2xl` 24 · `3xl` 30 · `kpi` 40 · `display` 42 |
| Radius | `rounded-control` (12) · `rounded-tile` (16) · `rounded-card` (20) · `rounded-shell` (28) · `rounded-pill` |
| Spacing | `p-card`, `gap-grid`, `p-shell`, `card-body` (title → body: `mt-card-body`, `gap-card-body`) |
| Density | `.density-compact` tightens card padding, grid gap and the large type sizes (rem, so the base font size still scales them); `.density-comfortable` restores them. The school picks one in Settings › Appearance; exam pages stay compact through `exams/ExamPage`. |
| Shadows | `shadow-card`, `shadow-card-hover`, `shadow-pop`, `shadow-shell` |
| Motion | `duration-fast` (150ms) · `duration-normal` (250ms) · `duration-slow` (400ms) · `ease-out` · `ease-spring` |
| Patterns | `bg-hatch` (diagonal "no data / pending" stripes) · `bg-shimmer` (skeleton sweep) · `bg-progress-stripes` (moving stripes on in-progress bars) · `animate-wave-in` (heatmap cells; delay via `--wave-delay`) · `animate-marquee` (live ticker; loop via `--marquee-duration`, pauses on hover / focus / `data-paused`) · `range-token` (range input in token colours; fill via `--range-fill`) |
| AI accent | `ai`, `ai-foreground`, `ai-light`, `ai-from`, `ai-to`, `ai-glow`; `bg-ai-gradient` (AI card surface), `bg-ai-solid` (AI button), `ai-glow` (slow breathing glow), `shadow-ai-glow`. **Only for AI / automation features**, always through the `ai` variants below, never as one-off violet classes. |

Legacy shadcn names (`bg-background`, `text-muted-foreground`, `border-border`, …) still work. They are aliases of the tokens.
Add a new custom scale name? Also add it to `src/lib/utils.ts` (tailwind-merge config), or `cn()` will drop it.

### ThemeProvider / useTheme (`src/theme`)

```tsx
const { primaryColor, aiColor, fontFamily, fontSizeBase, mode, density, corners, statusColors, resolvedMode,
        setPrimaryColor, setAiColor, setFontFamily, setFontSizeBase, setMode, update, reset, canChange, presets } = useTheme();

setMode("dark");                   // "light" | "dark" | "system"
update({ density: "compact" });    // several fields at once
canChange("mode");                 // may this person change it? Hide the control when false
```

The theme comes from the settings store, resolved school → role → person. A quick setter saves the
person's own preference when their role is allowed one, otherwise the school's setting for people who
may edit Appearance, otherwise nothing. `presets.fonts` includes the Devanagari faces (Mukta, Noto Sans
Devanagari, Hind) and every stack falls back to a Devanagari font, so Nepali text always renders.
`theme/preview.ts` shows a draft theme to the editor for 30 seconds without saving it;
`lib/settings/contrast.ts` warns about colours that are hard to read. In development the floating 🎨
button keeps the light/dark switch, the user switcher and the mock-data scenarios, and links to
Settings › Appearance. (`ThemeControls` remains only for the server-mode settings screen.)

---

## Layout

`components/layout/`

| Component | Purpose | Key props |
|---|---|---|
| `PortalLayout` | The signed-in frame for every role (used by `AppLayout`, `TeacherLayout`, …). Wires auth, nav permissions, search, notifications, messages. | `nav: NavGroup[]`, `portal: "admin" \| "teacher" \| "student" \| "parent"` |
| `AppShell` | Presentational frame: rounded container, glow, sidebar rail, topbar, mobile drawer | `sidebar`, `drawerSidebar`, `topbar`, `collapsed`, `drawerOpen`, `onDrawerOpenChange` |
| `Sidebar` | Brand, grouped nav, expandable sections, badges, sliding active indicator, promo, user block | `brand`, `groups`, `activeHref`, `collapsed`, `badges`, `promo`, `footer`, `onLogout`, `onNavigate` |
| `Topbar` | Search (Ctrl/⌘K), "✨ Ask AI", messages, notifications badge, account menu | `user`, `userLinks`, `onSearch`, `onOpenMessages`, `onOpenNotifications`, `unreadNotifications`, `onOpenNav`, `extra`, `onOpenAi?` (shows Ask AI; the admin layout opens `AIAssistantPanel`) |
| `UserMenu` | Account dropdown with links, light/dark/system, log out | `user`, `links`, `onLogout`, `children` (trigger) |
| `PageHeader` | Page title, description, actions, optional breadcrumbs above the title | `title`, `description`, `actions`, `size?: "default" \| "display"`, `breadcrumbs?: Crumb[]`, `breadcrumbHome?` (home icon, linking there), `descriptionBelow?` (the description runs under the title row, so actions stay level with the title) |
| `Breadcrumbs` | "Students / Aarav Thapa / Edit"; last item is the current page (`aria-current`) | `items: { label, to? }[]`, `home?` |
| `PromoCard` | Dark call-to-action card | `icon`, `title`, `description`, `action: { label, icon?, onClick }` |
| `SettingsLayout` | Settings frame: vertical section nav (≥lg, sliding bar) / horizontal scroll pills (phones) + the active section, which fades in | `sections: { id, label, icon, … }[]` (grouped entries get a heading), `active`, `onChange`, `label?`, `footer?`, `horizontal?`, `navTop?` (a search box above the list), `contentKey?` (restarts the entrance), `busy?`. Keep `active` in the URL. Used by Settings and Exams › Grading. The section has an entrance only: waiting for an exit animation (`AnimatePresence mode="wait"`) never finished when it held a sliding indicator or `layout` animation, which froze the section switch. |

Nav lives in `src/config/sidebarConfig.ts`. Add an item with `{ to, label, icon, perm? }`, and use
`children` for an expandable section. `activeOn?: RegExp` makes an item active on extra paths, beating the
longest-prefix rule (Teachers › All Teachers is active on `/teachers/:id`, `/:id/edit` and `/new`). Responsive behavior: ≥1280px full sidebar (user can collapse),
768–1279px icon rail, <768px drawer.

```tsx
<PageHeader size="display" title="Students" description="Everyone enrolled this year"
  actions={<Button shape="pill" size="lg"><Plus /> Add Student</Button>} />
```

---

## Primitives

`components/ui/`

**Button** (`button.tsx`). `variant`: `primary` (=`default`) · `outline` · `outline-primary` · `soft` · `ghost` · `secondary` · `link` · `danger` · `ai` (solid AI gradient, "✨ Auto-assign") · `ai-outline` (AI suggestion actions).
`size`: `xs` `sm` `default` `md` `lg` `xl` `icon`. `shape`: `rounded` \| `pill`. `loading`, `success`, `asChild`.
```tsx
<Button shape="pill" size="lg"><Plus aria-hidden /> Add Student</Button>
<Button variant="outline-primary" size="xs" shape="pill" loading={saving}>Approve</Button>
```

**IconButton** (`icon-button.tsx`). Round, icon-only; `label` becomes the aria-label. `variant`: `ghost` `surface` `outline` `solid` `glass`. `size`: `xs`–`lg`. `badge?: number`.
```tsx
<IconButton icon={Bell} label="Notifications" variant="surface" badge={3} onClick={open} />
```

**Card** (`card.tsx`). `variant`: `default` · `highlighted` (brand gradient + waves) · `dark-pattern` (deep brand + contour lines) · `ai` (AI gradient + slow glow; AI features only) · `plain`. `interactive` adds hover lift + press.
Pass `title` to get the header bar: `icon`, `iconStyle: "plain" | "tile"`, `subtitle`, `actions`, `menu: CardMenuItem[]` (⋮), `arrow: { label, to? | onClick?, icon? }` (↗, or your own glyph), `bodyClassName`, `wrapHeader?` (on narrow cards the actions drop under the title instead of squeezing it).
Without `title` it is a bare surface (legacy `CardHeader`/`CardContent` still exported). Also exported: `CardHeading`, `ArrowButton`, `CardMenu`.
```tsx
<Card title="Recent Payments" icon={CreditCard} arrow={{ label: "Open payments", to: "/billing/payments" }}
      menu={[{ label: "Export", icon: Download, onSelect: exportCsv }]}>
  …body…
</Card>
```

**StatusChip / TrendChip** (`StatusChip.tsx`). `tone`: `success` `warning` `danger` `info` `neutral` `brand` `violet` `orange` `ai`, plus the attendance tones `present` `late` `absent` `excused` `holiday` (IconTile, SegmentedControl and Timeline accept all of them too); `appearance`: `soft` · `solid` · `outline`; `size`: `sm` `md`; `dot`.
`TrendChip`: `value`, `direction: "up" | "down"`, `suffix`, `positive` (which direction is good), `inverse` (on brand cards).
```tsx
<StatusChip tone="warning">On Leave</StatusChip>
<StatusChip tone="brand" appearance="solid" size="md">Admitted</StatusChip>
<TrendChip value="5.2%" direction="up" suffix="from last year" />
```

**PersonAvatar / AvatarGroup** (`avatar.tsx`, `avatar-group.tsx`). Photo → generated cartoon (DiceBear "avataaars", generated locally) → initials.
`PersonAvatar`: `name`, `src?`, `seed?` (`false` = initials only), `size`: `xs` `sm` `md` `lg` `xl` `2xl`, `ring`. `AvatarGroup`: `items`, `maxVisible`, `size`.

**IconTile**: `icon`, `tone`, `size: sm | md | lg`, `round`. **ProgressBar**: `value`, `max`, `label` (required, for screen readers), `tone`, `track: default | inverse`, `size`, `striped?` (moving stripes, work in progress).
**Divider**: `orientation`, `inverse`. **PatternBackground**: `variant: waves | contour` (decorative).
**Drawer** (`drawer.tsx`): right slide-over. `title` (required), `description?`, `headerAction?`, `footer?` (pinned, e.g. a composer), `widthClassName`.

**SegmentedControl**. Animated pill tabs (Radix Tabs: arrow keys, Home/End).
```tsx
<SegmentedControl ariaLabel="Range" value={range} onChange={setRange}
  options={[{ value: "week", label: "Week" }, { value: "month", label: "Month" }]} size="sm" />
```
`dashboard/RangeTabs` is the ready-made Week/Month/Year version.
Options also take `count` (status tabs "Active 1,180"), `tone` (active colour, e.g. `danger` for "Errors") and `disabled`.
`variant`: `muted` (default) · `surface` (white track) · `pills` (separate bordered pills: profile tabs, Promote/Retain/Leave).
The caller renders the switched view, so tab triggers carry no `aria-controls`.
`semantics`: `tabs` (default, Radix Tabs) or `radio` (a form/row choice: Male/Female, Vertical/Horizontal). `size`: `xs` `sm` `md` `lg`; `iconOnly`; `stretch` (full width).
Radio only: `value={null}` = nothing chosen yet (no indicator; the first option is the tab stop). Options take `srLabel` when the visible label is short ("P" → "Present").

**Forms** (`input.tsx`, `textarea.tsx`, `DateInput`, `PhoneInput`, `PremiumSelect`, `checkbox`, `switch`, `form-field.tsx`).
All controls share `fieldControlClass` (height, radius, border, focus ring, `aria-invalid` styling) so they line up.
`Input` `inputSize: "default" | "lg"`. `PhoneInput` shows a fixed `prefix` ("+977"). `DateInput` is a native date input with a calendar button.
`PremiumSelect` adds `size: "pill"`, `invalid`, `icon`, `id` and aria props. `Checkbox` supports `checked="indeterminate"`. `Switch` has `size`.
**FormField** wires label → control → hint/error automatically (ids, `aria-describedby`, `aria-invalid`, live error):
```tsx
<FormField label="Date of Birth" required error={errors.dob?.message} edited={dirty.dob}>
  <DateInput {...register("dob")} />
</FormField>
```
`edited` shows the small "Edited" dot (edit forms); `labelAside` puts content right of the label.

**Dialog** (`dialog.tsx`): Radix dialog. Focus returns to whatever opened it, also for dialogs opened from code (no `DialogTrigger`).

**ConfirmDialog** (`confirm-modal.tsx`): `open`, `onOpenChange`, `title`, `description`, `icon`, `variant: "default" | "danger"`, `confirmLabel`, `loading`, `onConfirm`, `children` (extra content). Focus is trapped and returned.

**Callout**: `tone: info | warning | danger | tip`, `icon?`, `title?`, `actions?`. Used for warnings, tips and Danger Zone.

**ColorSwatchPicker**: `swatches: { id, label, hex }[]`, `value` (hex), `onChange`, `allowCustom?`, `size`. Used by Appearance settings and the ID card colours.

**Dropdown**. A menu on any trigger; pass `value` for select-style checkmarks.
```tsx
<Dropdown value={method} onSelect={setMethod} label="Payment method"
  items={[{ value: "all", label: "All methods" }, { value: "Cash", label: "Cash" }]}
  trigger={<Button variant="outline" shape="pill"><Filter /> Filter</Button>} />
```
**Tooltip** (`tooltip.tsx`): Radix, dark pill, scale+fade from origin. Lower-level `dropdown-menu.tsx` exports `DropdownMenuRadioItem` too.

**ImageViewer** (`ImageViewer.tsx`): full-screen photo viewer. `open`, `onOpenChange`, `images: { src, alt, downloadName? }[]`,
`index`, `onIndexChange`. Zoom with buttons, the wheel, double-click or +/−; drag to pan when zoomed;
swipe or ←/→ between images; thumbnails. Pair it with `ImageEditor` (crop / rotate / compress before upload).

---

## Data display

| Component | Props | Notes |
|---|---|---|
| `KpiCard` / `KpiCardSkeleton` | `label`, `value: number \| string`, `format?`, `highlighted?`, `trend?: KpiTrend`, `footer?`, `arrow?`, `sparkline?: number[]` | Numbers count up. `footer` replaces the trend (progress bar, "x of y" chip…). |
| `KpiCard` extras | `headerAside?` (e.g. `LiveBadge` before the ↗), `valueCaption?` ("periods/week" under the value) | Values in the `kpi` size never wrap. |
| `KpiCard` sparkline colour | `sparklineTone?: brand \| present \| late \| absent \| excused` | Late / absent trends in their status colour. |
| `KpiCard` tile layout | `iconStyle="tile"`, `icon`, `iconTone?`, `tone?: "warning" \| "danger"` (tinted card), `aside?` (ring, avatar), `sparklineArea?`, `valueSize?: "md"` | Student KPI rows: icon tile + label, value with a visual on the right, chip below. `KpiCardSkeleton tile`. The dashboard layout is unchanged when `iconStyle` is not `tile`. |
| `KpiCard` extras (exams) | `leading?` (ring or avatar in place of the tile), `iconRound?`, `valueSize?: "lg" \| "xl"` (xl: a name as the headline), `unit?` ("46 tests"), `value` optional (visual + label only), `tone?: "success"`, `body?` (custom content instead of the value row), `link?: { to, label }` (the whole card is the link, no ↗), `wrapLabel?` (two-line label) | In the tile layout a figure too wide for the card moves the visual to the next line. |
| `StatGroup` / `StatGroupSkeleton` | `items: { label, value (number or a node, e.g. a chip), format?, trend?, hint?, sparkline?, icon?, iconTone? }[]`, `layout?: "grid" \| "strip"`, `aside?` | 4 across with hairlines, 2×2 on tablets. `strip` = one compact row of icon + label + value with an `aside` (ring, AI chip): the register summary. `iconStyle="plain"` (strip): large untinted icons with the trend beside the value (Results overview). |
| `DataTable` / `TableSkeleton` | `columns: DataTableColumn<T>[]`, `rows`, `rowKey`, `caption` (a11y), `loading?`, `rowActions?`, `onRowClick?`, `pageSize?`, `empty?` | Column: `key`, `header`, `render`, `sortValue?` (enables sorting), `align?`, `width?`, `hideOnMobile?`. Scrolls sideways on narrow screens. No card chrome; put it in a `Card`. |
| `DataTable` (server / advanced) | `expandedRow?(row)` (full-width row under it; return null when collapsed), `selection?: { selected, onChange }`, `sort?` + `onSortChange?` (column `sortable`), `pagination?: PaginationProps` (server paging), `hiddenColumns?`, `rowTone?(row)`, `editingRow?(row)`, `rowLabel?(row)`, `dimmed?`, `error?: { message, onRetry }`, `stickyHeader?`, `density?`, `minWidth?` | Column `cellError?(row)` outlines a cell with the reason in a tooltip; column `edit: { label, value, onCommit }` turns cells into inputs on editing rows. Rows are keyboard-clickable. |
| `DataTable` looks and phones | `density: "default" \| "compact" \| "tight"`, `ruled?` (ruled columns in a frame), `editAppearance: "box" \| "ghost"` (plain values that become inputs on hover / focus), `maxHeight?` (with `stickyHeader`), `cardsOnPhone?` | With `cardsOnPhone`, below 640px each row is a card with the column headers as field labels (editing and errors work the same). Column `card: "title" \| "full" \| "hidden"` places it in the card; other columns share a three-column grid. |
| `Pagination` | `page`, `pageSize`, `total`, `onPageChange`, `onPageSizeChange?`, `pageSizes?`, `itemLabel?` | "Showing 1–10 of 60 students · rows per page · ‹ 1 2 … 6 ›". `pageWindow()` builds the page list. |
| `BulkActionBar` | `count`, `actions: { label, icon, tone?, onClick }[]`, `onClear` | Slides in when rows are selected ("2 selected · Promote · Delete"). |
| `SheetEditor` | `columns: { field, header, width?, required?, options?, placeholder? }[]`, `rows: { id, values, errors? }[]`, `onChange?`, `autoFix?`, `newRow?`, `actions?` | Spreadsheet for checking imported rows: type/Enter/Tab/arrows to edit, paste blocks from Excel, undo/redo, next error, fill selected rows, remove rows, "Fix common mistakes". Read-only preview without `onChange`. Used by Students › Bulk Import. |
| `FilterBar` / `SearchField` | `filters: { key, label, value, options, onChange }[]`, `onClearAll`, `view?` + `onViewChange?` (list/grid) · `SearchField`: `value`, `onChange` (debounced), `label`, `delay?` | Filter pills with an active count and "Clear all". |
| `ModuleActionCard` | `to` **or** `onClick`, `icon`, `title`, `description?`, `tone?`, `layout?: "row" \| "tile"` | Quick-link card: `row` = hub link row; `tile` = centred icon over the label (Quick Actions grid). With `onClick` it is a button (Popular Reports prefill the builder). `meta?` adds a small third line (when it was last changed). |
| `ClassChip` / `ClassBubbleGroup` | `label` · `classes: string[]`, `max?` | "8A │ 9B │ 10A +2" segmented pill; the rest in a tooltip. |
| `WorkloadBar` | `used`, `limit`, `unit?`, `name?`, `compact?` | "▬▬ 26/30 periods"; amber at the limit, red (bar and text) over it. `workloadTone()` lives in `lib/workload`. |
| `InfoItem` / `KeyValueGrid` | `icon?`, `label`, `value`, `size?: "md" \| "lg"` · grid: `items`, `columns` | Label/value pairs (admission summary, profile facts). |
| `ContactRow` | `name`, `relation`, `detail?`, `phone?`, `photoUrl?`, `onMessage?` | Parent/guardian row with call (`tel:`) and message buttons. |
| `PersonHeroCard` / `PersonHeroSkeleton` | `name`, `photoUrl?`, `online?`, `status?` (chip above the name), `chips`, `facts: { icon, label, value }[]`, `stats?: { icon, value, label }[]` (glass chips, top right) | Profile header for any person (students and teachers). Replaces `ProfileHeroCard`. |
| `PersonCard` / skeleton | `name`, `subtitle`, `photoUrl?`, `chips?`, `stats?`, `actions?`, `selected?` + `onSelectedChange?`, `onOpen?` | Grid-view card for any person (students now, teachers later). |
| `MonthCalendar` | `month`, `days: Record<iso, { tone, label }>`, `legend?`, `renderDay?(iso)` (e.g. avatars), `today?`, `compact?`, `weekStartsOn?: 0 \| 1` | Month grid with a status per day (attendance, leave calendar). Tones include the attendance tones and `holiday` (hatched). |
| `FileCard` | `title`, `fileName`, `size`, `date`, `verified?`, `url?` | Document tile with preview/download. |
| `Stepper` | `steps: { id, label }[]`, `current`, `completed?`, `onStepClick?`, `reachable?`, `size?`, `labelPlacement?: "below"` (labels under the dots, long connectors) | Completed / active / upcoming with an animated line; compact "2 of 4" on mobile. |
| `FromToSelector` | `from: SelectorField[]`, `to: SelectorField[]`, `action?` | Year/class/section → year/class/section (promotion). |
| `PhotoUpload` | `value: { url, file? } \| null`, `onChange`, `name`, `maxMb?`, `onError?` | Round photo picker with change/remove. |
| `FileDropzone` / `FileRow` | `onFiles`, `accept`, `maxBytes`, `multiple?`, `hint?`, `onError?`, `compact?` · row: `name`, `size`, `progress?`, `status?`, `state?: "done" \| "extracting"`, `detail?`, `onRemove?` | Drag & drop with highlight, size/type checks, progress rows. `extracting` shows a striped moving bar and a detail line (CV auto-fill). |
| `UnsavedChangesBar` | `visible`, `onDiscard`, `onSave`, `saving?`, `message?`, `saveLabel?` | Sticky bar for edit forms; pair with `useUnsavedChangesGuard`. |
| `PageSkeleton` | `variant: dashboard \| list \| form \| detail` | Lazy-route fallback shaped like the page. |
| `IdCard` | `person`, `school`, `face: front \| back`, `template: classic \| modern \| bold`, `orientation`, `accent?` (hex), `showQr`, `showBloodGroup`, `showSignature`, `scale?`, `print?`, `flat?` | Laid out once at design size and scaled with a transform (zoom, thumbnails); `print` sizes it to 54×86 mm. `accent` runs through `buildPalette`, so card colours stay token-driven. |
| `ScheduleTimeline` | `slots: { id, label, time, title, kind: class \| free \| substitution \| leave, detail? }[]`, `currentId?` | A day of periods; free ones hatched; the current one is highlighted with a sliding "Live" tag. |
| `AssignmentMatrix` | `rows`, `columns: { id, label, icon? }[]`, `cells: Record<"row:col", { person, conflict?, highlight?, fillIndex? }>`, `onCellClick` | Rows × columns of assignments. Cells are dnd-kit drop targets **and** buttons (click/tap/Enter → picker), "+ Assign" when empty, red outline + tooltip on conflicts, staggered pop-in for batch fills; sticky header and first column. Wrap in a `DndContext` (use `pointerWithin` collision). |
| `DraggablePersonList` | `people: { id, name, photoUrl?, subtitle, used, limit, disabledReason? }[]`, `mode: "drag" \| "pick"`, `onPick?`, `highlightIds?` | Searchable people with workload bars: draggable rows (`drag`) or buttons (`pick`, e.g. inside a dialog as the keyboard/touch alternative). |
| `PodiumCard` | `entries: { id, name, photoUrl?, subtitle, value, to? }[]`, `variant?: "stage"` | Top three with numbered medals; `stage` stands them on a podium (2 · 1 · 3) that rises into place. |
| `FeedbackCard` / skeleton | `author`, `role`, `rating`, `text`, `seed?`, `photoUrl?` | Quote with stars and who said it. |
| `StarRating` | `value` (0–5), `size?`, `showValue?` | Half-star precision; screen readers get "4.5 out of 5". |
| `GradeBadge` | `grade` | A green, B amber, lower red. |
| `MethodChip` | `method: qr \| biometric \| app-geo \| wifi \| manual \| face \| rfid`, `bare?` | How someone checked in. `bare` = icon + label without the pill (feed rows). |
| `RuleToggleRow` | `icon?`, `iconTone?`, `title`, `description?`, `checked`, `onCheckedChange`, `divided?` | Setting row with a switch named by its title (automation rules, attendance methods, permissions). |
| `BatteryIndicator` | `level` (0–100) | Battery glyph; fill by `scaleX`; amber ≤ 40, rose ≤ 20. |
| `TimeSelect` | `value` ("HH:MM"), `onChange`, `from?`, `to?`, `step?` (minutes), `invalid?` | PremiumSelect of times ("9:10 AM") with a clock icon. |
| `DayPills` | `days: { value, label }[]`, `value`, `onChange`, `label` | Toggle pills (working days); off days hatched. |
| `ThresholdSlider` | `label`, `value`, `onChange`, `min?`, `max?`, `step?`, `format?` | Native range input (arrow keys, Home/End) with a value chip. |
| `TimeRangeBar` | `segments: { label, from, to, tone }[]`, `markers: { time, caption, tone, highlight? }[]`, `title` | The school day as one bar (Early Entry · On Time · Late · Absent · School Hours). Short morning windows stay readable; segments resize with layout animations; on phones the times are listed under the bar. |
| `FormProgressCard` | `pct`, `steps: { id, label }[]`, `current`, `done` | Multi-step form aside: gauge + checklist (Add Student, Add Teacher). |
| `DangerZoneCard` | `entity`, `canDeactivate`, `onDeactivate`, `onDelete` | "Deactivate / Delete {entity}" on edit pages. |
| `ListItem` / `ListSkeleton` | `leading`, `title`, `subtitle?`, `meta?`, `metaClassName?`, `trailing?`, `onClick?`, `divided?` | Actions wrap under the text on narrow cards. |
| `Timeline` / `ActivityList` / `TimelineSkeleton` | `items: { id, title, description?, tone?, aside?, icon?, meta? }[]` (`meta` = right-aligned time) | `aside` = date tile; `ActivityList` takes `{ message, time, icon, tone }`. |
| `CountdownCard` / `CountdownCardSkeleton` | `title`, `target` (date), `icon?`, `caption?`, `actions?` | Live "12d : 08h : 45m"; `useCountdown(target)` hook in `hooks/`. |
| `GaugeCard` / `GaugePanel` / `GaugeSkeleton` | `title`, `segments: { label, value, kind: primary \| light \| hatch }[]`, `value`, `caption?` | Panel = gauge + legend without the card (for async cards). |
| `CalendarStrip` | `days: Date[]`, `selected` (YYYY-MM-DD), `onSelect`, `markedDays?` | Use `weekOf(date)` from `lib/dates`. |
| `CountUp` | `value`, `format?` | Respects reduced motion; screen readers get the final value. |

```tsx
<KpiCard highlighted label="Total Students" value={1245} format={formatCount}
  trend={{ value: "5.2%", direction: "up", suffix: "from last year" }}
  arrow={{ label: "Open students", to: "/students" }} />
```

---

## Charts

`components/charts/`. Load the `dataviz` skill before adding a new chart type.

| Component | Use | Key props |
|---|---|---|
| `PillBarChart` | Rounded bars per category (attendance, class scores) | `data: { label, value \| null, hatched?, fullLabel?, stack? }[]` (`stack: { key, label, value, fillClassName }[]` splits a pill into segments with a 2px gap, e.g. subjects per day), `title`, `max?`, `yTicks?`, `formatTick?`, `formatValue?`, `valueLabels?`, `badge?: { index, label }`, `defaultActive?` (-1 = none), `tone?`, `height?`, `reference?: { value, label }` (dashed line, "Avg 3.5"), `radius?`, `maxBarSize?` (ProgressBar also gained `showValue` / `formatValue`) |
| `LollipopChart` | Stems with dots, active one becomes a pill with its value (fee income) | same as above, plus `activeStyle?: "pill" \| "dot"` (thin stem + dot, profile terms) |
| `BarChart` | Grouped / stacked bars, 1–5 series | `data`, `xKey`, `series: { key, label, hatched? }[]` (hatched = "last term"), `title`, `stacked?`, `formatValue?` |
| `HorizontalBarChart` | Ranked bars with an optional reference line (workload vs "Avg: 26") | `data: { id, label, value, tone?, fillClassName?, marker? }[]` (`fillClassName`: a subject colour instead of a tone; `marker`: legend dot before the label), `title`, `max?`, `reference?: { value, label }`, `referencePosition?: "top" \| "bottom"`, `dense?` |
| `RadarChart` | Score profile over 5–8 axes (0–100) | `data: { axis, value, compare? }[]`, `title`, `valueLabel?`, `compareLabel?`, `height?` |
| `DonutChart` | Composition (≤5 slices, series colours) | `data`, `title`, `bare?` (no card / legend), `center?: { value, label }` |
| `HeatmapGrid` | Status squares: people × days, or weeks × weekdays for one person | `title`, `columns`, `rows: { id, label?, cells: HeatCell[], summary }[]`, `legend?`, `minWidth?`, `shape?: "square" \| "dot"` (dots: Student Spotlight) · helpers in `charts/heat.ts` (`HeatTone`, `HEAT_LEGEND`, `heatSummary`) |
| `AreaTrendChart` | Change over time, 1–5 series, crosshair tooltip | `data`, `xKey`, `series`, `title`, `formatValue?`, `reference?: { x, label }` (dashed marker + pill, "School starts 9:00"), `bandKey?` (rows where it is true get a hatched band: weekends / holidays), `yDomain?`, `yTicks?`, `xTicks?`, `dots?`, `fill?` (false = lines only) |
| `ClassHeatmapGrid` | Tiles coloured by a % band (class attendance) | `tiles: { id, label, pct \| null, name?, hint?, to? }[]`, `title`, `thresholds?` (`{ good: 95, watch: 90 }`), `gridClassName?` · bands and legend from `charts/heat.ts` (`pctBand`, `bandLegend`) |
| `GaugeChart` | Semicircle split into segments | `segments`, `value`, `caption`, `label` |
| `BarcodeStat` | Number + row of thin lines showing a share | `label`, `value`, `ratio?`, `tone: neutral \| mixed \| solid \| success \| danger` |
| `Sparkline` | Tiny trend line | `data`, `label`, `inverse?`, `area?` (soft fill under the line), `tone?: brand \| present \| late \| absent \| excused` |
| `RingChart` | Single-percentage donut (attendance rate; the "ProgressRing") | `value` (0–100), `label`, `tone?: brand \| success \| warning \| danger \| inverse \| present \| late \| absent \| excused`, `thickness?`, `showValue?` (number in the middle) + `size?: xs \| sm \| md \| lg`, `format?` |
| `DotTrend` | A few points joined by a line over a soft area, dots in HTML so they stay round (student GPA across exams) | `points: { label, value }[]` (renders nothing under 2), `label`, `format?`, `className` (height; it can flex to fill) |
| `HatchPattern` / `hatchFill(id)` | The one hatch, inside an SVG `<defs>` | Outside SVG use `bg-hatch`. |
| `ChartLegend`, `ChartLegendSeries`, `ChartTooltipPill`, `ChartTooltipCard` | Legend and tooltip building blocks | |

Rules:
- `PillBarChart` `tone` may return `warning` to flag one column (the lowest class). Bars grow in once; live data updates redraw in place, so value labels and badges never blink.
- `null` values draw as full hatched "no data" pills.
- Hover anywhere in a column's band, or focus the chart and press ←/→, to move the highlight.
- Every chart renders a visually hidden data table, so no value is tooltip-only.
- Multi-series charts take colors in fixed order (`seriesColor(i)`); there are 5 validated slots, and further series should fold into "Other".

---

## AI and live

`components/ai/` and `components/live/`. Reusable in every module; text comes from `services/aiService.ts`.

| Component | Props | Notes |
|---|---|---|
| `AIInsightCard` | `title`, `items: { id, icon?, text, leading?, actionLabel?, onAction?, doneLabel? }[]`, `loading?`, `error?: { onRetry }`, `headerAction?` (default "Powered by AI"; pass an "Apply all" button), `generatedAt?`, `dismissOnDone?`, `children?`, `illustration?` (picture left of the list: the single-action "AI Recommendation" card), `rowAppearance?: "row" \| "plain"` | Card `variant="ai"`; suggestions appear one by one; "Thinking…" shimmer while loading; footer "Generated automatically · 2 min ago". |
| `AISuggestionRow` | `icon?`, `text`, `leading?`, `actionLabel?`, `onAction?` (promise → spinner → ✓), `doneLabel?`, `onDone?`, `appearance?: row \| plain` | Throw from `onAction` to stay idle (show your own toast). |
| `AiText` | `text` | Renders `**name**` as emphasis (AI services return plain strings). |
| `AiBadge`, `AutoFilledTag`, `AIThinking` | | "✨ Powered by AI" chip · "✨ auto-filled" tag for form labels (`FormField labelAside`) · shimmer rows + "Thinking…". |
| `AIAssistantPanel` | `open`, `onOpenChange`, `onSend(messages) → Promise<AIChatMessage>`, `suggestions?`, `title?`, `intro?` | Slide-over chat (`Drawer`); the admin layout wires it to `aiService.chat` (loaded on demand) with the `config/ai.ts` prompts. |
| `SmartFilter` | `example`, `applied?`, `onSubmit(text) → Promise<summary>`, `onClear?` | "✨ Smart filter" chip → inline input → applied summary with ✕. |
| `AiRobot` | `className?` | The AI mascot as inline SVG in the AI tokens (Question Papers, Paper Review). Decorative. |
| `LiveDot` / `LiveBadge` | `tone?`, `pulse?`, `size?` · `label?` | Pulsing dot (transform + opacity, off for reduced motion) · "● Live" chip. |
| `PresenceStatus` | `presence: in-class \| free \| on-leave \| late \| absent \| inactive`, `label?` | One label and tone per state (`components/live/presence.ts` → `PRESENCE`). |
| `LiveTicker` | `items: { id, node, text }[]`, `label?`, `action?` | Thin bar: Live badge + a continuous marquee (transform). Hover, focus or the pause button stops it; reduced motion → a static one-line list; newest item announced politely. |
| `LiveFeedList` | `events: { id, name, photoUrl, classLabel?, method, location, time, result: on-time \| late \| unknown }[]`, `renderAction?(event)`, `label?` | Rows slide in at the top, newest tinted, On time / Late / Unknown chips; e.g. a Review button on unknown faces. `aria-live`. |
| `DeviceTile` | `name`, `count`, `status: online \| offline \| restarting`, `onRestart?`, `highlighted?` | Camera tile: blurred token-coloured scene (never a real image of people), shimmer while online, Restart when offline (spinner → green dot). |
| `CountdownRing` | `secondsLeft`, `total`, `cycleKey`, `label?` | Seconds left in a repeating cycle (rotating QR), ring empties smoothly (SVG stroke). |

---

## Loading, empty and error

Wrap every async card body in **`AsyncContent`**:

```tsx
const query = useRecentPayments();
<Card title="Recent Payments" icon={CreditCard}>
  <AsyncContent query={query} skeleton={<TableSkeleton rows={4} />}
                empty={{ title: "No payments yet", icon: Receipt }} compact>
    {(rows) => <DataTable caption="Recent payments" columns={COLUMNS} rows={rows} rowKey={(r) => r.id} />}
  </AsyncContent>
</Card>
```

- **Loading:** shows `skeleton`. Size it like the content so nothing shifts. Primitives: `Skeleton`, `SkeletonText`, `SkeletonCircle`, `SkeletonRect`, `ChartSkeleton`.
- **Loaded:** fades the content in. `null` or `[]` counts as empty; override with `isEmpty`.
- **Error:** shows `ErrorState` with a "Try again" button.
- **Refetch:** while a new range loads (`placeholderData: keepPreviousData`), the old content is dimmed instead of flashing a skeleton.
- **Props:** `frame` wraps empty/error states in a card for whole-card widgets; `inverse` gives light text on dark cards.

`EmptyState` and `ErrorState` can also be used on their own.

## Motion

Constants and variants live in `src/lib/motion.ts` and mirror the CSS duration and easing tokens.

- **Entrances:** `<Stagger>` + `<StaggerItem>` give a staggered fade-up for grids.
- **Panels:** `panelSwap` for tab panels (with `AnimatePresence`).
- **Popovers:** `popIn` for popovers.
- **Steps:** `stepSlide` (direction-aware slide + fade; pass `custom={direction}`) for stepper and import steps.
- **Bars / cards:** `slideUp` for bars rising, `cardFlip` (rotateY) for the ID card front/back.
- **Sliding indicators:** shared `layoutId` with `indicatorSpring` (SegmentedControl, Sidebar, CalendarStrip).
- **Live lists:** `listItemIn` (new rows slide in at the top), `successCollapse` (an applied AI suggestion leaves), `popInStagger` (cells filling one by one, `custom` = index), `highlightFlash` (one-off highlight overlay, e.g. auto-filled fields).
- **Timetable:** `liftOnPick` (a picked-up lesson), `settleSpring` (a dropped lesson gliding to its new cell via `layoutId`), `shakeX` (a refused drop), `pulseOnce` (new version ✓), `fillWave` (cells filling after generation, `custom` = index).
- **Attendance:** `tileColor` (a colour layer cross-fades when a value changes), `collapseOut` (a decided item leaves a list; pair with `layout`), `MARQUEE_SECONDS_PER_ITEM` (ticker speed).
- **Hover lift:** `Card interactive`. It uses a transform plus an opacity-faded shadow layer.

Animate only `transform` and `opacity`. `MotionConfig reducedMotion="user"` (in `main.tsx`) and the CSS `prefers-reduced-motion` guards turn motion off for users who ask.

---

## Hooks and printing

| Hook / component | Use |
|---|---|
| `useUrlState(defaults)` → `[state, update, reset]` | Page state (search, filters, tab, page, sort, view) in the query string. Defaults are left out of the URL; updates replace history. Pure helpers `readUrlState` / `writeUrlState`. |
| `useDebouncedValue(value, ms)` | Debounce a value (search boxes). |
| `useUnsavedChangesGuard(dirty)` → `{ blocker, allowNextNavigation }` | Blocks in-app navigation (`useBlocker`, needs the data router in `main.tsx`) and tab close while a form is dirty; render a `ConfirmDialog` from `blocker`. |
| `useNow(intervalMs)` | The current time, ticking (live clocks, current period); pauses while the tab is hidden; cleaned up on unmount. |
| `useSchoolNow(intervalMs)` | The **school clock** (`services/clock.ts`): real time during school hours, otherwise today at 9:20 AM; follows dev time travel (dev panel › School clock). Use it for every "now" (Now line, current period, presence). |
| `useWindowedRows(ref, { count, rowHeight, overscan?, enabled? })` | Long fixed-height lists: the visible row range and spacer heights (Master timetable). |
| `usePrint()` → `{ printing, print }` + `print/PrintSheet` | Render a `PrintSheet` while `printing`; `print()` opens the browser print dialog ("Save as PDF" = download). Only the sheet prints (A4, see `styles/print.css`). A dark theme switches to light while printing. |

---

## Data layer: mocks → real API

```
src/types/dashboard.ts      shared entity types (UI depends only on these)
src/mocks/dashboard/*.ts    realistic mock data (Nepali names, Rs, eSewa/Khalti), relative dates
src/services/source.ts      fromSource({ mock, real?, empty }), USE_MOCKS, simulated delay
src/services/dashboard.ts   getDashboardStats(), getWeeklyAttendance(range), … + mutations
src/hooks/dashboard/        React Query hooks: useDashboardStats(), … + optimistic mutations
```

- **Switching to the real API:** set `VITE_USE_MOCKS=false` (`.env.development`). Services with a `real` fetcher then call the API. Stats, weekly attendance and weekly fee income already map `/dashboard/summary/` and `/dashboard/analytics/`. Services without one keep serving mocks until you add it.
- **Adding a backend endpoint:** add a `real: async () => map(await get("/…"))` to that service in `services/dashboard.ts`. No component changes.
- **Empty responses:** in development, an empty real response falls back to mock data.
- **Testing states:** the dev panel's *Mock data* switch (Normal / Slow / Empty / Error) resets the dashboard queries.

### Student module

```
src/types/student.ts             module types (rows, profile, tabs, promotion, import, ID cards)
src/mocks/students.ts            seeded generator: 60 students + attendance/results/fees/documents/activity
src/services/student/source.ts   StudentDataSource interface
src/services/student/mockSource  in-memory store (create/edit/delete/import/promote mutate it)
src/services/student/apiSource   Django endpoints via api/students.ts mappers; missing fields → null ("—")
src/services/student/index.ts    studentService (picks the source by USE_MOCKS) + validateImport
src/lib/studentImport.ts         xlsx/csv parse (lazy), header auto-mapping, row validation, template
src/hooks/students/useStudents   query hooks under ["students", …]; mutations refresh students + dashboard
```

Pages live in `routes/students/*`, page-specific widgets in `components/students/*` (`meta.ts` holds status/fee/activity display maps and `suggestAction`).

### Teacher module

```
src/types/teacher.ts            module types (+ re-exports the shared AI types from types/ai.ts)
src/lib/teachers.ts             reference data: departments, subjects, weekdays and periods (from the bell defaults), helpers
src/mocks/teachers.ts           seeded generator: 68 teachers, teaching assignments (the timetable input), attendance, leave, performance
src/services/teacherService.ts  in-memory store + every read/write (mock-only for now); schedules come from the timetable store
src/services/automationService  pure logic: substitutes, auto-assign, balancing, conflicts, scoring, ids and logins
src/services/aiService.ts       `AiService` interface + mock (insights, CV extraction, summaries, chat, smart filter)
src/hooks/teachers/             useTeachers (queries and mutations under ["teachers", …]) and useTeacherAi
```

- **Swapping in the backend:** replace the bodies in `teacherService.ts`; for a real AI, implement `AiService` in `aiService.ts`. No UI changes.
- **Consistency:** every write changes the one store and invalidates `["teachers"]`, so the list, hub, substitutions, profile and workload update together.
- **Live views:** Live Staff Status refetches every 30 s. Times come from the school clock (`useSchoolNow` / `schoolNow()`), so "current period" views have something to show outside school hours.

Pages live in `routes/teachers/*` (hub, list, profile + 7 lazy tabs, add/edit, assignments, attendance, leave, performance); page widgets in `components/teachers/*` (`meta.ts`: department tones, attendance/leave/method labels, date formatting; `form/*`: the shared `TeacherForm` used by Add and Edit).

### Parents module

```
src/types/parents.ts               Guardian, GuardianLink, Family, ParentNote, EngagementStats; Part 2–4 placeholders; view models
src/lib/parents/                   pure engine (tested): phone, families, contacts, duplicates, engagement
src/services/parentsStore.ts       tenant store: guardians, links, families, notes, engagement. THE source of parent data
src/services/parentsService.ts     scoped reads and audited writes (module "parents"); phones masked without parents.contacts.view
src/hooks/parents/useParents.ts    queries under ["parents", …]; writes also refresh students, comm, access and finance
```

- **One source:** Students (guardians on the profile), Finance (payer, sibling order), Communication (parent contacts),
  Users & Access (parent accounts link to guardian ids), Attendance (absence alerts) and Exams/Academics (sibling keys)
  all read `parentsStore` selectors: `guardiansOfStudent`, `primaryGuardianFact`, `primaryContactOf`, `siblingKeyOf`,
  `childNumberOf`, `parentNamesOf`, `familyContacts`.
- **Writes:** `syncStudentGuardians` (student create/edit/import) or `parentsService` (Parents pages). Never edit a
  module's own copy of a parent.
- **Mocks and cycles:** `mocks/*` must not import `parentsStore` (it reaches Finance and Communication); pass a function
  in instead, as `createFinanceSeed(list, childNumberOf)` does.

Pages live in `routes/parents/*` (Overview, All Parents, Visits, Volunteers, Financial Aid, Meetings, and a "Coming next" page for Links and the profile). Widgets in
`components/parents/*`: `meta.ts` (relation, app status, engagement band, tab labels), `overview/OverviewWidgets`,
`list/ParentRowActions`, `list/ParentQuickView` (Drawer). Compose takes `?to=people:id1,id2` to message named parents.

**Part 6: visits, volunteers, financial aid**

```
src/lib/parents/appointments.ts    slots from weekly hours, booking problems, clashes, reminders, no-shows (tested)
src/lib/parents/volunteers.ts      skill / fairness matching, auto-match without double booking, hours (tested)
src/lib/parents/aid.ts             rubric score, budget status, two-person rule, concession preview (tested)
src/services/parentToolsStore.ts   tenant store "parent-tools": staff hours, appointments, visitors, volunteers, shifts, aid, rules
src/services/parentToolsService.ts scoped, audited service; parentToolsCounts() and parentToolAudiences() for other modules
src/services/parentGroups.ts       Communication's parent groups (volunteers, volunteers by skill, aid recipients, appointments tomorrow)
src/hooks/parents/useParentTools.ts queries under ["parents", "tools", …]; writes also refresh finance, comm and dashboard
src/lib/reports/catalogue/parents.ts Visitor Log, Appointments Summary, Volunteer Hours, Aid Decisions & Budget, Contact Verification
```

| Component | What it does | Key props |
|---|---|---|
| `parents/visits/AppointmentWeekGrid` | Sunday–Friday by half hour; overlapping appointments share the slot in lanes; drag a confirmed upcoming block to move it; a list per day on phones | `days`, `today`, `now`, `appointments`, `onOpen(id)`, `onMove(id, start, end)` |
| `parents/visits/AppointmentDrawer` | One appointment: family snapshot, purpose / link, Check in · Complete with outcome · No-show · Cancel with message, follow-ups | `id`, `onClose`, `onMove` |
| `parents/visits/VisitDialogs` | `BookAppointmentDialog` (parent search, person, free slot, mode) and `SlotDialog` (confirm / suggest / move) | `staff`, `today` |
| `parents/visits/VisitorLogPanel` | Day's visitors with Check out and a date picker; `NewVisitorDialog`; `VisitorPassSlip` (A5 print with QR) | `today`, `onNew` |
| `parents/visits/AvailabilityPanel` | Weekly hours (DayPills + TimeSelect), days off, most per day | `staff`, `today` |
| `parents/volunteers/VolunteerPanels` | `VolunteersTable` (skill filter, thank-you, certificates), `ShiftsPanel` (needed vs assigned, check-in), `SkillsPanel`, `MatchDialog`, `AddShiftDialog` | `data` |
| `parents/aid/AidParts` | `ScorePill` (score with ⓘ breakdown), `NewAidDialog`, `AidRulesDrawer`; labels in `aid/aidMeta` | — |
| `parents/meetings/MeetingsWidgets` | `ScheduleCard` (Today/Week toggle, `CalendarStrip`, rows with mode chip and Live · Join / Open / Done, red "Now" line), `PtmCard`, `RequestsCard` (Confirm), `FollowUpsCard` (checkbox completes), `ModeChip`, `ChildChips` | `rows`, `now`, `onOpen(id)` … |
| `parents/meetings/ScheduleMeetingDrawer` | Type, parent search with child chips, "With" staff, purpose pills, How tiles, ✨ suggested times (free slots), duration, agenda with ✨ Draft agenda, reminders / confirm / Nepali switches | `open`, `defaults` (`parentId`, `studentId`, `purpose`, `prefer`), `onCreated(id)` |
| `parents/meetings/MeetingDetailsDrawer` | Brief (snapshot, ✨ brief, agenda, past meetings) · Notes (agenda checklist, ✨ Tidy notes, ✨ Extract action items) · Summary (✨ English / नेपाली, action items, Send to Parent); Join, Reschedule, Message, Mark as No-show | `id`, `now`, `onClose` |
| `parents/meetings/MeetingSettingsDrawer` | Defaults for new meetings (length, way to meet, reminders, ask to confirm) | `open`, `onClose` |

- **Aid → Fees:** approval calls `grantAidConcession` (financeService): an active tuition concession, older ones removed,
  audited in Fees. Finance's own approval queue is skipped because two people have already approved.
- **Communication:** audience rule `{ kind: "parent-group", group, skill? }`; the directory reads the groups lazily
  (`parentGroups: () => …`) so building Communication never builds the parent-tools store.
- **Meetings:** `meetingsService` (tenant store, seeded around the demo clock); mock AI in `aiService` (`draftMeetingAgenda`,
  `meetingBrief`, `tidyMeetingNotes`, `extractActionItems`, `summarizeMeeting`) — always editable suggestions. Invites,
  reminders and summaries go to parents through `toPeople`.
- **Certificates:** template type `volunteer` ("Certificate of Appreciation"), printed from the Volunteers tab.

### Attendance module

```
src/types/attendance.ts             statuses, records, check-ins, devices, follow-ups, leave, reports, rules
src/lib/attendance.ts               time helpers (toMinutes, formatTime), rate %, working days, validateHours
src/mocks/attendance.ts             seeded store: 1,245 students (the Student mocks + roster-only top-ups), today = dashboard numbers,
                                    Class 8 · A as in the design, 25 devices, follow-ups, leave, scheduled reports, rules, upcoming holidays
src/services/attendanceService.ts   in-memory store; every number is computed from the records; live views use the school clock
src/services/automationService.ts   + classifyCheckin, reclassify, autoMarkAbsent, notifyParents, applyApprovedLeave, flagAtRisk, simulateCheckins
src/services/aiService.ts           + getAttendanceInsights, getFollowUpSuggestions, checkLeaveRequest, parseReportQuery,
                                    getRulesRecommendation, getRegisterSuggestion
src/hooks/attendance/               useAttendance (keys under ["attendance", …]; one date under ["attendance", "day", date]) and useAttendanceAi
```

- **One store, everything derived:** saving a register updates the class card, heatmap, hub KPIs, trend and the dashboard; approving leave excuses the student in the register; saving rules re-classifies every record and the at-risk list; restarting a device updates "Devices online".
- **Live:** `useLiveAttendance()` (Hub, Students, Live Monitor) runs `simulateCheckins` while mounted; it pauses while the tab is hidden or auto-marking is paused, and stops on unmount. Outside school hours the school clock (`services/clock.ts`) pins live views to 9:20 AM.
- **Backend:** replace the bodies in `attendanceService.ts` (same names); `api/attendance.ts` keeps the backend register / monthly hooks the teacher portal uses.

Pages live in `routes/attendance/*` (hub, students, class register, live monitor, alerts, leave, reports, rules; Attendance › Teachers renders `routes/teachers/TeacherAttendanceOverviewPage`). Page widgets are in `components/attendance/*`:
- `meta.ts`: labels, tones, date formats, `registerPath`.
- `AttendanceStatusSwitch`: P / L / A / E radio group.
- `StudentAttendanceCard`: normal / review / absent variants.
- `ClassAttendanceCard`, `AtRiskStudentCard`, `ClassPickerDialog`, `ExportMenu`, `HolidayList`.

Also used:
- `components/reports/*`: `ReportBuilder` (with the AI "Describe a report" line), `ReportPreview`, `ScheduledReportRow`.
- `components/leave/LeaveRequestRow`: the shared leave request row (teacher `row` layout, student `columns` layout).
- `components/print/PrintTable`: printable table for PDF exports and registers.
- `lib/exportTable`: CSV / Excel from one row model; SheetJS loads on demand.

### Timetable module

```
src/types/timetable.ts             bell schedules, slots, rooms, versions, lessons, availability, rules, adjustments, conflicts,
                                   generation, view models, AI types
src/lib/timetable/                 week.ts (Sun–Fri), bellDefaults.ts (Regular / Friday / Exam / Event), rulesDefaults.ts,
                                   subjectColors.ts, buildContext.ts, readiness.ts (per class: subjects × teacher × periods vs
                                   the week; missing teachers, teachers over their limit, classes that don't fit)
src/lib/scheduler/                 pure engine + tests: detectConflicts, validateMove / validateSwap (indexed, < 5 ms), suggestFixes,
                                   findSubstitutes, scoreTimetable, generateTimetable (greedy + repair + local search; optional groups
                                   as parallel blocks; `startFrom: "current"` keeps lessons near today's cells), scheduler.worker.ts
src/mocks/timetable.ts             seed on top of the Teacher seed: ~40 rooms, availability, v12 / v11 generated (0 hard conflicts,
                                   1,080 periods), a Class 8A draft with 2 changes, special days, today's adjustments from approved leave
src/services/clock.ts              schoolNow(), isSchoolHours(), dev time travel (get / set / subscribeDevClock)
src/services/timetableService.ts   the ONE schedule store (lessons, bells, versions, draft + undo / redo, adjustments, rules, rooms);
                                   getTimetableFacts() for the Teacher / Attendance / Dashboard services; getTimetableAiFacts() for the mock AI
src/services/automationService.ts  + applyLeaveToTimetable, applySpecialDay, onPublish, simulateClock
src/services/aiService.ts          + getTimetableSuggestions, explainConflict, smartAdjustBellSchedule, checkRulesFeasibility
src/hooks/timetable/               useTimetable (keys under ["timetable", …]; writes also refresh ["teachers"], ["attendance"],
                                   ["dashboard"]; optimistic move / swap; useGenerator runs the Web Worker) and useTimetableAiAction
```

- **Single source of truth:** teacher assignments are the generator's *input*; the published version's lessons are the timetable everyone reads. The Teacher service derives `ClassAssignment.slots`, a teacher's day and week, presence and substitutions from this store. Approving a teacher's leave creates the same adjustments the Adjustments page shows. Attendance period bars use the date's bell schedule. Saving assignments moves the lessons to the new teacher.
- **Draft:** edits go to a draft with per-class snapshots for undo / redo; publishing makes a new version (v12 → v13) and notifies the chosen audiences.
- **Backend:** replace the bodies in `timetableService.ts` (same names); the scheduler can stay client-side or move server-side unchanged.

Components (`components/timetable/`):

| Component | Use | Key props |
|---|---|---|
| `TimetableGrid` | Rows (days, classes, teachers, rooms) × the day's slots. Sticky header and first column, hatched break columns, Now line, keyboard grid (arrows; Space picks up / drops; Enter opens; Esc cancels), drag-and-drop inside a `TimetableDnd`, windowed rows | `caption`, `columns: Slot[]`, `rows: { id, label, sub?, ariaLabel, current? }[]`, `lessonAt(rowId, slotId)`, `isOpen?`, `editable?`, `density?: normal \| compact`, `secondary?: teacher \| class \| none`, `showRoom?`, `freeStyle?: blank \| hatched`, `dimmed?`, `now?: { slotId, progress, label, rowId? }`, `onLessonClick?`, `onEmptyClick?`, `windowed?`, `rowHeaderLabel?` |
| `TimetableDnd` | Drag layer around a grid and palette: live validation colours (fits / possible / blocked + reason pill); refused drops shake; its own screen-reader messages | `validate(item, target) → MoveCheck`, `onDrop`, `renderOverlay`, `describeTarget`, `describeItem`. `useTimetableDnd()` (`dndContext.ts`) exposes `pick` for "Move with keyboard". |
| `LessonBlock` | One lesson: subject colour, teacher or class, room; substitute (dashed + icon), conflict (danger ring), locked, ghost / dragging / picked | `lesson: LessonView`, `density?`, `secondary?`, `showRoom?`, `ghost?`, `dragging?`, `picked?`. Also `SubjectDot`, `EmptyLessonSlot` ("+ Add"). |
| `NowLine` | The moving "Now" line with a time pill (transform only) | `x`, `label`, `top?`, `height?` |
| `LessonPopover`, `AnchoredMenu`, `MenuActions` | Lesson details and actions anchored to a cell (Radix menu); `AnchoredMenu` for any cell menu ("Add subject") | `lesson`, `anchor`, `when?`, `actions: { id, label, icon, onSelect, tone?, disabled?, separated? }[]`, `onClose` |
| `LessonEditDialog` | Change a lesson's subject, teacher or room | `lesson`, `reference`, `subjectIds`, `onSave(patch)` |
| `SubjectPalette` | Subjects with "placed / required" (✓ when complete); drag, or choose and click a period, to add | `items: { subject, placed, required }[]`, `editable?`, `selectedId?`, `onSelect?` |
| `HappeningNowStrip` | Current slot, progress, time left, next slot, lessons in progress | `now: HappeningNow`, `onLessonClick?` |
| `TimetableDayList` | Phone layout: day tabs and that day's periods | `days`, `day`, `onDayChange`, `slots`, `lessonAt`, `today?`, `currentSlotId?`, `editable?` |
| `ChangeList` | Unpublished changes with per-item undo and "Discard all" | `changes`, `onUndo(id)`, `onDiscardAll`, `busy?` |
| `PublishDialog` | Scope (this class / all), audiences, channels, note → progress → "v13 published ✓" | `section`, `changes: { thisClass, all }`, `classesWithChanges`, `defaults`, `onPublish(req)` |
| `VersionHistoryDrawer` | Versions with their status; restore an archived one as a draft | `versions`, `onRestore`, `restoring?` |
| `generate/GenerateSteps` | The Generate wizard's steps: `ScopeStep` (classes by level, start from, keep locked), `PeriodsStep` (teaching days, bell schedules read-only), `ReadinessStep` (per-class table with Fix links), `PreferencesStep`, `SummaryAside` (counts + readiness checklist), `RunPanel` (progress ring, streaming log, Cancel), `ResultPanel` (metrics, preview grid, compared-to-current bars, Apply as Draft / Publish) | `config`, `onChange(patch)`, `readiness`, `result`, `current` |
| `hub/HubWidgets` | Hub cards (KPIs, Happening Now, bell, subject load, free now, AI suggestions, quick actions) | `TimetableSuggestionsCard` takes `date`, `sectionId?`, `teacherId?` |

Extended for the timetable (they look the same where already used): `ScheduleTimeline` (`kind: "break"`; `orientation="vertical"` with a time column, for bell schedules), `HorizontalBarChart` (`fillClassName`, `marker`), `PillBarChart` (`stack`), `useNow` (pauses while hidden).

Pages live in `routes/timetable/*`: Hub; Class Timetable (`/timetable/class` goes to the last class viewed); Generate (`?step=scope|periods|subjects|preferences|review`, runs in the Web Worker, "Apply as Draft" opens the Class Timetable in edit mode); Daily Adjustments (`?date=`; KPIs, changes grouped by period with Approve / Reject and ✨ Suggest from `findSubstitutes`, leave and events, the day's timeline, and a New Adjustment drawer checked live by `timetableService.checkAdjustment`; a swap records both periods). Teacher Timetable (`?teacher=&view=single|all&date=`): Single view = teacher strip, weekly `TimetableGrid` (class · room, substitute tag, leave rows closed), Today / Workload by Day / ✨ Suggestion cards, A4 landscape print (`PrintTable landscape`); All view = `teachers/AllTeachersView` (teachers × periods, Free-in-period filter, "Assign substitution" drawer writing to the shared adjustments store). `useUrlState` updates take `{ push: true }` to add a history entry. Master Timetable (`?by=class|teacher|room&day=sun..fri&grade=&section=&subject=&q=&zoom=comfortable|compact|dense`): `timetableService.getMasterGrid({ by, date, source })` gives rows × the date's bell schedule with substitutions, room changes and event periods applied, plus that date's clashes (`detectConflicts` on the lessons as they run) and teacher limits; side panel `timetable/master/MasterSidePanel` (Room Usage → By Room, Conflicts → focus + pulse the cell, Summary); Export PDF (`PrintTable landscape`) and Full Screen (Fullscreen API). `TimetableGrid` gained opt-in `tooltips`, `focusCell` and row `leading` / `muted`. Teacher, Master and Adjustments headers: a calendar icon (`CalendarPopover`) picks the date (`?date=`), a chip "Mon, 14 Dec ×" returns to today. Master zoom: −/85%/+ control, Ctrl/⌘ + wheel and touchpad pinch (`?zoom=`, default compact). Printing a weekly grid uses `timetable/TimetablePrintSheet` (A4 landscape letterhead, period × day grid with break bands, subject key; `compact` for the Master view). Bell Schedule (`/timetable/bell-schedule?schedule=`): schedule tabs, `timetable/bell/PeriodsEditor` (drag / keyboard reorder, shift-following toggle, per-row errors from `validateSlots`), `bell/DayPreview` (to scale, Now line), "When it's used" (days, season range, shift, changes-apply-from date, archive / restore), `bell/SpecialDaysCard` (month calendar + list; exam / event days arrive automatically, holidays closed); saving shows the impact (`impactOfChange`) and can flag class timetables ("Needs review" chip until published) or open the generator. Pure helpers in `lib/scheduler/bell.ts` (`validateSlots`, `shiftFollowing`, `dayTotals`, `scheduleForDate`, `effectiveOn`, `impactOfChange`); `timetableService.scheduleFor(date)` and attendance cut-offs (`dayStartShift`) follow them. Attendance Rules & Settings also moved to Settings (`/settings/attendance/:sub` — general, school-hours, methods, late-absent, holidays, notifications, permissions; section `routes/settings/sections/AttendanceSection.tsx`, same cards from `attendance/rules/RulesCards`; `/attendance/rules?section=` redirects). Sections with their own nav group are listed in `lib/settings/subPages.ts` (`SUB_PAGES`). Timetable Settings live in Settings as their own nav group (`lib/settings/timetableSubs.ts`: Teachers & Classes, Subjects, Rooms, Publishing at `/settings/timetable/:sub`; section `routes/settings/sections/TimetableSection.tsx` keeps one draft across the four pages; `/timetable/rules` redirects there): rules draft edited with `timetable/rules/parts` (`NumberRule`, `SubjectChips`, `RuleBlock`) and `RuleToggleRow`, saved with Save Rules / `UnsavedChangesBar` (navigation guard), reset to defaults; `rules/RoomsTab` (rooms by type with weekly use, add / edit / remove — removal blocked while lessons use it). Adjustments: `ensureDemoDay` gives each school day (−14…+21 days) a mock set of changes; only lessons that run that day are shown; row ⋮ menu (Change teacher, Remind, Undo — `removeAdjustment`), Approve all (`approveAllAdjustments`), exam duties in their own card. The old Class Routine routes redirect to `/timetable`.

### Examinations module

```
src/types/exam.ts                  sessions, exams + lifecycle, subject setup, question papers (structured content, comments,
                                   versions), routine, rooms / seats / duties, marks + flags, grading, results, class tests,
                                   report cards, page view models
src/lib/exams/                     pure engines + tests: grading.ts (gradeFor, validateScheme, subject / student results,
                                   weighted results, ranking), routine.ts (generateRoutine, validateRoutineMove), seating.ts
                                   (generateSeating, validateSeatSwap), invigilation.ts (assignInvigilators, suggestInvigilators),
                                   marksValidation.ts (validateEntry, detectAnomalies), paperCheck.ts (checkPaper), random.ts
src/mocks/exams.ts                 seed on the shared data (staff, sections, assignments, attendance rosters, holidays, the
                                   timetable's rooms): First Terminal published, Second Terminal in preparation (64 papers, 52
                                   ready, routine published, seating in progress), Final planned, last session archived, class tests
src/lib/exams/examClock.ts         the exam calendar's "today" (see Demo date below)
src/services/examService.ts        the ONE exam store; getExamFacts() for the Timetable, Student, Teacher and Dashboard services;
                                   getExamAiFacts() for the mock AI
src/services/automationService.ts  + assignPaperSetters, schedulePaperReminders, lockMarksAfter, onResultsPublished,
                                   applyExamDaysToTimetable, syncInvigilationToTimetable
src/services/aiService.ts          + getExamSummary, reviewPaper, explainMarksFlags, suggestClassTestTopic, draftRemark, checkGrading
src/services/feeStatusService.ts   hasDues(studentId) — mock; "hold results for unpaid fees" uses it
src/hooks/exams/useExams.ts        keys under ["exams", …]; writes also refresh ["timetable"], ["students"], ["teachers"], ["dashboard"]
src/hooks/exams/useExamWorkflows.ts papers, routine, seating, class tests, marks, grading, results, report cards, exam AI
```

- **One source of truth:**
  - Students, sections and attendance % come from the Attendance store.
  - Teachers and who-teaches-what come from the Teacher module; paper setters come from Teacher Assignments.
  - Exam rooms are the timetable's classrooms.
  - A published routine becomes "Exam Day" special days in the timetable, so lessons don't run for the exam classes. Invigilation duties become `duty` adjustments, so the teacher is busy in Teacher Timetable, Adjustments, presence and substitutes.
- **Feeds other modules:** Dashboard "Upcoming Exams" and the next-exam countdown (`getExamFacts().upcoming / nextExam`), Student Profile results (`studentResults`, published exams only), Teacher performance "Results" for Term 1 and the year (`teacherPassRate`).
- **Published results are frozen:** publishing stores a snapshot; later grading changes recalculate only unpublished exams.
- **Demo date:** `.env.development` sets `VITE_EXAM_DEMO_DATE=2025-11-25`, so the exam store behaves as the designs do (session 2025–26, Second Terminal 8–18 Dec, "starts in 13 days"). `getExamFacts()` moves dates by whole weeks for the other modules (weekdays stay); the Dashboard countdown counts days from today so it matches. Without the variable (tests, production) everything is real time.
- **Backend:** replace the bodies in `examService.ts` (same names). The engines are plain TypeScript and can run server-side.

Components (`components/exams/`):

| Component | Use | Key props |
|---|---|---|
| `ExamPage` | The frame of every exam page: compact density, "⌂ Exams / …" breadcrumbs, display title and actions | `title`, `description?`, `crumbs`, `actions?`, `className?` |
| `ExamCard` | A terminal exam: status, dates, countdown, lifecycle bar (solid once published, segmented while in preparation), the numbers for its stage and a split button (next action + ⋮); the current exam is ringed | `summary: ExamSummary`, `stages?`, `onEdit?`, `onDuplicate?`, `onArchive?`, `onDelete?` |
| `ExamSwitcher` | Swaps `:examId` in `/exams/:examId/...` and keeps the page and query | `examId` |
| `SessionTimeline` | The session on one axis: months, monthly-test dots, exam markers (done / current / upcoming), a Now marker and a call-out for the current exam | `start`, `end`, `today`, `items: TimelineItem[]` |
| `SubjectSetupTable` | One class's papers: theory / practical full marks, pass marks, duration, include switch; edited in place, errors on the cell; cards on phones | `rows`, `subjects`, `onChange(row)`, `caption` |
| `hub/HubWidgets` | Hub cards (KPIs, lifecycle, timeline, needs your action, last performance, upcoming tests, AI summary, exam calendar drawer) | each takes the `ExamHub` view model |
| `PaperCard` | A question paper on the board: subject strip, setter, due / overdue / status chip, pages, marks check, AI coverage, redo comment, Remind | `card: PaperCardView`, `to`, `onRemind?`, `dragging?` |
| `DocumentViewer` | A paper as a document: pages, zoom, version compare, comment pins, checker findings, watermark | `content`, `compareWith?`, `pins?: Map<id, DocumentPin>`, `findings?`, `focus?`, `onPinClick?`, `watermark?` |
| `PaperEditor` | Edit sections and questions (text, marks, chapter, difficulty) | `content`, `chapters`, `fullMarks`, `onChange` |
| `PaperPanels` | `ChecklistCard` (paper checks, go to question), `BlueprintCard` (chapter coverage, difficulty mix), `CommentThread` (chat with replies, resolve, pin to a question) | `check`, `onGoTo`; thread: `comments`, `questions`, `onAdd`, `onReply`, `onResolve` |
| `SeatMap` | One room's desks with the teacher desk; swap by drag or by choosing two seats, refused swaps explain why | `room`, `seats`, `canSwap?`, `onSwap?`, `readOnly?`, `wave?` |
| `Grades` | `GradeChip`, `GradeScaleBand` (0–100 band; segments move with transforms), `GradeBandEditor` (editable bands, problems on cells, cards on phones), `GradePreview` (marks → grade) | `scheme`, `issues`, `onChange` |
| `ReportCard` | One student's report card on a design-size sheet in Classic / Modern / Minimal; `ReportCardFit` (`zoom?`, `maxHeightRem?`) scales it to its container; `print` sizes it for `PrintSheet` | `data: ReportCardData`, `template`, `display` (rank, attendance, chart, QR), `scale?`, `print?` |
| `SchoolEmblem` | The school mark on documents | `className?` |
| `PublishResultsDialog` | Confirm → progress → ✓ for publishing or scheduling results | `open`, `onOpenChange`, `examName`, `students`, `scheduleFor`, `onPublish()` |
| `meta.ts` | `EXAM_STATUS`, `PAPER_STATUS`, `STAGE_ICON`, `stageSteps`, `gradeTone`, `weightStyle` (result-share colours), `REPORT_TEMPLATES`, `formatRange` / `formatDay` / `formatWeekday` / `formatStamp`, `formatDuration` / `parseDuration`, `classesLabel`, `countdown`, `asLesson` / `asColumn` (show routine entries and class tests in `TimetableGrid`) | |

Extended for exams (they look the same where already used):

- `Stepper`: `variant="lifecycle"` (stages with status, icon and count, plus a progress bar), `variant="compact"` (segmented bar for cards); `StepDef` gains `icon`, `meta`, `status`.
- `StatusChip`: exam and grade tones (`ChipTone` is unchanged; the wider union is `StatusChipTone`).
- `LessonBlock`: `detail`, `layout: "stacked" | "centered" | "inline"`, `pending` (outlined while waiting for approval), `tag` ("Practical").
- `TimetableGrid`: `columnLabel`, `lessonDetail`, `lessonTag`, `emptyCell`, `emptyText`, `ruled`, `tight`, `blockLayout`, `pending`, `closedRowLabel` (a closed row as one hatched band), `showRowHeaderLabel`. Routine and Class Tests reuse it with `TimetableDnd` (dates × classes).
- `VersionHistoryDrawer`: `description`.

New shared:

| Component | Use | Key props |
|---|---|---|
| `ui/NumberStepper` | − value + for small whole numbers; arrows, PageUp / PageDown, Home / End | `value`, `onChange`, `min`, `max`, `step`, `suffix`, `label` |
| `ui/KanbanBoard` | Columns of cards with dnd-kit drag (announced by card and column name); `canMove` explains refused moves; a "Move to…" menu is the non-drag path; status tabs on phones. Links inside a card keep Enter | `columns` (`headerClassName?`, `bodyClassName?`), `items`, `getId`, `statusOf`, `renderCard`, `canMove`, `onMove`, `label`, `itemLabel`, `limit?`, `moreLabel?`, `menuExtras?`, `columnMin?` |
| `ui/StatusMatrix` | Rows × columns of status pills (marks by class × subject; reusable for fees / homework); `StatusLegend` can sit in the card header | `rows`, `columns`, `statusOf`, `statuses`, `selected?`, `onSelect?`, `caption`, `legend?`, `density?: "compact"`, `maxHeight?` |
| `ui/PhonePreview` | A phone frame from tokens, to preview what parents / students see | `title?`, `label`, `children`, `cropped?` (only the top of the phone), `feature?` (a note replaces the content while that app feature is switched off) |
| `ui/TemplatePicker` | Pick a template by its live thumbnail (radio group); used by ID cards and report cards | `options`, `value`, `onChange`, `renderThumb(id)`, `label`, `showLabels?` |

Pages live in `routes/exams/*` (Hub, Exams, Create / Set Up wizard, Question Papers board and review, Routine, Seating, Class Tests, Marks, Grading, Results, Report Cards; `ExamRedirect` sends short routes like `/exams/routine` and the old exam URLs to the current exam). The teacher portal keeps its backend exam screens.

### Fees & Finance module

```
src/types/finance.ts            every amount is integer paisa
src/lib/finance/                pure engines + tests: money (formatMoney, words), calendar, concessions, invoicing, lateFees,
                                allocation, aging, reconciliation, receiptNumber, approvals (maker–checker), statement
src/mocks/finance.ts            seed for November 2025 on the attendance roster ("today" is 26 Nov 2025)
src/services/financeStore.ts    the ONE store: frozen receipts / invoices / audit, derived balances, getFinanceFacts()
src/services/financeService.ts  the API the UI uses; the money rules are enforced here
src/services/feeStatusService   hasDues(studentId), from the store
src/hooks/finance/              queries and writes under ["finance"]; usePrintDocument
```

- **Money:** integers only; format with `formatMoney()`; parse typed text with `parseMoney()`.
- **Dues vs upcoming:** bills of a month that has not started can be paid early but are not outstanding.
- **Corrections** are voids, refunds or adjustments, never edits. Refunds, voids, large discounts and large expenses wait for a different role (dev panel › Finance role).
- **Printing:** use `usePrintDocument()` (the sheet is held by `PrintHost` in `FinancePage`), so a panel remounting at paper width can't drop it.
- **Components** (`components/finance/`): `FinancePage`, `FinanceBits` (`Money`, `RollingMoney`, `AutoChip`, `StudentCell`, `AmountRow`, `ReasonDialog`), `ApprovalList` / `ApprovalButtons`, `CashClosingPanel`, `ReceiptSheet`, `meta.ts` (statuses, `financePaths`).
- **Tokens:** `fin-paid | partial | due | overdue | void | pending` (+ `-soft`, also StatusChip tones) and `pay-cash | esewa | khalti | fonepay | connectips | bank | cheque`.

Shared pieces extended for finance (unchanged elsewhere): `MethodChip` (payment methods), `ReportBuilder` (`types`, `showSection`, `extra`, optional `onDescribe`), `CountUp` (`duration`), `TemplatePicker` (`optionLabel`), `layout/ModulePage` (frame behind `ExamPage` and `FinancePage`), `print.css` (hides dialogs and toasts too; A5 receipts).

### Communication module

```
src/types/communication.ts      audiences, channels, messages + delivery, notices, conversations, templates,
                                automations, calendar events, holidays, surveys
src/lib/communication/          pure engines + tests: audience (resolve + de-duplicate parents), channels (plan,
                                quiet hours, SMS fallback), sms (GSM-7 / Unicode segments), templates (variables),
                                delivery (simulated lifecycle, funnels), bestTime, holidays (working days, impact),
                                bs (BS day labels from a month-length lookup), ics, calendar, markup, time
src/mocks/communication.ts      content seed for Nov–Dec 2025 ("today" = 26 Nov 2025, the finance day)
src/services/commStore.ts       the ONE store (outbox, recipients, notices, conversations, templates, automations,
                                events, holidays, surveys) and the communication clock `commNow()`
src/services/messagingService   send / compose / schedule / cancel / retry / reports / credits / best time / hub
src/services/noticeService, calendarService, holidayService, inboxService, templateService, surveyService
src/services/automationService  `automationRules` (list, save, toggle, send test) over the same store
src/services/outbox.ts          how other stores send: toParents, toPeople, toRoles, toSections, logSent
src/hooks/communication/        useCommunication (everything under ["comm"]) and useInboxUnread (sidebar badge)
```

- **One source of truth.** Attendance (absences, follow-ups, rules, templates, holidays), Finance (reminders,
  receipts, due dates), Exams (`notify`), Timetable (publish, substitutions, event days), Teachers (check-in
  reminders) and the Dashboard (upcoming events, notice board) all read or write the communication store.
- **Delivery is simulated** with a full lifecycle per recipient; "current" state is read at `commNow()`, which runs
  in real time from 10:30 AM, so a send shows Sending → Sent and read counts grow.
- **Holidays** are seeded for 2025–26 and projected by whole years (`holidaysInRange`); calendar event days are
  projected by 52-week periods for modules on the live clock (`calendarEventDays`).
- **Other stores never call the store while it is being built:** `outbox.ts` defers writes one microtask, and
  helpers other modules import are function declarations (safe in import cycles).

Pages: `routes/communication/*` (Hub, Notices, Compose, Calendar, Event, Holidays, Inbox, Campaigns, Automations,
Surveys) in the `CommPage` frame ("⌂ Communication / …"). Widgets in `components/communication/*`
(`meta.ts`: channel / status / category / tag maps, `commPaths`, date helpers on the communication clock).

| Component | Use | Key props |
|---|---|---|
| `communication/CommBits` | `ChannelChip`, `ChannelIcons`, `MessageStatusChip` (Sending = moving bar + %), `DeliveryFunnel` (bars grow left to right), `AiSuggestionBox` (slides in; "Use this"), `KeyValue` | `channel`, `channels`, `status` + `progress`, `steps`, `open` / `text` / `onUse` |
| `communication/PhoneScreens` | `AppScreen`, `SmsScreen`, `EmailScreen` inside `PhonePreview` | `chip`, `title`, `body`, `attachment`, `action` |
| `communication/EmergencyAlertDialog` | Every channel incl. voice, bypasses quiet hours, typed "SEND" | `open`, `onOpenChange` |
| `communication/compose/AudienceField` | Chips + quick audiences + picker + live "Reaching N people" | `rules`, `onChange`, `reaching`, `duplicates` |
| `ui/RichTextEditor` / `RichText` | Textarea with a formatting toolbar (Ctrl+B / I, lists, link, emoji, attach); `RichText` renders the markup | `value`, `onChange`, `label`, `onAttach`, `footer` |
| `ui/AutoChip` | The green "⚙ Auto" chip (moved from finance; `FinanceBits` re-exports it) | `rule`, `label` ("Rule" / "Source"…) |

Shared pieces extended (unchanged elsewhere): `ConfirmDialog` (`confirmText` typed confirmation, `confirmDisabled`),
`MonthCalendar` (`selected`, `onSelect`, `mini`), `RingChart` (`size="xl"`), `StatusChip` (communication tones),
`Sidebar` (badges on sub-items, popping when they change), `lib/motion` (`growX`, `suggestionIn`),
`print.css` (A4 landscape `print-landscape` for the calendar month).

**Tokens:** `ch-app | sms | email | voice`, `msg-draft | queued | scheduled | sending | sent | delivered | read |
acted | failed`, `evt-academic | exams | sports | cultural | meeting | holiday`, `urgent`, `emergency` (+ `-soft`;
also StatusChip tones). All aliases of the semantic tokens. The font stack includes Devanagari faces
(Noto Sans Devanagari, Nirmala UI, Mangal) in every preset.

## Reports & Analytics module

```
src/types/reports.ts               report definitions, results, overview blocks, schedules, certificates
src/lib/reports/registry.ts        every library report as one config object (entries by area in catalogue/);
                                   run() reads the module stores, so a figure is calculated in one place
src/lib/reports/                   pure + tests: filters (schema ↔ URL), runner, aggregate, compare, periods,
                                   earlyWarning (THE at-risk rules), builder, askParser, certificates, exporting
src/services/reportService.ts      the API the screens use; reportOverview.ts builds the five Overview tabs
src/services/scheduleStore.ts      THE schedule store (Attendance and Finance report pages read and write it)
src/services/schoolProfileService  what goes on the letterhead (a wrapper over Settings › School Profile)
src/services/student/directory.ts  all 1,245 students with parents, birth date and admission date
src/hooks/reports/                 useReports (keys under ["reports"]) and useExportReport (print / Excel / CSV)
```

- **A new report:** add one `ReportDefinition` to `lib/reports/catalogue/*` and its id to `ORDER` in `registry.ts`. The library, Run Report, exports, schedules and permissions need nothing else.
- **Periods:** "Term 2 · 2025–26" is resolved against each module's own today (`lib/reports/periods.ts`), because the demo modules run on different days.

| Component | Use |
|---|---|
| `reports/Letterhead` | School logo, name, address and contact on every printed report, `PrintTable` and certificate |
| `reports/ReportDocument` | `ReportPageSheet` (an A4 page: preview = print), `ReportPrintSheet` |
| `reports/OverviewBlocks` | One card per overview block kind (trend, bars, attention, matrix, table, reports, people). `AttentionCard` is exported for other overviews (Parents) |
| `reports/ReportDialogs` | `ScheduleDialog`, `ShareDialog`, `SaveDialog` |
| `reports/ScheduledReportRow` | Narrow (module pages) or wide (`recipients`, `formats`, `status`, `onRetry`, `pausable`) |
| `reports/CertificateSheet` | A certificate with highlighted fields, stamp, QR and "Duplicate" mark |
| `ui/InfoPopover` | The ⓘ "How is this calculated?" |

Extended (unchanged where already used): `KpiCard` (`info`, `valueTo`), `BarChart` (`ghost` series, `valueLabels`, `badge`, `cellClassName`, `onSelect`), `ColumnChart` (`fillClassName`, `onSelect`), `AreaTrendChart` (`dashed` series), `StatusMatrix` (`labelOf`, `tooltipOf`, arrow keys), `Drawer` (`side="bottom"`), `lib/exportTable` (`intro`, `totals`). Area colours: `bg-area-{students|attendance|exams|fees|staff|official}-soft`.

## Users & Access module

```
src/lib/access/                  pure + tests: permission catalogue, roles, data scopes, can() / filterByScope(),
                                 security rules, page requirements, old-code mapping (see its README)
src/types/access.ts              accounts, sessions, sign-ins, alerts, provisioning, the shared AuditEntry
src/mocks/access.ts              2,748 accounts generated from the teacher, student and guardian records
src/services/accessSession.ts    who is using the app (+ roles, rules, demo clock 26 Nov 2025); services read it
src/services/accessStore.ts      the ONE accounts store and its automation; accessEvents.ts is how modules notify it
src/services/accessService.ts    the API the screens use
src/services/auditService.ts     the ONE audit log, append only (Finance writes through it too)
src/hooks/access/                queries and writes under ["access"]
```

**Protecting a screen.** A new admin page needs a row in `lib/access/routes.ts`: the sidebar and the route guard
read it. A new action takes `permission="fees.edit"` on `Button`, on a `BulkActionBar` action, a `Dropdown` /
`CardMenu` item or `ExportMenu`; otherwise wrap it in `<Can permission="…" level="school">`. Sensitive actions run
through `withTwoStep(permission, run)`. A mock service narrows its data with `sectionLimit(module)` /
`studentFilter(module)` and refuses writes with `assertCan()`. The server must enforce all of it again.

| Component | Use |
|---|---|
| `access/Can`, `access/RequirePermission` (`RouteGuard`, `RequireClass`, `NoAccess`) | Show by permission; guard pages |
| `access/useAccess` (`useCurrentUser`, `useCan`, `usePermissions`) | The same questions in code |
| `access/TwoStepHost` + `access/twoStep` | The 6-digit check before sensitive actions (once per session) |
| `access/ViewAsBanner` | "Viewing as … — Exit" |
| `access/PermissionMatrix` | Modules × actions grid (arrow keys, row "all", read-only, compare highlight) |
| `access/RoleList`, `access/ScopeEditor` | Role nav; which records and details a role sees |
| `audit/AuditLogTable` | The audit log as a table (`compact` in narrow cards) |

Extended (unchanged where already used): `DataTable` (`windowed`), `PersonHeroCard` (`layout="stacked"`),
`SettingsLayout` (`horizontal`), `MapColumnsCard` / `ReviewTable` (other fields), `FilterBar` (`allLabel`),
`InfoItem` (`wrap`), `InfoPopover` (rich content), chart series (`color`). Role colours:
`bg-role-{school-admin|principal|accountant|teacher|staff|student|parent}-soft` (also StatusChip tones).

## Sign-in and credentials

One sign-in for everyone: each account belongs to one school (or the platform), so the account decides the school
and the landing page. There is no school code or school picker. Demo data only; the server must do all of it again.

```
src/lib/auth/                    pure + tests: identifier detection, usernames, the global index, password rules
                                 and temporary passwords, lockout, one-time codes, sign-in steps, slips
src/services/authService.ts      sign-in steps, forgot / change password, issue / reset / rename / unlock / disable
src/services/auth/accountStore   password hashes (mock) and changed sign-in details, saved on the device
src/services/auth/directory      every account on the platform → the credential index
src/services/auth/credentials    what can be done to one school's sign-ins (audited, the person is told)
src/services/auth/issued         new passwords waiting to be shown once (memory only)
src/services/auth/devAccounts    the dev panel's quick sign-in list
src/routes/auth/                 /login and /forgot-password
```

**Making an account** goes through `accessStore.addAccount` (it names it, makes the temporary password and obeys
the school's rules). Then record it with `recordShownOnce` and show it with `offerCredentials` (any school screen:
`CredentialHost` opens the dialog) or render `CredentialPanel` yourself.

**Rules.** A password is shown once, on screen or on a printed slip; it is never stored readable and never sent by
SMS or email (`loginMessage` has only the username and address). Usernames are unique across the platform; an
email can sign in one account only; a phone used by several accounts can't sign anyone in.

**Reading another school** (`withTenant`, e.g. a username check) swaps global state for a moment: do it in a handler,
effect or service, never while rendering.

| Component | Use |
|---|---|
| `auth/AuthShell` (`StepHeading`, `AuthError`) | Brand panel + one card whose steps slide; product theme while signed out |
| `auth/CodeStep`, `auth/OtpInput` | Six-digit code: paste and autofill, resend timer |
| `auth/PasswordField`, `auth/PasswordRules`, `auth/NewPasswordForm` | Show / hide, strength and rule checklist, set a password |
| `auth/WelcomeStep` | "Welcome, name" with the school's logo, then the landing page |
| `auth/CredentialPanel` (`CredentialCard`, `CredentialSummary`) | The one-time view: copy, print, SMS / email; or summary with slips |
| `auth/CredentialDialog`, `auth/CredentialHost` | The same as a dialog (closes only on purpose) |
| `auth/CredentialPrint` (`SingleSlip`, `SlipSheet`) | A5 slip; A4 with 8 slips, each with the school's letterhead |
| `auth/UsernameCard`, `auth/UsernameDialog` | "Your username" with copy; change it with a live availability check |
| `users/LoginCredentialsCard` | User details › Login & credentials |
| `platform/AdminAccountsCard`, `platform/useCodeGate` | A school's administrators in the console; its 2-step dialog |

Hooks: `useSecondsUntil(epochMs)` (countdowns), `useProduct()` (platform name and logo).

## Settings module

```
src/types/settings.ts          shared types
src/lib/settings/schema.ts     the registry of every setting: label, help, default, zod check, levels, flags
src/lib/settings/              pure engine: resolve, diff, validate, search, sections, calendar (AD ↔ BS), contrast …
src/lib/format/                the only date, time, number and money formatters
src/services/settingsStore.ts  saved values (localStorage in mock mode), history, sync into formats and theme
src/hooks/settings/            useSetting, useSchoolSetting, useSettingSource, useSettingsDraft, useSettingsSection
src/routes/settings/           home, section shell, one file per section (registry.tsx maps ids to pages)
```

A value resolves as **person → role → school → default**. A person's value counts only when the setting
has a `personal` key and their role is allowed it (Settings › Role Preferences).

### Reading settings and formatting

```tsx
const logo = useSchoolSetting("school.logo");   // the school's value
const mode = useSetting("appearance.mode");     // resolved for the signed-in person
const school = useBranding();                   // name, logos, motto for headers and documents

const format = useFormat();                     // re-renders when regional settings change
format.date("2026-11-28"); format.money(48500000);   // money is in paisa
```

Outside React, import `formatDate`, `formatDateRange`, `formatTime`, `formatMoney`, `formatNumber` … from
`@/lib/format`. **Never** build a date, time or amount by hand (`toLocaleDateString`, `"Rs " + n`,
slicing an ISO string): it would ignore the school's calendar, digits, grouping and currency. This
includes exports, SMS text and print sheets. Printed Nepali digits are applied by `PrintSheet`.

### Adding a setting

1. Add one entry to `lib/settings/schema.ts` with a plain label and a one-line help. Flags: `levels`,
   `personal`, `sensitive` (2-step), `requiresConfirm` + `affects` (diff dialog), `keywords` (search),
   `hidden` (internal, no row).
2. Show it on its section with `SettingField`, or a `SettingRow` around a custom control.
3. Read it where it matters. Search, validation, confirm dialog, audit, Change History and revert follow
   from the registry.

### A section page and `SettingRow`

```tsx
const draft = useSettingsDraft("regional", ["regional.calendar", "regional.dateFormat"]);

<SettingsCard title="Calendar and time" icon={CalendarDays}>
  <SettingField draft={draft} field="regional.calendar" />          {/* control picked from the type */}
  <SettingRow settingKey="regional.dateFormat" edited={"regional.dateFormat" in draft.patch}>
    <PremiumSelect value={draft.values["regional.dateFormat"]}
      onChange={(next) => draft.set("regional.dateFormat", next)} options={options} />
  </SettingRow>
</SettingsCard>
<DraftBar draft={draft} permission="settings.regional.edit" />      {/* save, discard, confirm, 2-step */}
<LeaveGuard dirty={draft.dirty} />
```

`SettingRow` props: `settingKey` (label, help and the search deep link come from the registry), `label?`,
`help?`, `source?` + `roleId?` (shows a `SourceBadge`), `onReset?` + `resetLabel?`, `error?`, `warning?`,
`edited?`, `group?` (several controls: radios, checkboxes), `stacked?` (wide control under the text),
`aside?`. A single child control receives `id` and the `aria-*` links. A card that is not a row but should
be found by search takes `data-setting="<key>"` and the `setting-row` class.

Do not give rows their own stacking layer (`isolation`, `z-index`, `transform`): their dropdowns would
open behind the rows below.

### Components (`components/settings/module/`)

| Component | Purpose | Key props |
|---|---|---|
| `SettingRow`, `SettingsCard` | One setting; a card of rows | see above; card: `title`, `icon?`, `subtitle?`, `actions?` |
| `SettingField` (`fields.tsx`) | The right control for a registry entry | `draft`, `field`, `as?`, `options?`, `disabled?`, `stacked?`, `suffix?` |
| `DraftBar`, `LeaveGuard`, `ChangeSummary` | Save bar with diff confirm and 2-step; unsaved-changes guard; before → after list | `draft`, `permission?`, `confirmTitle?`, `saveLabel?`, `alwaysConfirm?` |
| `SourceBadge` | "School default" / "Role default" / "Your choice" | `source`, `roleId?` |
| `SettingsSearch` | Finds settings and sections and deep-links with a highlight | `placeholder?` |
| `ColorPicker` | Swatches + hex, with a contrast check | `value`, `onChange`, `swatches`, `label`, `checkContrast?` |
| `ImageField` | Logo, signature or stamp upload with preview | `value`, `onChange`, `alt`, `maxSize?`, `dark?` |
| `FormatPreviewStrip` | Today, time, amount and count in a draft format | `config` |
| `ThemePreview`, `BrandingPreview` | A draft theme or branding before it is applied | `theme`, `schoolName` |
| `ChecklistProgress` | Setup and new-year checklists | `title`, `steps`, `subtitle?`, `action?` |
| `SecretField` | A masked key; reveal and replace need 2-step | `label`, `isSet`, `masked`, `value`, `onChange`, `onReveal`, `permission` |
| `ConnectionStatus` | State of an integration and when it was last used or tested | `status`, `message?`, `lastUsedAt?`, `lastTestedAt?`, `testing?` |

Also: `RolloverWizard`, `TermTable`, `SystemAlertList`, `SectionHeading`; `SettingsEffects` is mounted once
in `main.tsx` (title, favicon, query refresh, schedulers).

### Used across the app

| Piece | Use |
|---|---|
| `FeatureGate` (`flag`), `useFeature(flag)` | Hide a student / parent app feature the school switched off |
| `useMaintenance()`, `MaintenanceScreen`, `MaintenanceBanner` | Maintenance mode (already wired in `PortalLayout`) |
| `HomeRedirect` | Sends each role to its chosen home page |
| `dashboard/WidgetGrid` | Shows and orders dashboard widgets from Role Preferences |
| `reports/Letterhead`, `LetterheadFooter`, `exams/SchoolEmblem` | School identity on printed documents |

Secrets belong on the backend only; see "Secrets and integrations" in the root README.

## Academics module

The master data for classes, sections, subjects, curriculum, optional subjects, syllabus and houses. Other modules
read it; none keeps its own class or subject list.

```
src/lib/academics/                 pure + tested: validation, section balancing, houses, syllabus pace, impact
src/types/academics.ts             the records
src/services/academicsStore.ts     one tenant- and year-scoped store; writes call touchAcademics()
src/services/academicsFacts.ts     joined reads (sections with people, houses, a student's optional subjects)
src/services/academicsService.ts   classes, sections, subjects, curriculum, choices (permission-checked, audited)
src/services/academicsLearningService.ts   syllabus and houses
src/hooks/academics*               queries and mutations for all of the above
src/routes/academics/              All Classes, Class, Section, Subjects & Curriculum, Syllabus, Houses
```

Reading from another module: `activeClasses()`, `activeSections()`, `classOptions()` (daily-operation classes as
`{ value, label }`), `curriculumOf(classId)`, `choiceOf(studentId, group)`, `optionalSubjectsOf()`, `houseOf()`.
A store that caches Academics data rebuilds when `academicsVersion()` changes.

| Component | Use |
|---|---|
| `academics/ClassCard` | A class with its section chips, class teachers and actions |
| `academics/shared` | `SectionChip`, `CapacityBar`, `SubjectDot`, `TeacherName`, `YearSelect`, `ReadOnlyNotice`, `ActionDialog` + `PreviewList` (preview, then confirm), `CellPick` |
| `academics/SortableList` | dnd-kit reorder with a keyboard sensor |
| `academics/CurriculumGrid` | Periods and marks per subject, edited in place |
| `academics/ChoiceBoard` | Optional-subject columns; drag, or use each row's menu |
| `academics/syllabus/SyllabusWorkspace` | Syllabus plan: class rail, subject tabs, chapters by unit (drag reorder, rename unit, edit in `ChapterDrawer`), section progress |
| `academics/syllabus/SchoolProgress` | Sections × subjects progress table with level / behind filters |
| `academics/SyllabusProgressBar` | Covered against expected, with a worded status |
| `academics/HouseCards` | `HouseCard`, `HouseLeaderboard` (re-sorts with a layout animation) |
| `timetable/RegenerateNotice` | Sections whose published week no longer matches the curriculum |

Extended (unchanged where already used): `HeatmapGrid` (`onCellClick`, `HeatCell.text`), `StatusMatrix` (`emptyOf`).
Subject colours are the subject tokens; house colours map to existing palette tokens.

## Utility layer: notifications, logs, system pages, search, help

```
src/lib/notifications/   pure engine: rules (every kind), deliver, escalation, resolve, retention, view
src/lib/audit/           pure: hashChain, redact, describe, scope, retention, kinds, changes
src/lib/search/          pure: rank, permissions, intents
src/services/notify.ts   how module stores raise and close notifications (tiny, safe to import anywhere)
src/services/            notificationService, auditService, auditLogService, accessRequestService, searchService,
                         connectivity, offlineQueue, sessionExpiry, errorLog, recentRoutes, helpBus
```

These work on demo data (`VITE_USE_MOCKS`). With a real server the old notification page and bell count stay.

### Raising a notification from a module

```ts
emitNotification("leave-approved", { id: leave.id, to: { teacherIds: [leave.teacherId] }, data: { dates, by } });
resolveNotification({ module: "teachers", recordId: leave.id, types: ["teacher-leave-requested"], outcome: "Approved" });
```

Add a kind in `lib/notifications/rules.ts` (recipients, words, route, actions, grouping, digest, escalation).
A button that decides something also needs a runner in `services/notificationActions.ts`; it calls the
module's own service, and **the module** resolves the notification, so deciding anywhere closes it.
Never send the same thing twice: parents who get an SMS from Communication are not recipients.

### Writing to the audit log

`auditService.record({ module, action, item, record, changes, reason, targets })`. Use `record` and
`changes` so the log, the drawer and `RecordHistory` can show before → after. For sensitive data:
`useSensitiveView({ key, module, what })` on screens and `auditService.logExport({ module, what, rows })` on
files and printouts. Entries are sealed into a hash chain; never mutate them.

### Components

| Component | Purpose | Key props |
|---|---|---|
| `notifications/NotificationBell` | Topbar badge + latest 8; full-screen sheet on phones | none (mounted by `PortalLayout`) |
| `notifications/NotificationList` | Rows under day headings | `items`, `now`, `compact?`, `earlier?`, `selected?`, `onSelectedChange?`, `onNavigate?` |
| `notifications/NotificationItem` | One notification with inline actions, expand and ⋮ | `notification`, `now`, `state?`, `onAction`, `onOpen`, `onMenu?`, `compact?` |
| `audit/RecordHistory` | One record's audit timeline; renders nothing without access | `module`, `ids`, `bare?` |
| `audit/DiffView` | Before → after per field | `changes` (`changesOf(entry)`) |
| `audit/IntegrityBadge` | Result of the last integrity check | none |
| `system/SystemPage` | The one layout for "something else happened" pages | `icon`, `badge?`, `title`, `description`, `actions?`, `reference?`, `standalone?`, `alert?`, children |
| `system/ForbiddenView` | 403 with "Request access" and request status (`NoAccess` renders it) | `need?`, `what?`, `route?` |
| `system/RequestAccessDialog` | Reason and duration | `permission`, `what`, `route`, `open`, `onOpenChange` |
| `system/ServerErrorView` | 500 with a reference code (`ErrorBoundary` renders it) | `code`, `page`, `onRetry`, `standalone?`, `stale?` |
| `system/OfflineBanner` | Offline strip, queued changes, conflicts | none |
| `search/CommandPalette` | Ctrl/⌘ K search and commands | `open`, `onOpenChange`, `initialQuery?` |
| `help/HelpPanel` | How-tos for the page, shortcuts, what's new, support | `open`, `pathname`, `support`, `hasNews` |
| `access/AccessRequestsCard` | A person's requests, with Approve / Deny | `userId` |

Backward-compatible additions: `DataTable` `empty.action`, `ErrorState` says "You're offline" without a
connection, every chart shows `ChartEmpty` with no data, `SearchBar` / `Topbar` `onOpenSearch`, `onOpenHelp`,
`helpBadge`, `notifications`; `SectionHeading` links to Change History.

### Hooks

`useNotificationList(filter)`, `useUnreadNotifications()`, `useAuditPage`, `useRecordHistory`,
`useMayReadHistory(module)`, `useSensitiveView`, `useOnline()`, and
`useDraftSnapshot(key, dirtyValues, restore, ready)`: call it in any form with an `UnsavedChangesBar` so
unsaved work survives being signed out (settings drafts already do).

### Offline writes

`hooks/offlineWrites.ts` queues attendance, marks and notice drafts. To add one: queue it with
`offlineQueue.add`, and teach `services/offlineQueue.ts` how to check for a conflict and apply it.

### Search and help content

Add searchable records in `services/searchService.ts` (give each a `permission` and, for scoped records, a
`resource`), commands in `lib/search/intents.ts`, help articles in `config/help.ts`, release notes in
`config/releases.ts`, and page names in `config/pageNames.ts`.

**Overlays:** don't give a dialog or panel an exit animation if its content holds a sliding indicator
(`layoutId`) or `layout` animations: the exit may never finish and leave an invisible layer over the app.

## Help & support

One request model for every role (`types/support.ts`, words and tones in `lib/support/meta.ts`):

- **Service** `services/supportService.ts`: a per-school store seeded from that school's own students, parents, teachers and admins, plus visitor admission inquiries.
  - `supportService` is the school side: the desk list and stats, `create` (portal, or logged by the office for a phone call, walk-in or website inquiry), `reply` (including staff-only notes), `setStatus`, `assign`, `setPriority`, `escalate`, and `askPlatform` for a school admin writing to the platform.
  - It also serves the requester: `mine`, `getMine` (internal notes removed), `rate` and `reopen`.
  - `platformSupportService` works across every school. Its actions are written to the platform log and to the school's audit log.
- **Hooks** `hooks/support/useSupport.ts`, rooted at `["support"]` for the school and `["platform","support"]` for the platform.
- **Components** `components/support/`:
  - `parts.tsx` holds `TicketRow`, `Thread` (keeps the newest message in view inside its own scroll area), `Composer` (Reply / Staff note, quick replies, Ctrl + Enter), `RequesterCard`, `Facts`, `Stars` and `NewRequestDialog` (categories by role, a child picker for parents, a desk mode for visitors and calls, and a platform mode).
  - `TicketWorkspace` is the request page shared by the school desk and platform support.
  - `HelpCenter role="student|teacher|parent"` is the requester's page.
- **Pages:**
  - `/help` (`routes/help/HelpPage.tsx`) shows the Help Desk to the school admin and principal, and the Help Center for everyone else.
  - `/help/tickets/:id` is the desk's request page; requesters are sent to `/help?request=…`.
  - The `/student|teacher|parent/help` portal pages use `HelpCenter` while demo data is on.
  - `/platform/support` and `/platform/support/:schoolId/:id` are platform support.
- **Overdue** means the first reply is late; `PRIORITY[p].hours` sets the reply time.

## Plans & Billing (platform console)

What SchoolOS sells to schools and what each school is on. Frontend only; progress in `docs/BILLING_PROGRESS.md`.

```
src/types/billing.ts                 Plan, AddOn, Subscription, UsageSnapshot, BillingCustomer, Invoice, CreditNote, Payment, Refund,
                                     UpgradeRequest (+ Coupon… for Part 3). Paisa.
src/lib/billing/                     pure engine + tests: pricing (quote, VAT, monthly = yearly × 1.15 ÷ 12, price locks),
                                     proration (credit unused days, charge the rest), lifecycle (trial → active → past-due → grace → suspended),
                                     usage (80% near, over, suggestions), metrics (ARR/MRR, churn, collection, outstanding), sync, dates,
                                     invoicing (totals: discount → taxable → VAT 13%; renewal / proration / add-on lines; status by date),
                                     allocation (oldest first, partial, overpayment → credit), numbering (SOS-{FY}-{00001}, gap-free per FY from Shrawan 1)
src/mocks/billing.ts                 4 plans, 6 add-ons, 23 subscriptions (4 demo tenants + 19 billing-only schools), billing settings
src/mocks/billingLedger.ts           ~60 invoices over FY 2081/82 and 2082/83, ~55 payments, 1 credit note, 1 refund (built from the subscriptions)
src/services/payments/               PaymentGateway interface; mock eSewa / Khalti / Fonepay (QR) / ConnectIPS, card placeholder;
                                     dev outcome (dev panel › Payments: success / failure / pending). See docs/PAYMENTS.md
src/services/platform/billingStore   the store (`sms:platform:billing`); mirrors plans into the platform store's tenancy plans
src/services/platform/billingService the API the screens use; permission checks, audit, sync to the school
src/services/platform/billingLedger  invoices, payments, statement, automation (renewals, overdue, proration), the school's own billing
                                     (`ledgerService`); lifecycle after payment; school + platform notifications
src/hooks/useBilling.ts              queries and writes under ["platform","billing"]
src/hooks/useBillingLedger.ts        invoices, payments, statement, school billing; useLedgerActions, useSchoolBillingActions
src/hooks/useInvoicePrint.tsx        printInvoice(id) + the A4 sheet (Download PDF = the print dialog)
src/components/platform/billing/     BillingPage (header + sub-nav), PlanCard, ChangePlanDrawer, AddOnsDrawer, BillingBits (+ invoice/payment
                                     status, type and method chips), meta, ledgerMeta, InvoiceDocument (A4 TAX INVOICE + print sheet),
                                     InvoiceDialogs (send, void + 2-step, credit note), NewInvoiceDrawer, RecordPaymentDrawer,
                                     PaymentPanels (VerifyQueue split view, RefundDialog + 2-step, ReallocateDialog), SubscriptionLedgerCard
src/routes/platform/billing/         Overview, Plans, PlanEditor, Subscriptions, SubscriptionDetail, Invoices, InvoiceDetail, Payments, BillingSoon
src/routes/settings/sections/BillingSection   school side: plan, usage rings, invoices, compare/upgrade, buy SMS / students
src/components/settings/billing/PayDrawer     choose invoices → method → gateway (redirect / QR countdown / bank slip) → result
```

- **Billing is the source of truth for plans.** The tenancy `Plan` (module gates, limit warnings, create school) is `toTenancyPlan(plan)`, refreshed on every billing write.
- **Sync to the school:** changing a subscription's plan or add-ons rewrites the school's `planId`, `enabledModules`, `excludedFeatures` and `limits` (`schoolPlanFields`); suspension or cancellation suspends the school; reactivation restores it. Editing a plan's modules or limits applies to every school on it. Schools page edits flow back (`followSchoolPlan`, `followSchoolStatus`); a new school gets a trial subscription (`startTrial`).
- **Price changes** apply at each subscriber's next renewal: the old pricing is kept as `priceLock` until their current period ends (`pricedPlan`).
- **Confirmation:** plan change (drawer → confirm), plan modules/limits change and add-on price change (confirm); suspend, negotiated price and plan price change also ask for the 2-step code (`useCodeGate`). Every write goes to the platform audit log.
- **Permissions:** `platform.billing.view` (Support: view only), `platform.plans.manage`, `platform.subscriptions.manage`, `platform.invoices.manage`, `platform.payments.manage` and `platform.billing.settings` (both sensitive). The Billing role has all but settings. School side: `settings.billing.manage` (School Admin).
- **Invoices are immutable once issued.** Only drafts change or get deleted (no number yet). Corrections are a credit note (numbered CN-{FY}-{00001}) or void (reason + 2-step; refused once money was received). Refunds ask for the 2-step code too.
- **Automation is lazy:** `ensureBillingAutomation()` runs once per demo day on reads (renewals `renewalLeadDays` before the period or trial ends, overdue marks). `changePlan` raises the proration invoice; a negative difference becomes the school's credit.
- **After a payment:** allocate (chosen invoices, then oldest) → invoice paid → subscription active for the invoice's period (trial / past-due / grace / suspended → active) → receipt to the School Admins → platform notification. The same idempotency key never records twice.
- **School banner:** `TrialNotice` shows School Admins the billing notice instead (trial ≤ 7 days, overdue invoice, grace) with "Pay now" → `/settings/billing?pay=…`.

## Platform Settings (platform console)

Settings for every school and every user, at `/platform/settings`. Built on the school Settings components. Progress and decisions: `docs/PLATFORM_SETTINGS_PROGRESS.md`.

```
src/lib/settings/platform/           pure engine + tests: schema (registry, scopes, appliesTo, formatPlatformValue),
                                     enforce (min / max / on / lock; enforceSecurityRules), impact (which schools change),
                                     changes (drafts, makeChange, valuesAt, activateDue, rollback), sections (nav, search)
src/services/platform/platformSettingsStore    the store (`sms:platform:platform-settings`): values, drafts, changes, domains,
                                     translations; platformNow() (+ dev day offset); keeps platformStore fields in step
src/services/platform/platformSettingsService  the API: setDraft, applyDrafts, runScheduled, rollbackChange, impactFor,
                                     domains, translations, team (invite, roles, last Super Admin guard)
src/services/platform/enforcedRules  bridge: enforced values for the access session, without importing the store
src/components/platform/settings/    PlatformSettingsShell, PlatformField, ReviewChanges, BrandPreviews,
                                     PlatformSectionHeading, usePlatformSettings, reviewContext, meta
src/routes/platform/settings/        home, section page, sections/ (General, Domains, Defaults, Languages,
                                     Security, SignIn, Team, Email, Sms, Push, Ai, Flags, Limits, Data,
                                     Maintenance, Integrations, Legal, History, Danger)
src/lib/settings/platform/ops.ts     pure Part B rules + tests: aiAvailability, flags (rolloutBucket, flagMatches,
                                     flagAllows, flagReach), maintenanceState, upload limits, announcements, legal
src/lib/settings/platform/help.ts    "How it works" steps for each section (PlatformSectionHeading)
src/services/platform/platformOpsStore    list data (`sms:platform:platform-ops`): templates, sender IDs, outbox,
                                     flags, beta, backups, privacy, announcements, releases, API keys, webhooks,
                                     legal versions + acceptances, paused, signOutBefore
src/services/platform/platformOpsService  audited actions on those lists (no drafts: they apply at once)
src/components/platform/settings/opsHooks.ts   useOps, usePlanChoices, useSchoolChoices, act(run, success)
src/components/platform/settings/ChannelBits   TestSendCard, OutboxCard, TemplatesCard (EN/NE editor, SMS counter)
src/components/platform/PlatformNotices        inside schools: paused banner, announcements, planned maintenance,
                                     policy acceptance prompt (School Admins)
src/lib/i18n/                        UI_STRINGS + t(); useT() hook. Translation edits apply at once.
src/hooks/useProduct.ts, useBrowserTab.ts      product name, logo, colours, contacts and favicon for every screen
```

- **`<PlatformField field>`** is the one row for a platform setting: picks the control from the registry type, shows the "Applies to" badge (`AppliesToBadge`), the impact note under a change (`ImpactNote`), "Also change existing schools" for defaults, and "Undo this change". Props: `options`, `as` (`segmented` | `select` | `chips` | `textarea`), `label`, `help`, `stacked`, `suffix`, `placeholder`, `mono`, `locked` (list values that can't be removed), `gate` (secrets), `children` (extra content under the control).
- **Edits are drafts.** Nothing applies until Review Changes → Apply now / Schedule. `ReviewButton` shows "Review Changes (n)", or "Scheduled (n)" when only scheduled changes wait.
- **Enforced school rules:** `getSession().rules` is the school's rules with the platform's applied; `ownRules` is what the school chose; `ruleLocks[path]` holds the note ("Set by platform (min 10)"). Show it with `<EnforcedBadge note>` (from `SourceBadge`).
- **Reading other schools' values** (impact) switches tenant, so never do it while rendering: use `useAfterRender(compute, key)`.
- **Changes to shared components:** `SettingsSearchBox` (search box on its own, from `SettingsSearch`); `SettingsNav` gains `title`, `subtitle`, `searchBox`; `SettingRow` gains `enforced`; `SourceBadge` gains `enforced` and exports `EnforcedBadge`; `SecretField` gains `gate` (2-step before reveal/replace) and `permission` is optional; `resolveSetting` applies an `enforced` layer (source `"enforced"`).
- **Permissions:** `platform.settings.view` (Super Admin, Developer, Support: view only), `platform.settings.edit` (Super Admin), `platform.settings.integrations` (Developer: Integrations & API and Feature Flags). Sensitive keys ask for the 2-step code when applied or rolled back.
- **School code reads the platform through small services**, never the platform stores' React hooks: `platformSetting(key, fallback)` (enforcedRules bridge), `isAIEnabled(feature)` / `assertAI` (`services/aiAvailability`, used by `aiService`), `platformFlagAllows(key)` (`services/platformFlags`), `useFeature(flag)` (platform flags first, then role preferences), `useUploadLimits()` (FileDropzone), `useMaintenance()` (platform window first, then the school's own switch).
- **✨ UI hides itself when AI is off:** `AIInsightCard` (`feature`, default `insights`) shows `<AiUnavailable>` when the global switch is off and nothing when only the feature is off; `AISuggestionRow` and `SmartFilter` take `feature` and hide; the assistant needs `assistant`.
- **Two kinds of Part B data.** Settings with values (`ai.enabled`, `sms.costPerSms`, `limits.*`, `maintenance.window`…) are registry keys: drafts → Review Changes → apply, schedule, roll back. Lists (flags, templates, keys, webhooks, announcements, legal versions) live in the ops store and apply straight away, each action audited.
- **Danger Zone** actions ask for the 2-step code (`useCodeGate`) and then a typed word (`ConfirmDialog confirmText`).

## Student app (`/student`)

The app a student signs in to. Mobile first; desktop gets the portal sidebar. Progress and decisions:
`docs/STUDENT_PROGRESS.md`.

```
src/components/layout/AppShell       railFrom ("md" | "lg", default "md"), bottomBar (a fixed bar below the content)
src/components/layout/PortalLayout   mobile { topbar, tabBar } (used below lg), accountLinks, messagesPath (null hides)
src/components/StudentLayout         the /student frame: blocked page (too young), junior / full nav, offline banner
src/components/student/StudentNav    StudentTabBar (5 tabs, animated pill, filled icon, safe area), StudentTopBar
src/components/student/StudentBits   HouseDot, OfflineChip ("Saved for offline"), StudentPageTitle, PullToRefresh
src/components/student/TodayWidgets  Greeting, NowNextCard, TodayStrip, AttendanceTodayCard, ComingUpCard,
                                     NoticesCard (bottom Drawer), StreakCard
src/components/student/PeriodList    PeriodRow (Live chip, red Now line, Changed chip), ExamDayCard, PeriodList, PeriodSheet
src/components/students/idCardPerson idCardPerson, idCardQr, idCardValidTill: one QR payload for the printed and digital card
src/routes/student-app/              StudentHomePage, StudentTimetablePage (Today | Week), StudentProfilePage,
                                     StudentMorePages (More, Notifications, Settings, Fallback 403/404),
                                     StudentHomeworkPage (List | Calendar), StudentHomeworkDetailPage (submit / checked),
                                     StudentHomeworkSubmitPage (phone camera flow), StudentResultsPage (?session=),
                                     StudentResultDetailPage (/:examId), StudentSubjectResultPage (/:examId/:subjectId),
                                     StudentReportCardPage (/:examId/report-card), StudentExamsPage, StudentAttendancePage,
                                     StudentNoticesPage (Notices | Calendar | Events), StudentSearchPage
src/components/student/HomeworkSubmit FileComposer, HomeworkComposer (photo / file / text / none, autosaved text),
                                     SubmitSuccess
src/components/student/homework/     PhotoPages: PageStrip (pages in order: drag, or ←/→ on a handle; preview, remove,
                                     aria-live; readOnly list), PhotoPicker (Take photo / Upload → ImageEditor → compressed
                                     page). CameraCapture (getUserMedia back camera, frame + hint chip, file fallback when
                                     denied). HomeworkListParts: HomeworkStatCards, HomeworkRow, HomeworkGroups, ThisWeekCard,
                                     BySubjectCard, OnTimeStreakCard, QuickSubmitSheet. HomeworkDetailParts:
                                     HomeworkMetaChips, AttachmentRow, InstructionsCard, SubmissionRules,
                                     CheckedSubmissionCard, MarksCard, FeedbackCard, PracticeNextCard, SubjectMarksCard
src/hooks/student/useHomeworkComposer  composer state shared by the detail page and the phone submit flow: draft or
                                     last submission, autosave, offline queue, send
src/components/student/results/      ResultsOverviewParts: LatestResultHero (GPA count-up, grade, change, DotTrend panel;
                                     junior: big grade), ExamsThisYearCard (+ class tests), SubjectStrengthsCard,
                                     ComparedCard, RemarkCard, NextGoalCard, SubjectDot. ResultDetailParts: ResultsTrail,
                                     ExamSummaryStrip (Re-exam chip, never "Fail"), SubjectMarksTable (row = link; phone
                                     cards; needs-practice tint), GradeMixCard, HighlightsCard, CompareChartCard,
                                     ResultDetailSkeleton, ResultNotAvailable. ResultSubjectParts: MarksOverTimeCard (dashed
                                     class average), ChapterPerformanceCard, SubjectTestsCard, SubjectHomeworkCard,
                                     PracticePlanCard (checklist → Add to My Tasks)
src/components/student/home/         Home cards. HomeHero: HomeHeader (greeting, weekday + date, class chip, house,
                                     holiday notice strip), NowCard (Now / Next in one highlighted card: lesson / break /
                                     before / after / holiday / exam day, with a light side panel for the next period),
                                     TodayClassPills, HolidayPlanCard. HomeLists: MyTasksCard (Today / Upcoming / Overdue,
                                     summary foot), UpcomingCard (7-day strip). HomeStats: ProgressCard (3 stats + DotTrend),
                                     ExamCountdownCard, TeacherNoteCard, HouseCard, StreaksCard, HomeSkeleton
src/components/student/LegacyStudentRedirect  old /s/* links → /student/* (query and hash kept)
src/components/exams/AdmitCardSheet  the printed admit card (shared with Exams → Seating), optional QR
src/components/students/profile/HomeworkSummaryCard  admin profile, read-only; hidden when nothing is assigned
src/config/studentApp                STUDENT_TABS, STUDENT_TILES (built flag), visibleTabs, visibleTiles
src/hooks/student/useStudentApp      useStudentContext (status, junior / full, blocked, features, fromCache) and data hooks
                                     (useStudentMe, useStudentDay, useStudentWeek, useClassWeek, useOwnAttendance, …)
src/services/student/studentApp      own-record reads: me, day, week, notices, comingUp, attendance, idCard, classWeek,
                                     currentChapter, requestCorrection
src/services/student/demoStudents    demo cases (Class 8 full, 5 junior, 3 blocked, 11 Science) for dev quick sign-in
src/lib/student/                     nowNext (pure, tested), offlineCache (localStorage per school + student), idCardPng,
                                     uploads (compressPhoto, openFile), homeworkDraft (offline drafts), homework (Homework selectors:
                                     getHomeworkStats, getHomeworkList, getWeekDots, getPendingBySubject, getOnTimeStreak,
                                     getSubjectHomeworkMarks, markLabel, getPracticeNext), subjectIcon,
                                     home (Home selectors: getNowNext, getMyTasks, getTodayAtAGlance, glanceSentence,
                                     getUpcoming, getMyProgress, getExamCountdown, getHouseAndStreaks, attendanceToday),
                                     paths (studentPathFrom), results (Results selectors: getResultsOverview,
                                     getSubjectStrengths, getSubjectChanges, getExamResult, getSubjectResult,
                                     getChapterPerformance, getReportCards, getNextGoal, resultsVisibility, examTitle,
                                     gradeColor, scoreFill)
src/hooks/student/                   useStudentHomework (list, detail, submit with offline queue, unsubmit),
                                     useStudentExams (results, report card, exams, useShowScores, useResultsFacts,
                                     useResultsVisibility), useStudentHome adds useSelfTasks (practice tasks on the device),
                                     useStudentAttendance (useOwnMonth, useRequestLeave); useStudentApp adds notice read /
                                     acknowledge, useAgenda, useStudentEvent, useRsvp
src/services/homeworkService         per-school homework store: listMine, getMine, summary, submit (idempotent, late
                                     rules), unsubmit, getStudentStats; teacher stubs create, markChecked
src/services/student/                studentExams, studentReminders (sent once on app open), studentSearch (own scope),
                                     audience (studentsReached), studentHome (one call for the Home), studentDates
                                     (student today; Communication demo dates moved next to it)
```

- Services added for the app: `timetableService.sectionDay` / `getSectionDay` (one section's day, with
  substitutions, exam day and holiday), `attendanceService.getOwnAttendance` (own-record scope),
  `examService.upcoming()` items carry `classId` / `examId` / `sectionId`.
- Settings: `roles.studentLoginFrom`, `roles.studentJuniorFrom`, `roles.studentJuniorTo` (Role Preferences →
  Student), features `student.*` read with `useFeature`.
- Notification kinds for students: homework assigned / checked, timetable change, notice, event / exam reminder,
  marked absent; `student-profile-correction` goes to the office.
- Labels use `t("student.*")` (EN / NE); dates use `useFormat()`.
- Home upgrade: `useStudentHome(date)` (one cached query), `useDoneTasks` / `useCompleteTask`; `PortalLayout
  searchPlaceholder`; `StudentTabBar badges`; exam facts `upcoming()` items carry `topic`;
  `homeworkService` exports `subjectInfo`.
- Part 2 additions: `attendanceService.getOwnMonth` / `requestOwnLeave`, `examService.getStudentExamFacts`
  (own scope, published only), `offlineQueue` payload `{ kind: "homework" }`, `PortalLayout searchPath`,
  `StreakCard homeworkStreak` (optional). Settings `roles.studentJuniorScores`, `roles.studentAdmitHoldDues`.
  Notification kinds `homework-returned`, `admit-card-ready`, `student-marked-absent`, `student-leave-requested`;
  publishing a notice notifies the students it reaches.
- Results rebuild: `getStudentExamFacts` adds today, upcomingTests, terminalExams, sessions, sectionStats
  (aggregates, published only), teachers, fullMarks, classTeacher, chapters; `ClassTest.scores`;
  `studentExamService.facts()`. Settings `roles.studentScoresFrom`, `roles.studentShowRank`,
  `roles.studentShowClassAverage`. Notification kind `report-card-available` (sent with "Send report cards").
  `getMyTasks(…, self)` takes practice self-tasks. `ReportCard` titles the year with the accurate `bsYearOf`.

## Recipe: a new card

1. Add the entity type to `types/`, mock builder to `mocks/`, and a `getX()` to `services/` using `fromSource`.
2. Add `useX()` to `hooks/` with a key under `dashboardKeys`.
3. Build the card: `Card` (title, icon, actions) → `AsyncContent` (skeleton + empty) → primitives from this file.
4. Put it in a grid wrapped in `Stagger`/`StaggerItem`. Proportions for multi-card rows are named in
   `tailwind.config.js` (`grid-cols-dash-*`).
