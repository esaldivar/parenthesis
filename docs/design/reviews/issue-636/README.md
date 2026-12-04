# Issue #636: Child Essentials list rows and Updated cue

Follows the shared widths from #799. The owner chose on December 4, 2026 to share the code and keep each section's
approved Figma look ("Share code, keep approved looks"). Figma (file `hmhenJVt2yFA6DQKfMdkMb`) has no single list-row
or Updated component, so each section keeps the values its approved page gives it.

## What Figma shows

| Pattern | Sections and frames | Code |
|---|---|---|
| Updated, record size: 14/20 regular, `--color-action` | Emergency Contacts `729:7940`, Routines `820:166`, What Helps `882:741` | `.updated` |
| Updated, field size: 12px semibold, `--color-action` | School `133:2` (`150:116`), Allergies & Food `331:2` (`335:90`) | `.updated.updated--field` |
| Updated, inline: "· Updated" in the title's text style | Shared Caregivers `626:194` (`617:278`) | `.updated.updated--inline` |
| List row card | Contacts `715:407` (24px padding, 16px gap, 12px corners), routines `820:1809` (16px, 12px corners), caregivers `617:385` (14/16, 6px gap, 14px corners), providers `174:118` | `.list-row` with `--list-row-*` set per section |

Both shared patterns live in `src/frontend/src/app/features/child-essentials/essentials-rows.css`.

## Gaps in Figma

- **Medical providers** have no Updated frame. They now use the record size (14px regular, was 12px), like the other
  records.
- **Clothing & Shoes** has no Updated frame. It keeps the field size, like School and Allergies & Food.
- **Shared Caregivers** is drawn as a 720px column; the page container holds it to `--layout-form` (640px), as it
  already did after #799.
- **Routines' Shared / home tabs** have a hidden "updated" text but no visible mark, in Figma or in the code.

## Changes

- One shared stylesheet for the list row and the Updated cue; per-section copies removed.
- The unused `essentials-section.css` (bordered pill badge, pulsing dot, tinted row) deleted. No component used it.
- Per-section `:host` page widths (40rem, 45rem) and their phone resets removed. The page container sets the width.
- Emergency Contacts on phones: Edit, Remove, Change, the Copy to list and Copy grow from 40px to 44px, as the phone
  frames draw them (`715:540`). Desktop keeps Figma's 40px.

## Evidence

The JPEG sheets here show every section, after the change, at 320, 768, 1280 and 1920px in English and Spanish, light
and dark. Synthetic family only (Kai, Aurora, example contacts). They were captured from a production build with the API
mocked, since the sandbox can't run the .NET backend. Before and after builds were compared pixel by pixel:

- Unchanged: every view's measured width, card padding, radius and gap, and the cue size, except below.
- Changed on purpose: the Medical providers cue (12px to 14px), the Emergency Contacts phone controls (40px to 44px), and
  the record-size cue's line height (now Figma's 20px; a wrapped Spanish "Actualizado" is 4px shorter).
- At 1920px no section is wider than 640px (`--layout-form`), and the landing shows two columns.
- No horizontal scrolling at any size. On phones every control in the open sections is at least 44px tall.
