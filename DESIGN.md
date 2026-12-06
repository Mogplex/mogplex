---
name: Mogplex App
description: Design guidance for Mogplex's repository workspaces and authenticated product surfaces.
colors:
  primary-light: "#121826"
  primary-dark: "#e5e5e6"
  ground-light: "#ffffff"
  panel-light: "#f9fafb"
  raised-light: "#f3f4f6"
  ground-dark: "#08090a"
  panel-dark: "#0f1011"
  raised-dark: "#161718"
  text-1-light: "#121826"
  text-2-light: "#363d4e"
  text-3-light: "#646e87"
  text-4-light: "#939db8"
  text-1-dark: "#f7f8f8"
  text-2-dark: "#d0d6e0"
  text-3-dark: "#8a8f98"
  text-4-dark: "#62666d"
  line-light: "rgb(18 24 38 / 9%)"
  line-dark: "rgb(255 255 255 / 8%)"
  success: "#16a34a"
  warning: "#ca8a04"
  destructive: "#dc2626"
  info: "#2563eb"
typography:
  body:
    fontFamily: "Inter, system-ui, sans-serif"
    fontSize: "13px"
    lineHeight: 1.5
  title:
    fontFamily: "Inter, system-ui, sans-serif"
    fontSize: "15px"
    lineHeight: 1.6
  label:
    fontFamily: "Inter, system-ui, sans-serif"
    fontSize: "12px"
    lineHeight: 1.4
  mono:
    fontFamily: "Geist Mono, SF Mono, monospace"
rounded:
  sm: "4px"
  md: "6px"
  lg: "8px"
  xl: "12px"
  card: "10px"
  pill: "9999px"
spacing:
  1: "4px"
  2: "8px"
  3: "12px"
  4: "16px"
  6: "24px"
  8: "32px"
components:
  button-primary:
    backgroundColor: "{colors.text-1-light}"
    textColor: "{colors.ground-light}"
    typography: "{typography.body}"
    rounded: "{rounded.pill}"
    height: "32px"
  input:
    rounded: "{rounded.lg}"
    height: "32px"
  card:
    rounded: "{rounded.card}"
  app-navigation-link:
    rounded: "{rounded.lg}"
    height: "28px"
---

# Design System: Mogplex App

## Overview

This guide covers the authenticated app: repository workspaces, Control,
agents, flows, models, settings, and operational views. Read [PRODUCT.md](./PRODUCT.md)
for users, purpose, and accessibility principles. The interface should be
precise, calm, and capable, with the selected repository, runtime, task, and
action consequences visible where they matter.

**Scope matters.** This is product UI guidance, not a universal marketing style.
Landing pages and public marketing surfaces have their own scoped styles in
[components/marketing](./components/marketing), including `landing-v2.css` and
`subpage.css`. They follow the landing design board, not this document: the
same neutral palette (three surfaces, four text steps, one line and one wash
alpha), Inter at weight 500 for headings, Geist Mono for mono, and the
inverted pill for primary actions. Marketing has no accent colour either. The auth and
notice routes are the exception: they sit on the app palette through the
[auth shell](./components/auth/auth-shell.tsx) described below.

The code is the source of truth. Values above describe the shared app defaults,
not every contextual override. Use the semantic tokens in
[app/globals.css](./app/globals.css), the fonts in [app/layout.tsx](./app/layout.tsx),
and the existing [UI primitives](./components/ui). Update this guide in the same
change when those defaults change. Do not copy its literal colors into components.

Dense layouts are appropriate when they preserve readable context and actions.
At narrow widths, rearrange or collapse panels deliberately instead of shrinking
text and controls. Keep motion tied to state feedback and respect reduced motion.
Page and dashboard scrolling suppress vertical overscroll on devices whose
primary pointer is fine, including touchscreen laptops. Coarse-pointer devices
keep native overscroll; horizontal navigation gestures remain available. The
root background matches the page theme behind native touch overscroll. Nested
run details and agent reports contain vertical scrolling so reaching their ends
does not move the surrounding page.
The former generated `DESIGN.json` remains a historical archive, not an active
token source or required companion to this guide.

## Colors

Cool neutrals carry the app: three surfaces (`--ground`, `--panel`, `--raised`),
a four-step text ladder (`--text-1` through `--text-4`), one line alpha
(`--line`) and one wash alpha (`--wash`). Dark is the primary theme; light uses
the same roles. The palette lives in `app/dashboard.css`, scoped to the document
while the app shell is mounted so portaled surfaces share it, and the shadcn
names below are mapped onto it. There is no accent hue (decision D1,
2026-12-05): nothing in the app, marketing site, docs or emails is orange. The
primary is the inverted pill, the focus ring (`--ring`) is `--text-1`, and text
selection is `--text-1` at 20%. Do not add a brand-accent token back.

