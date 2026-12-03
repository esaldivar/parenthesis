# Website walkthrough (#817)

A short, skippable tour of the parent app's main areas. It starts by itself on a parent's first sign-in, once the
signed-in home page has loaded, and can be replayed from **Help → Website walkthrough** in the account menu.

## Stops, in order

| # | Stop | Points at | Copy |
|---|---|---|---|
| 1 | Calendar | Calendar | One sentence, then an example of each kind: an event (Friday pickup), a reminder (packing the soccer bag) and a task (signing a permission slip) |
| 2 | Chat | Messages | One sentence |
| 3 | Shared records | Shared records (More on a phone) | One sentence |
| 4 | Child Essentials | Child Essentials (More on a phone) | One sentence |
| 5 | Family Memories | Family Memories (More on a phone) | One sentence, the replay hint, and **Invite a co-parent** if the family has no co-parent |

EN and ES copy is in `src/frontend/src/app/core/i18n/walkthrough-translations.ts`. A stop whose destination isn't on
screen for the parent (a feature they can't use) is left out, and the tour carries on.

## Behaviour

- **Controls:** Skip on every stop, Next to move on, and Finish on the last. Escape skips.
- **Spotlight:** one destination at a time. The rest of the page is dimmed and blurred (`--color-tour-scrim`), the
  destination stays clear with a ring, and a small hand-drawn crayon arrow points to it.
- **Colours:** the ring, arrow and doodle use `--color-tour-crayon`, the brand's darker green (#176b67) in light mode
  and its mint (#91d2c5) in dark mode.
- **Dialog:** a centred dialog with a small crayon doodle. The doodle is left out on narrow (under 600px) or short
  (under 620px) screens.
- **Narrow screens:** below 600px, if the centred dialog would cover the destination, it becomes a sheet on the far
  side (bottom, or top when the destination is in the lower half). On phones the destinations are in the bottom
  navigation, which the centred dialog doesn't cover.
- **Accessibility:**
  - `role="dialog"`, `aria-modal`, labelled by the stop's title and described by its text.
  - Focus moves to the title on each stop and stays in the dialog (CDK focus trap).
  - The step ("Step 2 of 5: Chat") is announced.
  - The rest of the app is `inert` while the tour is open.
  - Focus goes back where it was when the tour closes.
  - Reduced motion turns off the transitions, and forced-colors uses system colours.
- **Remembered on the account:** Finish (Completed) and Skip (Skipped) are saved with `PUT /api/me/walkthrough`, and
  `GET /api/me` returns `walkthrough`. The tour therefore doesn't start again on any device or platform. The value is
  kept in the ASP.NET Identity user-token table (`website-walkthrough`), like the language choice, so it goes with the
  account when the account is deleted.
- **Replay:** Help → Website walkthrough, always, whether the tour was finished or skipped. It goes to the home page
  first and records the new outcome.

## For the iOS and Android apps

- **Shared stop list:** the stops, their order and their copy keys live in
  `src/frontend/src/app/core/walkthrough/walkthrough-stops.ts`, which has no Angular or DOM code. Each stop names a
  `target` (`calendar`, `messages`, `records`, `essentials`, `memories`) that a native app maps to its own tab or menu
  item.
- **Shared rules:**
  - Start once the home screen has loaded, when `walkthrough` on `/api/me` is null.
  - Save Completed or Skipped with `PUT /api/me/walkthrough`.
  - Keep replay in Help.
  - Keep the spotlight, the theme's crayon colour, and the sheet when the dialog would cover the target.
- **Placement:** the dialog and sheet placement rules are plain functions in `walkthrough-placement.ts`.

## Not yet done

- **Help page:** the Help & Support page is #816. Until it lands, Help is a submenu in the account menu with
  **Website walkthrough** as its only item. #816 should add its page link to that submenu (or move the walkthrough
  action onto the page) and keep **Website walkthrough** reachable.
- **Unverified platforms:** the installed PWA on iOS and Android, Safari/WebKit on a real phone, and native apps.
