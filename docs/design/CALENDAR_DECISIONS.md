# Shared Calendar — Product Decisions (October 16, 2026)

Status: approved design decisions for future implementation. Do not interrupt the Angular shell work currently underway. Implement incrementally; photo albums are a later phase.

## Parenting time and swaps
- Calendar defaults to weekly, with monthly view available. When children have identical caregiver/time windows, group them visually; otherwise separate.
- Generic **Edit event** and **Cancel event** belong only to the persisted caregiver of parenting time (#260). The creator does not grant authority, and payload fields cannot grant it. The other parent can view it and use the separate, dates-only **Request Swap** flow; approval/decline and the sender’s withdrawal remain available. The rule covers every occurrence and scope of a repeating event, and direct edit links/API requests.
- Select an existing parenting-time event and choose **Request Swap**. Proposed changes are pending until the other parent approves; no unilateral custody changes.
- A parent may add a descriptive title to their parenting-time block (e.g., "Dad's SeaWorld Adventure") and an optional event category (Vacation, Birthday, Holiday, School, Family Outing, Other). Show tasteful, subtle category labels/icons and restrained color accents. Titles/categories are separate fields.
- Named parenting-time events can later be linked to a photo album.

## Unavailability / blackout dates
- Either parent can mark themselves unavailable for an all-day date, multiple days, or specific hours. **All Day** is the default. Reasons are never required; any optional private notes must not be disclosed to the other parent.
- Recurring patterns are supported (e.g., weekdays 8 AM–5 PM). Editing/deleting a recurrence offers **This event**, **This and following**, or **All events**, like Google Calendar.
- Blackouts appear immediately on both parents' shared calendar, subtly styled (muted gray, small 'Unavailable' label; mobile may use a light dotted outline). Visible availability status, not private details.
- A request that overlaps the recipient's blackout shows a gentle, non-blocking warning: the other parent marked those dates unavailable; request may be difficult to accommodate. Actions: **Send Anyway** and **Choose Different Dates**. Requests can still be submitted and accepted/declined.
- Blackouts do not change existing parenting responsibilities. If a blackout overlaps the owner's confirmed parenting time, gently flag the conflict and suggest arranging coverage, but never automatically reassign.
- **A parent can't have the children and be unavailable at the same time** (owner decisions, October 22, 2026; #210). This is the one overlap that is refused, not warned about, and it has no Send Anyway:
  - Parenting time can't overlap its caregiver's own unavailable time, whichever parent adds it or proposes the swap. The message names the parent ("Dad is unavailable then"), never the private note.
  - Unavailable time can't overlap that parent's own pending or confirmed parenting time, including a change waiting for approval. Declined, withdrawn and cancelled parenting time doesn't count.
  - New items, repeating ones (every date is checked; nothing is added unless all dates can be) and edits that change the dates, times or caregiver are checked. Title and notes edits always work.
  - Overlaps made before this rule are left as they are; nothing is reassigned or removed.
  - The other parent's unavailable time keeps the gentle warning above.
- Upcoming blackout reminders are optional and **off by default**. New schedule/conflict request notifications are **on by default**. Keep notifications calm; maintain an activity center. Avoid noisy notifications for routine availability edits.

## Adding from the calendar (#212, October 22, 2026)
- Tapping empty space opens the existing Add page (Event, Task or Reminder); nothing is saved until the parent sends it. The Add buttons stay.
- Week time grids (Calendar and Home): the date and the start of the half-hour tapped, in the family's time zone. Events and reminders start then and last an hour (the form's usual length), ending the next day after 11 PM. A tapped time keeps its time whichever type is chosen; a task takes the date as its due date.
- The all-day row, Month days and the day lists: the date only.
- Tapping an event always opens its details, never Add.
- Keyboard: each week day column is a labelled button ("Add on Wednesday, October 28") that adds on that day; Month and the lists rely on it and the page's Add button rather than adding more tab stops.