- Use `background`/`foreground` for the page and its text, `card`/`card-foreground`
  for ringed content, and `popover`/`popover-foreground` for floating content
  (`--float-bg`: raised in dark, ground in light).
- Use `primary`/`primary-foreground` for the one primary action in a view. It is
  the inverted pill (near-black on light, near-white on dark). The CSS `accent`
  and `muted` roles are the wash, a neutral interaction surface.
- Use `secondary-foreground` (`--text-2`) for body text, `muted-foreground`
  (`--text-3`) for secondary text, `--text-4` for placeholders and meta, and
  `border` (`--line`) for every boundary. Keep the `sidebar-*` roles for
  navigation.
- Use `accent-green`, `accent-amber`, `destructive`/`accent-red`, and `accent-blue`
  for success, warning, failure, and information, on status icons and text only.
  Semantic color never fills a surface; the one exception is the inline error
  banner's `--bad-bg` tint. Preserve established chart and project-color
  mappings rather than assigning new meanings to their colors.
- Control has an existing `ink-*` scale and `addg`/`delr` roles. Preserve those
  mappings when editing Control; do not replace them with literal color values.

**State needs more than color.** Pair status with text, an icon, or another
accessible indicator. Confirm text and focus contrast in both themes.

**Toasts always carry a status.** Use `toast.success()` for completed actions
(created, saved, connected, copied), `toast.info()` for neutral state changes
(archived, paused, removed, queued), `toast.warning()` for partial success or
something that needs attention, and `toast.error()` (variant `destructive`) for
failed actions. Every toast is the same 44px row on the neutral float surface
(shadow only, no border, no tint, no accent bar); status lives in a distinct
14px icon in the semantic colour with a screen-reader label. The title runs
inline as a bold lead before the description, a `View`-style text action and a
28px dismiss sit at the right (44px on a phone). The stack is 360px wide, 16px
in from the pane's right edge and 40px up from its bottom, clear of the status
bar (12px insets, 48px up on a phone). In Control, notifications instead use the measured space between
workspace tools and the composer. When that space is short, a compact row keeps
text scrollable and actions fixed at 44px. Stop remains above the footer on short landscape screens.
They never take focus when they appear. Bursts preserve every open message and action in a scrollable stack; newly
added messages release already-dismissed cards and their removal timers.
Respect reduced motion, and let users pause expiry by
hovering or focusing a notification. Routine updates, including warnings, use
polite screen-reader announcements; failures interrupt by default. Override
the announcement type only when a specific message requires urgency.

**The command palette (⌘K) is anchored, not centred.** On desktop it is a
640px dialog 56px from the top (16px clear of the bottom) with a 52px input row,
an `Esc` key cap, 28px group labels, 36px rows on the wash when selected, no
separators between groups, and a footer of key hints. Below 1024px it is a
full-screen sheet with a 56px input row led by a 44px back arrow, 44px rows and
a list that runs to the bottom edge. Its layout lives in
`components/command-palette.css`, unlayered so it beats the shared `Command`
primitive's utilities; other `CommandDialog` pickers keep the centred frame.
Group labels are sentence case. Every row leads with a 16px line icon:
Navigate rows and sessions reuse the sidebar glyphs from
`components/nav-icons.tsx` (a deeper page takes its section's glyph), and the
other rows draw from `components/palette-icons.tsx`. A session row carries its
repository on the right. A running row shows the `StatusIcon` run glyph, and an
"Open workspace" row also shows "Running" beside it. "Open docs" is a quick
action.

## Typography

Use `font-sans` for human-readable text and `font-mono` for code, paths, commands,
identifiers, and machine values. The layout loads Inter (optical sizing on, with
the `cv01` and `ss03` features applied by the app shell) and Geist Mono; the CSS
font variables supply their fallback stacks.

The app sets at 13px density. Inside the shell Tailwind's `text-base`, `text-sm`
and `text-xs` resolve to 15px/1.6 (page titles), 13px/1.5 (everything else) and
12px/1.4 (meta, chips, table cells). Those three sizes are the whole app
ladder; `text-lg` (17px) and larger belong to auth and marketing surfaces only.
Weights run 400 to 590: titles and controls are medium (500), never bold.
Tracking is -0.011em at 15px, -0.01em at 13px and 0 at 12px.

## Elevation

Use tonal surfaces and a one-pixel hairline for ordinary separation. Cards are
rings, not borders: `box-shadow: 0 0 0 1px var(--line)` with no drop shadow.
The app's `--radius` is 8px; the allowed radii are 4, 6, 8, 10, 12 and pill.
Controls and inputs use 8px, cards 10px, dialogs and sheets 12px, buttons and
chips are pills.

There are two shadow recipes. `--shadow-btn` is the micro stack on the primary
button. `--shadow-float` (a hairline ring plus one soft blur) sits under every
floating surface: dialogs, sheets, menus, popovers, tooltips, toasts and the
command palette. `--app-shadow-panel` now resolves to `--shadow-float` and
`--app-shadow-card` to none; do not add a third recipe.

## Components

Reuse the implementations below, including their variant APIs and accessibility
behavior. Defaults can be overridden by the owning screen; inspect it first.

- **[Button](./components/ui/button.tsx):** pills; default, small, and large
  heights of 32px, 28px, and 40px, 13px medium text. Primary is the inverted
  pill with `--shadow-btn`, one per view. Secondary is the wash with a hairline
  ring, outline a transparent pill with the line ring, ghost text only. Hover
  dims the primary to 90% and washes the others; there is no press scale.
  Focus is a 2px outline in the neutral `--ring` (`--text-1`). Keep loading labels stable in
  width where practical and explain unavailable actions nearby.
  Native bordered app action buttons use 8px corners and the line color.
  Shared primitives marked with `data-slot` retain their own radius variants;
  native pill buttons and tab, radio, and switch roles are excluded from the
  action-button override.
- **[Input](./components/ui/input.tsx):** 32px height from the `lg` breakpoint
  and 40px below it, 8px corners, horizontal padding of 10px, 13px text. Fields
  sit on the main surface with an inset hairline instead of a border; focus
  adds the 2px neutral `--ring` outline, `aria-invalid` swaps the hairline for the
  destructive color.
  Placeholders are `--text-4`. Hand-authored fields and textareas use the same
  treatment. A placeholder is not a label.
- **[Password input](./components/ui/password-input.tsx):** password and secret
  fields always show an eye button. Newly entered values can be shown or hidden
  without changing the value or submitting the form, and hide when focus leaves
  the field and its eye button. Saved secrets that the
  server does not return use a disabled, muted eye; unavailable saved API-key
  fields are muted and disabled. An editable replacement field stays usable.
  Give each eye the field or provider name so multiple secrets have distinct
  accessible controls. Preserve compact text sizes at desktop breakpoints.
- **Native bordered dropdowns:** main surface background, 8px corners, the line
  color, and an inset, vertically centered chevron,
  matching the shared control scale. The app stylesheet reserves room for the
  indicator on pages and in portaled dialogs. Native keyboard and picker
  behavior remain available; multiple-select listboxes keep their native
  treatment. Forced-color mode uses the system indicator.
- **[Switch](./components/ui/switch.tsx):** 28px by 16px capsule with a 10px
  thumb. Off is the secondary track with a hairline border and a `--text-3` thumb; the
  thumb, not the border, carries the 3:1 contrast against the page. On inverts:
  `--switch-on` is `--text-1`, the thumb `--switch-thumb-on` (`--ground`). Every toggle in the app
  uses this one style. Keep text outside the control. Thumb position conveys
  state alongside color.
  The quiet Off track and border are a deliberate WCAG 1.4.11 exception chosen by
  Charles (2026-11-09): the thumb (3:1 or more against the page, asserted in
  `switch-appearance.spec.ts`) is what identifies the control and its state.
  An invisible surrounding hit area keeps the pointer target at least 24px tall.
  Keep the Radix switch semantics, associated label, keyboard focus ring,
  disabled treatment, and reduced-motion behavior.
- **[Card](./components/ui/card.tsx):** 10px corners, a hairline ring and no
  drop shadow. The container has 16px vertical padding and gap; header, content,
  and footer provide their own 24px horizontal padding. Do not add another
  blanket padding layer or wrap every section in a card.
- **[Badge](./components/ui/badge.tsx):** a 24px pill chip with the line border,
  12px regular text and 8px horizontal padding. `live`, `warn`, and `error`
  color the text only, never the fill; include a readable label.
- **[Auth shell](./components/auth/auth-shell.tsx):** the frame for every
  route a person reaches without the app shell: sign in, sign up, password
  reset, SSO, new team, team invitation, OAuth consent, checkout and the
  notices (`AuthNotice`: auth errors, expired links, unsubscribe, the retired
  CLI stub, Slack hand-offs, the 404 page and the error boundaries outside
  the app shell; inside the shell a failed route is a kit empty state, and
  under the marketing subtrees in `lib/marketing-routes.ts` the 404 keeps the
  marketing chrome). [auth-shell.css](./components/auth/auth-shell.css)
  carries the app palette itself because these routes render outside the
  authenticated layout, and maps the shadcn names onto it so the kit `Button`
  renders the same pills. A 64px header (brand, public links, Log in / Sign up
  or the signed-in email with a 28px initials avatar), a 400px panel with the
  24px brandmark, a 24/500 title and a 15px `--text-3` subtitle, then the
  body, a centered 13px legal line, and `AuthFoot` lines under the panel.
  Fields are 13px labels over 40px inputs with the line as an inset ring;
  buttons are the kit's 40px pills (`size="lg"`), one primary per panel;
  notes (`AuthNote`) are 13px on the wash with a leading 16px icon, where
  `bad` colours the icon only. Below 1024 the links and email leave the
  header, the panel fills the width at 24px padding and sits at the top.
- **[App kit](./components/kit):** the page furniture every authenticated
  screen is built from, styled in [app/app-kit.css](./app/app-kit.css) in the
  components layer so Tailwind utilities on a call site still win.
  `Page` gives 24px gutters (16px below 1024) and `narrow` centers reading
  pages at 928px. `PageHead` is the 15px medium title with an optional 13px
  `--text-3` description and the actions on the right; it is a plain div, not
  a landmark. Below 1024 the h1 stays in the accessibility tree but is
  visually hidden because the chrome names the section, and the actions hide;
  pass the primary action as `phoneAction` too and it moves into the phone
  chrome. `SubNav` renders 28px tabs
  under the head, the current one on the wash with a hairline ring; it scrolls
  sideways on phones. `Toolbar` (44px min, wraps), `ChipRow`/`Chip` (24px
  pill filters, `aria-pressed` on the wash), `SectionLabel` (36px, 12px
  `--text-3`, meta at the end), `Segmented` (28px, the selected segment lifts
  onto the main surface with a ring) and `Field` (label, control, 12px help;
  a single-element child gets an id the label points at and
  `aria-describedby` for the help) are the controls
  between head and content.
  `DataTable` is a CSS grid with 32px `--text-4` headers and 44px rows that
  hover on the wash and ring when selected; below 1024 the head hides and each
  row becomes a card: `lead` cells pin top-left, `main` and `end` share the
  first line, the rest wrap underneath, and `cardOnly`/`deskOnly` swap content
  between layouts; a row with a destination keeps `role="row"` and adds a
  stretched link named by `linkLabel`, with interactive cell content above
  it. `Panel` is the grouping surface (10px corners, hairline
  ring, no drop shadow, 16px padding or `flush` with `PanelHead` 40px and
  `PanelBody`). `StatTiles` are four across (two on phones) with a 12px label,
  15px tabular value and optional meta; semantic color goes on the meta text
  only. `ListRow` is a 36px row (44px with a description) with leading glyph,
  title, description and tabular meta, a link when given `href`. `EmptyState`
  centers a 16px icon, a one-line title, one sentence, an optional mono
  12px `reference` line in `--text-4` (a missing path, an error digest) and
  the actions. The in-shell not-found and route error states are built on it
  with 28px actions; their copy (`components/not-found-copy.ts`) is shared
  with the root notice.
  `Skeleton` is a static 9px bar of 3px stripes on `--line` with 2px corners
  (`dot` gives the 14px ring that stands in for a status icon);
  `SkeletonListRow` and `SkeletonTableRow` (`components/kit/skeleton-row.tsx`)
  are a loading row (ring, main bar, end bar), and the route loading state
  is a title bar, a line, three stat tiles (two on phones) and table rows.
  `Banner` is the 40px inline alert on `--bad-bg` with the fail status icon,
  a bold lead sentence and one xs action such as Retry.
  `SearchField` is the 28px search on the wash (icon, placeholder, a ring on
  focus); `StatusDot` is the 8px dot that carries a row's state in color
  (`ok`, `bad`, `warn`, `info`, neutral, or an outline for not started) with
  an optional hidden label, and is the only place semantic color appears on a
  row. A `SectionLabel` placed directly inside a `DataTable` becomes a group
  label between rows (12px medium `--text-2`, count in `--text-4`).
  `PageHead` `keepActions` keeps the one primary action beside the
  description below 1024 when it has no other home.
  Prefer these over hand-built Tailwind stacks; extend the kit when a screen
  needs a pattern twice.
- **[Command Center](./components/control):** the Control surface composed
  from the kit and [components/control/control.css](./components/control/control.css)
  (components layer). The session rail is 280px (240px beside the icon rail),
  with a 28px search control, 24px filter chips, a 36px section label, 28px
  project rows and 44px session rows that ring on the wash when selected; it
  collapses to a 40px strip and has no drag handle. The session head is one
  row: 15px title, a 12px repo · branch · model line, and 32px secondary pill
  menus; below 1024 it is a 44px bar with the sessions-sheet trigger and
  icon-only menus. The workspace toolbar is 36px with 28px tool tabs
  (`aria-pressed` on the wash) and scrolls sideways on phones; the tool panel
  opens at 420px (still resizable) and takes the whole column below 1024 with
  a back control. Composers are flush panels: 15px textarea, 28px
  `control-chip` controls (permissions, model, mode), a 32px inverted send
  pill. Timeline messages use a 24px avatar, 13px medium name and 12px time;
  plan, command, changed-files and approval blocks are flush panels.
- **[Automations, Sandboxes, Delivery](./components/panes/flows-pane/automations-list.tsx):**
  the three list pages are kit pages. Automations: the page head carries the
  counts and spend as its description, New automation as its action (kept on
  phones), and the Flows / Triggers / Assignments row as 28px tabs; the
  template row is four ring cards (two on phones) with a dashed Blank canvas;
  a 28px search and a 24px chip row (All / Live / Draft / Paused / Needs
  attention, each with its count) filter a 44px table grouped by state, needs
  attention first; the row is a link to the editor, the trailing menu holds
  View runs, Duplicate and Delete. Triggers and Assignments are 44px list
  rows under the same head with kit empty states. Sandboxes: a 28px search
  and a Live + pending / All segmented control over 44px rows (status dot,
  repository with the branch as a chip over the sandbox id, status, preview
  URL, last active); Open workspace, Open preview and Delete stay in the row,
  health, observability and stop sit in its menu. Delivery: three environment
  cards in the head above Queue / Pull requests / Deployments / Releases tabs
  (`?tab=`); pull requests are 44px rows with the number, title over
  repository and file count, author with an agent or human chip, +/− changes
  and a GitHub link. Below 1024 every table stacks into cards.
- **[Observe and Agents](./app/(dashboard)/[scope]/observability/page.tsx):**
  Observe is a kit page: the date range is the head action (kept on phones),
  the health strip is a 36px label row (verdict chip, running · pending ·
  tracked counts) over five stat tiles (run success, then Prevented, Delayed,
  Start failures and Oldest waiting as drill-down buttons) and the run-history
  rows; Runs / Needs attention / Automation events / Usage are 28px tabs. Runs
  is a 44px kit table (status dot, work over agent · source, repository,
  state, started over duration, cost, an inspect chevron) with 28px filter
  selects and a Repairable only chip; the inspector is a 400px flush panel
  beside the table from 1280 (sticky, its own scroll) and replaces the table
  below that, with a back control, the status badge, title, actions, an
  Agent / Cost / Duration / Attempts row and 28px Summary / Timeline / AI
  usage / Diagnostics tabs. Needs attention is three flush panels (approval
  requests, agent requests, waiting to start) and a collapsed failure-history
  panel; Usage keeps its summary as five stat tiles over the expanding calls
  table. Agents share one head (Roster / Skills / Rules / Memories as the
  sub-nav) with each section's own action. Roster: 28px search, 24px category
  chips (All first, Needs Category last, each with its count) over ring cards
  three across at 1280, two at 1024, one below, each a name with state chips,
  a two-line description and a usage · Customize · Run foot. Skills: 28px
  source tabs (skills.sh / Vercel docs / Installed) beside the search; results
  are 44px rows in a flush panel with Install as a secondary pill. Rules: a
  280px list panel beside the editor panel (stacked below 1024); the row's
  trailing delete is an icon button. Memories: All / Personal / Team
  segmented, a project select and the search in the toolbar, 24px lane chips
  with counts over the lane panel, the composer at its foot. Below 1024 tiles
  go two-up, tables stack into cards, grids go one-up.
- **[Models and Connections](./components/models/models-shell.tsx):** Models
  is one kit page head with Catalog / Configuration as the sub-nav (the
  catalog count on its tab) and the unsaved-routing chip as its action.
  Catalog: four stat tiles (enabled, providers, in routing chain, showing),
  a 28px search beside provider / state / pricing / sort selects and an
  Asc / Desc segmented control, then a 44px table: provider icon, name with
  the model id, provider, context, input and output per million, the routing
  role as a chip or the Use as primary / Add as fallback actions that show on
  hover, and the enabled switch at the end. Editing the chain raises a
  floating bar stuck to the bottom of the content (full width on phones)
  with the chain, the status line and Review / Discard / Save chain.
  Configuration: the chain editor (a flush panel of 44px rows: step label,
  28px picker on the wash, reorder and remove controls, the step's catalog
  state with a dot; Save and Discard in the foot) and Defaults by surface
  (one row per surface with its icon, picker and whether it follows the
  primary) in the main column, capped at 760px; Request order (numbered
  44px rows) and Catalog policy (two switch rows and an Open catalog foot)
  in a 340px side column from 1280. The new-models dialog lists its models
  as rows. Connections: one head with Integrations / MCP Servers as 28px
  tabs. Integrations: Quick add preset cards three across from 1280 (two
  below), each a name, its state as a dot and label or a "+ Add" that opens
  the credential form in the card; the connections table (health dot, name
  with preset / disabled / asks-first chips, type, last test detail, when it
  ran, a menu); the add form as rows of 28px kit inputs and selects; and the
  Slack panel (install or add workspace in its head, then per workspace the
  Controls switch and fields and the Channel links rows with the link
  pickers) in a 320px side column from 1280. MCP Servers: the intro with
  enabled / stdio / http chips and Add server, then one flush panel per
  server: name, transport and CLI only chips with the enable switch, the
  URL or command, secrets · approval · updated, the connection test result
  with discovered tools in a four-column grid (two on phones), and Test
  connection / Edit / Delete in the foot. The add / edit dialog is 720px:
  Name beside the Enabled box, the transport as 28px tabs, headers or
  environment as one row each, the tool permissions (default approval, allow
  all tools, lists, a 44px row per tool with its own approval select) and
  Extra JSON. Below 1024 everything stacks, tables become cards and inputs
  fill their row.
- **[Settings](./components/kit/settings.tsx):** every Settings page is one
  880px column (`Page narrow`) with a kit page head, then sections 28px
  apart. A section is a 13px heading outside its card with an optional count,
  chips beside it, a one-line caption and meta or actions at the end; under
  it a flush card of 44px rows (lead dot, avatar or icon; label with an
  optional chip; description; meta; actions), separated by hairlines. Inline
  forms are rows of 32px inputs and selects that end in their buttons;
  explanations are definition lists with a 120px label column; notices are a
  dot, bold lead and text on the wash. Account: Profile, Run checks (the
  switch row over its What it does / What is sent / When it is off list),
  GitHub (accounts as rows, Connect or Manage on GitHub at the end, the next
  step as a notice), Session. Teams: one row per team linking to its
  Members. Provider Keys (personal and team): one row per provider with a
  set / empty dot, Verify / Replace / Remove or + Add key, the key form
  attached under the row, "N of M set" as the section meta. Mogplex Keys:
  Generate new key in the head opens a dialog; the one-time secret shows at
  the top of the Keys card with Copy and Done; rows carry the access chip and
  one meta line; Access is a definition list. Commit Signing: Signing key
  (status row, the public key as a mono block), GitHub registration (status
  row with Check at the end), Sandbox signing (the picker attached under the
  row). Repositories: search, owner select and Show removed in the head's
  toolbar, Last synced · Manage sandboxes · Sync GitHub as actions; one
  section per owner (avatar and login as the heading, count and automation
  chips beside it, Manage access at the end) over its rows; not connected and
  removed repositories are sections of their own. Billing is one page: the
  plan heading with Current plan and status chips and Manage plan, four stat
  tiles (monthly cost, next due date, plan capacity, inference available),
  Add inference credit as seven preset tiles (two across on phones),
  Capacity add-ons as 36px group labels over rows, Recent usage costs as a
  table, Payment method and Invoices as rows. The capacity dialog is 480px
  and keeps its two steps (quantity stepper, then the quoted change as a
  definition list). Team Members: Team icon (40px avatar, caption, Replace /
  Remove), Members (invite form as the first row, member rows with a role
  select or chip and Remove), Pending invites, Ownership, Let teammates join
  (switch row, add-member form). Models: the restrict switch row, then a
  search toolbar with Allow all / none and one switch row per catalog model
  grouped by provider under 36px labels; Save in the head. Audit: a table of
  actor, action (mono) with its payload summary, by, target, when and result
  chip, with Load older events under it. Below 1024 the end slot of a stacked
  row drops to its own line and its controls fill it at 40px, forms wrap,
  definition lists go one column and tables become cards.
- **[App shell](./components/dashboard-shell.tsx):** a 44px chrome row (mark,
  scope switcher, 240px search pill with ⌘K, avatar menu) over a 244px sidebar
  and the content pane. The pane is inset on the sidebar surface with 8px
  margins, 8px corners and a hairline ring; the status bar is its foot. Between
  1024px and 1279px the sidebar is the 64px icon rail. Below 1024px the chrome
  grows to 56px with a 44px menu button, the page title and, when the page
  sets one, its primary action as a 28px pill at the right edge; the avatar
  hides (Settings, the nav sheet and the command palette carry its entries;
  the nav sheet adds a Docs link under Settings, which desktop keeps in the
  avatar menu).
  The sidebar moves into a 288px sheet opened from that menu, and the pane
  fills the screen. Only safe-area insets are kept outside the grid. Pages
  fill the phone chrome through
  [hooks/use-shell-chrome.ts](./hooks/use-shell-chrome.ts):
  `useShellChromeOverride(title, action)` names the object the page shows and
  adds its primary action, and `PageHead`'s `phoneAction` adds an action under
  the route's own title. The primary
  navigation uses the board's 16px glyphs from
  [components/nav-icons.tsx](./components/nav-icons.tsx), and Settings follows
  the list under a hairline while only the billing foot sits at the bottom.
- **[Status bar](./components/status-bar.tsx):** operational state only, built
  by `buildStatusSegments` in [lib/status-bar.ts](./lib/status-bar.ts). In
  Command Center and the repository workspace it shows the selected session's
  repository and branch and its sandbox lifecycle (running, starting, paused,
  stopped, error, none). The workspace resolves the sandbox by the session's
  sandbox id or pending launch branch, and an in-flight or failed launch reads
  as starting or error before a record exists; a pausing sandbox reads as
  paused. Command Center also shows sessions streaming in this tab (labelled
  as tab-local, not a server count) and realtime update state. Every route
  shows the sandbox count (the bar loads the sandbox list once per navigation
  where the page does not sync it, with no realtime stream of its own), pending approvals (linking to Observability's Needs attention view)
  and a Sandboxes control pinned to the right edge: in Command Center it opens
  the Sandboxes view in place, elsewhere it links to the Sandboxes page. Each
  segment carries a 12px `StatusIcon` (`statusGlyphFor`): running work is the
  run glyph, live updates done, waiting work warn, failures fail, idle state
  the dashed ring. Unknown values are omitted rather than shown as zero. No
  clock or version string. A setup hint appears only when no repository is
  available. The bar is 28px, mono 12px in `--text-3`. Below 1024px, on every
  route including Command Center, it is one 36px summary row
  (`summarizeStatus`: what needs a look, such as "2 running · 3 need
  attention", behind the most severe glyph, with a chevron) that opens a
  bottom sheet with the same segments. A full-screen page (the automations
  editor on a phone) may leave that row out with `usePhoneStatusBarOptOut()`
  from `hooks/use-shell-chrome.ts`; desktop keeps the bar on every route.
- **[App navigation](./components/app-sidebar.tsx):** app links use 28px rows
  (40px in the phone sheet), 8px corners, 16px Iconoir icons, 13px medium
  labels in `--text-3`, the wash and `--text-1` on the `aria-current`
  destination. Settings follows the primary group after a hairline. The foot
  holds the plan and inference balance (a link to billing) and the collapse
  toggle; ⌘B also toggles. The width is fixed: 244px, 64px when collapsed or
  on Command Center and the automation editor, 240px for the Settings menu.
  There is no drag resizer.
  Icons are restrained console glyphs: Terminal (Command Center), Repeat
  (Automations), Server (Sandboxes), GitPullRequest (Delivery), Activity
  (Observe), Group (Agents), Cpu (Models), Link (Connections), Settings.
  The generic [sidebar menu](./components/ui/sidebar-menu.tsx) has different
  defaults (32px rows, 4px corners); these are separate components.
  Settings opens a secondary menu in the same sidebar, with a back arrow to
  restore the main navigation. Each Settings section has a scoped page URL.
  The mobile navigation sheet follows the same pattern and closes after a
  section is selected. Billing has Billing Settings and Usage tabs.
  Connections has Integrations and MCP Servers tabs; MCP Servers is not a
  Settings section. Automations has Flows, Triggers, and Assignments tabs
  selected by `?view=`; only Flows shows the automation counts and
  New automation.
- **[Command Center behavior](./components/control/task-workspace.tsx):** a
  fixed-width session rail (collapsible, not draggable) and a persistent
  conversation. Preview, changes, files, and plan open in a resizable right
  pane; commands, terminal, and logs open in a bottom drawer. Closing a pane hides its content
  without ending execution. At narrow workspace widths, tools fill the available
  space and their close control returns to the same conversation. Sandbox
  selection belongs to the session; ambiguous environments require an explicit
  choice. Read-only command output and the interactive shell remain separate tabs.
  Repository workspace links select the repository's latest session, or a new
  composer with that repository selected. Run links open the original run in
  Command Center. Live runs accept guidance; completed runs can continue in
  the same session after saved history loads. Opening a link never starts an agent.
  Follow-ups and steering stay in one continuous, scrollable transcript. Keep
  earlier requests and their open tool details mounted when another turn arrives;
  do not move them behind an automatic history disclosure. Only the latest
  request shows live activity. Follow new output while the reader is at the
  bottom; scrolling up pauses automatic following.
  Show workspace verification as four compact rows: typecheck, lint, build, and
  tests. Each row discloses the actual command, exit result, and output without
  losing its open state when the chat is steered. Preserve stack frames and
  source literals in output; redact credentials. Distinguish failed,
  unconfirmed, unavailable, and explicitly skipped checks. A passing headline
  requires all four full checks against the checked source contents; later edits
  invalidate earlier results. Operator limits stay visible with their reason.
  Durable workspace files do not require always-running compute. Pause idle
  compute after task work, retaining it for an active preview, worker, command,
  or explicit keep-running request. Show routine running/paused state in the
  sandbox controls; chat explains known reasons cleanup was refused and
  warns when its outcome cannot be confirmed. Preserve each distinct warning
  when cleanup touches several workspaces, with actionable refusals first.
  Active tool buttons also collapse their pane. Right panes and the terminal
  drawer can expand into the workspace and restore their previous split size;
  Escape restores the split view. Sidebar collapse preserves project disclosure
  and scroll state. Use short, interruptible transform transitions for these
  layout changes, keeping controls interactive and live previews and editors
  mounted. Respect reduced-motion preferences with immediate updates.
  Parallel sessions ([components/control/parallel](./components/control/parallel))
  start one request as N lanes. The composer states the cost before Start
  ("N agent runs will start now, each billed separately") and has no lane
  maximum. A lane shows a "Lane k of N" chip after the session title; its menu
  switches lanes and opens Compare lanes, one card per lane with the session
  list's state glyph and label, changed files, check rows, branch, pull request,
  and cost. "Keep lane k" confirms, then archives the other lanes' sessions
  through the normal archive action and leaves their worktrees untouched. The
  session list folds a group's lanes under one parent row.
- **[Dialog](./components/ui/dialog.tsx):** reuse the Radix-backed focus and
  dismissal behavior. From 1024px up it is a 440px floating surface with 12px
  corners and `--shadow-float`; a call site widens it with `sm:max-w-*`. The
  kit layout comes from the slots: `DialogTitle` is the 52px head row (15px
  medium, 28px X at the right), the description and fields form the body
  (20px sides, 16px gaps), and `DialogFooter` is a bar with a top hairline and
  right-aligned 28px buttons. Below 1024px (the phone shell, tablets included)
  every dialog, confirmation (`AlertDialog`) and right `Sheet` fills the screen:
  a sticky 56px head with a hairline, a 44px back arrow in place of the X, and
  the footer pinned to the bottom with 40px buttons sharing the row. A dialog
  that draws its own head passes `layout="custom"` and keeps only the frame and
  the close control. Right sheets float 8px in from the edges at
  `--sheet-w` (420px by default), with `SheetHeader` as the 52px head,
  `SheetBody` for the scrolling body and `SheetFooter` adding an `Esc` hint;
  only the project settings drawer opts into `resizable`. Menus, popovers and
  tooltips share the floating surface.
  Provide a title and description. Use inline disclosure when it can complete
  the task without interrupting the surrounding work.

Keyboard shortcuts come from one registry, [lib/keyboard/shortcuts.ts](./lib/keyboard/shortcuts.ts).
Add a binding there, mount it through `useAppShortcuts` or `useControlShortcuts`,
and show its key caps with `ShortcutKeys`; ⌘/ lists every entry. While focus is
in a text field only the command palette and terminal shortcuts fire, and
shortcuts never claim Enter or Shift+Enter from composers.

For each changed interaction, account for hover, focus, active, disabled,
loading, empty, error, and success states where applicable. Use semantic controls
and accessible names for icon actions. Preserve usable touch targets and verify
keyboard flow and narrow layouts when changing UI.

## Do's and Don'ts

- Do show the exact resource and context affected by an action.
- Do call a Command Center conversation a **session** in user-facing copy
  ("New session", "Start session", "3 sessions archived"). Do not mix in
  mission, chat, or task for the same object. Internal identifiers, URL
  parameters such as `?mission=`, API routes, and database columns keep their
  existing names.
- Do reuse semantic theme tokens and existing primitives.
- Do distinguish repository state, agent execution, and sandbox lifecycle.
- Do explain unavailable actions and errors in language the operator can act on.
- Do preserve light/dark behavior, visible focus, and reduced-motion support.
- Do update this document when shared defaults change, with code as evidence.
- Do use one compact breakpoint: below 1024px is the phone layout. Use
  `lg:` / `max-lg:` for layout switches and `useIsMobile` (1024px, the same
  as `useIsCompactShell`) in code; don't add `sm:` or `md:` switches, which
  leave 640–1023px with a desktop arrangement inside the phone chrome.
- Don't resemble a decorative AI demo, a disconnected chatbot, or a Git client
  that obscures runtime behavior, as described in PRODUCT.md.
- Don't add ornamental motion, novelty controls, or broad visual churn.
- Don't collapse distinct resources into one label or icon.
- Don't copy marketing display treatments into routine app controls.
- Don't infer new token values or universal component rules from the old archive.