## Dates (#232, October 23, 2026)
- Start and End are separate, side-by-side fields on Add, Edit and Request Swap (#249, October 23, 2026, replacing the one range calendar). Tapping anywhere in a field opens that date's own calendar; choosing a day sets that date alone and closes it, and nothing opens the other one. The date text is display-only (no typing, no phone keyboard), and the calendar icon is decoration, not a separate button. An empty End opens at the start's month. A repeat's last day, reminders and task due dates keep their single calendars.
- New dates start from today in the family's time zone; earlier times today are allowed. The server refuses a new start (or reminder date, or due date) before today, and moving one to a day before today.
- An event, reminder or task already in the past or under way keeps its own day when edited, so its title or notes can still change.
- Only days before today (in the family's time zone) are disabled in a calendar, other than an edited event's own days (#248, October 23, 2026). Nothing is disabled because of the other date, and nothing moves the other date: a start after the end, an end before the start, or a range over 31 days can be picked, turns that date's text red (no warning text on screen; the reason is in the field's accessible name), and the form can't be sent until it's corrected. This replaces the earlier rule that moving the start moved the end. An event lasts up to 31 days.
- Typed dates, where a field still allows typing (a repeat's last day, reminders, task due dates), are read as 10/27/2026 (or 2026-10-27); anything else gets a clear message.

## Month view (#250, October 23, 2026)
- On phones and desktops alike, each item is a labelled bar across its own days (no dots): one continuous bar per week row, continued on the next row with a ‹ / › mark at the cut and the title repeated. Up to three lanes. Among items starting the same day, a pending item comes first (so a proposal is the last thing hidden), then longer items keep the upper lanes.
- Bars are 24px tall on every screen, the WCAG 2.2 AA target minimum (owner decision, October 23, 2026, on Copilot's release review): 44px lanes would double the month's height. The 44px day number stays the large target and opens the week, where every item shows.
- A busy day shows "+N more", outlined like a proposal when a hidden item is pending; its accessible name gives the count and how many are pending, and it opens that week, where every item shows.
- Titles truncate with an ellipsis, never letter by letter. The full title, dates and status are in each bar's accessible name and in its details. Every segment of an item opens the same details. On phones the status words give way to the patterns (hatched for proposed, struck through for declined); the accessible names keep them.
- The broader Month/Week redesign stays with #217.

## Joint events
- Support a **Joint Event** for occasions involving both parents (school events, holidays, birthdays, etc.), including occasions with no children present.
- Event fields: title, date, time, location; children multi-select with **None**, any selected children, or **All children**; optional category dropdown (**School**, **Holiday**, **Birthday**, **Other**) and free-text details.
- Show **both parent profile avatars** plus only the avatars of participating children. When None is selected, show parents only.
- Both parents must agree: creator's submission counts as their approval; other parent explicitly accepts before **Confirmed**. Until then, **Pending Approval**. Material edits after confirmation (date/time/location/attendees) require reapproval.
- Joint event acceptance must not implicitly change custody/parenting time.
- **One-off joint events only for the first version**; recurrence can be considered later.

## Maybe with a decision deadline (#757, November 29, 2026)
- **Where it's offered.** Alongside Approve and Decline, only on a single invitation that needs the other parent's agreement: a proposed family event, holiday or parenting time, and a proposed change to a confirmed one (including a parenting-time swap). Never on tasks, reminders, events that don't need approval, cancellations, repeating schedules, children or PINs. The API decides (`canMaybe`), and refuses Maybe elsewhere.
- **What it needs.** A reason and a decision deadline chosen by the answering parent: in the future and before the event (or, for a change, the earlier of the current and proposed start) starts. Both the form and the API check it. Maybe is answered once per request; Accept and Decline stay available until the deadline.
- **What both parents see.** The request still waits: it's never shown as confirmed. Its status reads "Maybe — decision due {date}" (the short word "Maybe" on cards and bars), and its details show who answered, why and the deadline. Children never see it.
- **Notices (in-app).** The requester is told of the Maybe and of the final Accept or Decline. The answering parent is reminded 24 hours before the deadline, once, only when the deadline was at least 24 hours away when they answered.
- **Expiry.** Unanswered by the deadline, the server expires it with no client open (it checks every few minutes, and refuses any answer after the deadline at once). It reads "Expired — not confirmed", is treated as declined for scheduling (never on the schedule, never a conflict), both parents are told, and it stays on each calendar like a declined request until its dates pass or that parent removes it. The history shows Expired, distinct from Declined. A new invitation is needed to reopen it.
- **Custody is never changed by an expiry.** An expired change or swap is dropped and the confirmed event, parenting time included, stays exactly as it was; nothing established is cancelled.
- A Maybe request waits for its own deadline, not the 14-day request lifetime.

## Repeats (#238, #239, October 23, 2026)
- Repeat options: does not repeat, every day, every week on the start's weekday, every month on the start's date, and Custom (every 1 to 99 days, weeks on chosen weekdays, or months). No yearly repeat. A repeat ends on a date or after a number of times, within a year of the first date.
- Monthly repeats use the same date each month and skip months without it (the 31st skips 30-day months).
- Parenting time is always the signed-in parent's own. Repeating it sends the co-parent one request for the whole series; approving or declining answers every date, and until then every date shows as pending. Holidays and family events don't repeat.
- The approvals inbox and the event details describe the series: how it repeats, how many dates it has and the first few ("12 dates: Oct 28, Nov 4, Nov 11 and 9 more").
- **Each repeat is one day (owner decision, October 23, 2026; #259).** While an event repeats, the End date follows the start date and can't be changed: it was easy to set it to when the repeats should stop, which made every date last until then and run into the next. How long each date lasts comes from All day or the start and end times; which days, how often and until when come from Repeat. A weekend is chosen as its days (Custom: every 2 weeks on Fri, Sat and Sun), each its own date. Not repeating any more frees the End date again.
- **"Every N weeks" counts 7-day blocks from the first date (#259),** so every other Friday, Saturday and Sunday from a Friday keeps each weekend together. Days are listed from the first date's weekday ("Fri, Sat and Sun").
- **Compared with Google Calendar's recurrence model** (help article 37115; Calendar API events, recurring events and concepts pages, reviewed October 23, 2026):
  - Same: the first date's start and end define one occurrence, and the repeat (frequency, interval, weekdays, an end date or a count) makes the rest. Dates are made in the family's named time zone, keeping local times across clock changes; an end is exclusive, so back-to-back dates (an all-day date ending at midnight as the next begins) don't overlap. Each date is its own event in a series, and the server's dates match the form's preview.
  - Different, on purpose: each repeat is one day in the form (above); weeks count from the first date, where Google counts from Sunday (WKST=SU); no yearly repeat, and every 1–99 within a year (#238); repeating parenting time is one approval for the whole series (#239), and a parent can't have the children and be unavailable at the same time (#210).
  - The API still accepts a longer first date and refuses a series whose dates would run into each other ("Each date would run into the next"); the form no longer sends one.

## Event memories / photo albums (later phase)
- Associate uploaded photos with a named calendar event, automatically organizing them into that event's album, with a shared Memories gallery later.
- Photos **shared by default**, with a clear **Keep Private** control on individual photos. Enforce access server-side; private photos must not be visible to the other parent.
- Consider child-submitted artwork/photos/diaries separately, with child privacy protections and existing parental permissions.
- Phase 1: calendar naming, categories, visual tags, and event-to-album data relationship. Phase 2: uploads, private/shared photo controls, thumbnails, albums, Memories gallery.

## UX principles
- Neutral, emotionally calm, accessible UI. Never use jarring warnings or imply a parent is at fault.
- Keep pending vs confirmed states unmistakable. No changes to existing custody assignments without the proper approval.
- Use synthetic child data for demos.
