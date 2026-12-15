---
name: SmartClinic India
description: Civic hospital wayfinding plaque system for live OPD queues, digital prescriptions, and mapped pharmacies across India.
colors:
  mineral-teal: "#0b4a52"
  mineral-teal-deep: "#083940"
  mineral-teal-tint: "#e2eeec"
  alabaster-ground: "#f3f5f3"
  sheet-white: "#ffffff"
  sage-stone: "#e6ece9"
  sage-stone-hover: "#dae3df"
  hairline: "#ced8d4"
  border-strong: "#8fa59e"
  ink: "#132a2c"
  muted: "#475f61"
  shell-ink: "#f3f7f6"
  shell-muted: "#bdd3d5"
  forest-ok: "#1f5e3d"
  forest-ok-bg: "#e6f2ec"
  forest-ok-border: "#b6d8c5"
  slate-info: "#14556a"
  slate-info-bg: "#e5f0f4"
  slate-info-border: "#b4d4de"
  ochre-warn: "#864f0e"
  ochre-warn-bg: "#f8f0df"
  ochre-warn-border: "#e2cba0"
  oxblood-danger: "#9f2f24"
  oxblood-deep: "#7d2219"
  oxblood-bg: "#fae9e7"
  oxblood-border: "#e5b6b0"
typography:
  display:
    fontFamily: "Host Grotesk, system-ui, -apple-system, sans-serif"
    fontSize: "3.25rem"
    fontWeight: 600
    lineHeight: 1.06
    letterSpacing: "-0.032em"
  headline:
    fontFamily: "Host Grotesk, system-ui, -apple-system, sans-serif"
    fontSize: "2.125rem"
    fontWeight: 600
    lineHeight: 1.15
    letterSpacing: "-0.032em"
  title:
    fontFamily: "Host Grotesk, system-ui, -apple-system, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 600
    lineHeight: 1.3
    letterSpacing: "-0.02em"
  body:
    fontFamily: "Host Grotesk, system-ui, -apple-system, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.58
    letterSpacing: "0em"
  label-mono:
    fontFamily: "JetBrains Mono, ui-monospace, SFMono-Regular, Menlo, Consolas, monospace"
    fontSize: "0.75rem"
    fontWeight: 500
    lineHeight: 1.4
    letterSpacing: "0em"
rounded:
  sm: "6px"
  md: "10px"
  lg: "14px"
spacing:
  gutter-sm: "16px"
  gutter-lg: "32px"
  card: "20px"
  card-lg: "24px"
  section: "56px"
components:
  button-primary:
    backgroundColor: "{colors.mineral-teal}"
    textColor: "{colors.sheet-white}"
    rounded: "{rounded.sm}"
    padding: "0 18px"
    height: "44px"
  button-primary-hover:
    backgroundColor: "{colors.mineral-teal-deep}"
    textColor: "{colors.sheet-white}"
    rounded: "{rounded.sm}"
    padding: "0 18px"
    height: "44px"
  button-secondary:
    backgroundColor: "{colors.sheet-white}"
    textColor: "{colors.ink}"
    rounded: "{rounded.sm}"
    padding: "0 18px"
    height: "44px"
  button-danger:
    backgroundColor: "{colors.oxblood-bg}"
    textColor: "{colors.oxblood-danger}"
    rounded: "{rounded.sm}"
    padding: "0 18px"
    height: "44px"
  button-danger-solid:
    backgroundColor: "{colors.oxblood-danger}"
    textColor: "{colors.sheet-white}"
    rounded: "{rounded.sm}"
    padding: "0 18px"
    height: "44px"
  input-field:
    backgroundColor: "{colors.sheet-white}"
    textColor: "{colors.ink}"
    rounded: "{rounded.sm}"
    padding: "10px 12px"
    height: "44px"
  badge-ok:
    backgroundColor: "{colors.forest-ok-bg}"
    textColor: "{colors.forest-ok}"
    rounded: "5px"
    padding: "2px 8px"
  badge-danger:
    backgroundColor: "{colors.oxblood-bg}"
    textColor: "{colors.oxblood-danger}"
    rounded: "5px"
    padding: "2px 8px"
---

# Design System: SmartClinic India

## Overview

**Creative North Star: "Civic Hospital Wayfinding Plaque"**

SmartClinic India models its interface after calm, legible mineral-teal hospital signage and live OPD departure boards. Deep mineral teal anchors the sticky header, live departure plaques, doctor shift summaries, pharmacy store headers, and footer, while the working field rests on cool alabaster paper layered with sage-stone filter toolbars and crisp hairline-bordered white sheets.

Across the landing screen and all three operational portals (Patient, Doctor, and Pharmacy), clarity and scannability outweigh decorative flourish. Color carries meaning rather than ornament: violet, indigo, purple, gradient text, decorative icon circles, and thick one-sided card stripes are excluded in favor of flat tonal contrast, crisp hairlines, and text-paired semantic states.

**Key Characteristics:**
- Deep mineral-teal plaques (`#0b4a52`) paired with cool alabaster working fields (`#f3f5f3`) and sage-stone filter bars (`#e6ece9`).
- Grotesk UI and display lettering (`Host Grotesk`) strictly separated from tabular monospace numerics (`JetBrains Mono`) for tokens, IDs, fees, prices, and wait timers.
- Single-axis hairline structure (`1px solid #ced8d4`) instead of heavy drop shadows or colored accent bars.
- Semantic states (emergency, hold, open/in stock, active/alternative) always combine hue with an explicit text label.

## Colors

A restrained architectural clinic palette built around mineral teal and cool neutral stone, with four clinical semantic ramps kept low-chroma and high-contrast for daylight legibility.

### Primary
- **Mineral Teal** (`#0b4a52`): Sticky shell header, live OPD departure board, doctor and pharmacy plaque headers, primary buttons, active underline tabs, active city chips, and focus rings.
- **Mineral Teal Deep** (`#083940`): Hover state on primary actions, plaque footer strip, and hairline border around dark plaques.
- **Mineral Teal Tint** (`#e2eeec`): Light teal accent wash reserved for interactive highlights on alabaster grounds.

### Neutral
- **Alabaster Ground** (`#f3f5f3`): Page canvas, input table headers, and scrollbar track.
- **Sheet White** (`#ffffff`): Task sheets, doctor cards, prescription cards, forms, and inventory tables.
- **Sage Stone** (`#e6ece9`): Recessed filter toolbars (`CitySwitcherBar`, pharmacy prescription bar), neutral badges, portal icon tiles, and map loading canvas.
- **Sage Stone Hover** (`#dae3df`): Subtle hover state for recessed stone surfaces.
- **Hairline** (`#ced8d4`): Standard `1px` card, divider, and table borders.
- **Border Strong** (`#8fa59e`): Control borders on inputs, secondary buttons, and interactive card hover states.
- **Ink** (`#132a2c`): Primary headings, body copy, and numeric values on light grounds.
- **Muted** (`#475f61`): Supporting descriptions, metadata, inactive tab labels, and table column headers.
- **Shell Ink** (`#f3f7f6`) and **Shell Muted** (`#bdd3d5`): Primary and secondary foreground text on dark mineral-teal plaques.

### Semantic
- **Forest OK** (`#1f5e3d`, surface `#e6f2ec`, border `#b6d8c5`): Open clinics, in-stock medicines, completed consultations, active holds, and the best-choice pharmacy pin.
- **Slate Info** (`#14556a`, surface `#e5f0f4`, border `#b4d4de`): Alternative composition matches and informational status tags.
- **Ochre Warn** (`#864f0e`, surface `#f8f0df`, border `#e2cba0`): Sandbox payment notices, demo environment warnings, partial pharmacy stock, refund notices, and on-hold queue items.
- **Oxblood Danger** (`#9f2f24`, deep `#7d2219`, surface `#fae9e7`, border `#e5b6b0`): Emergency priority (`E-xx`) slots, urgent queue banners, out-of-stock indicators, allergy alerts, cancellation actions, and offline/error banners.

**The Text-Paired State Rule.** Never encode queue priority, stock availability, or clinical risk with color alone; every tinted badge, button, or map pin carries a concise text label (for example `Open`, `In stock`, `Alt: Pacimol 650`, `Out of stock`, or `Best choice`).

**The No-Violet Rule.** Indigo, violet, purple, and lavender hues are excluded across the shell, portals, maps, and charts so oxblood emergency states and mineral-teal navigation remain unambiguous.

## Typography

**Display & Body Font:** `Host Grotesk`, falling back to `system-ui, -apple-system, sans-serif`.
**Numeric & Identifier Font:** `JetBrains Mono`, falling back to `ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`, always rendered with `font-variant-numeric: tabular-nums`.

### Hierarchy
- **Display** (weight `600`, `52px` desktop / `46px` tablet / `36px` mobile, line-height `1.06`, tracking `-0.032em`, balanced wrap): Landing hero headline only.
- **Headline** (weight `600`, `34px` desktop / `28px` mobile, line-height `1.15`, tracking `-0.032em`): Landing section headings (`Three role portals`, `One clinic visit from booking to pickup`) and sign-in portal title.
- **Title** (weight `600`, `20px`, line-height `1.3`, tracking `-0.02em`): Primary portal headings (`Available doctors`, `Pharmacy stock & reservations`).
- **Body** (weight `400`, `16px`–`17px` lead, `14px` UI copy, line-height `1.58`, max measure `62ch` on prose blocks): Descriptions, clinical advice, diet notes, and empty-state guidance.
- **Label / Mono** (weight `500`–`600`, `12px`–`13px`, tabular numerals): Queue tokens (`T-01`, `E-01`), user codes (`PAT-101`, `DOC-101`, `PHM-101`), wait timers (`10m`), rupees formatted to two decimals (`Rs. 194.75`), slot ratios (`20/20`), and timestamps.

**The Tabular Data Rule.** Restrict monospace strictly to codes, tokens, counts, currency, dates, and times—never as decorative eyebrow labels or body prose.

## Layout

Content aligns to equal horizontal edges inside a centered container (`.sc-wrap`) capped at `1280px` with `16px` side gutters on mobile and `32px` on viewports `>= 640px`.

- **Landing rhythm:** Sticky mineral-teal header (`68px` desktop, compact `58px` mobile), 12-column split hero (`6/6` desktop) pairing copy with the live OPD queue board, sage-stone band for the 3-column role portals, alabaster band for the 4-step visit flow, environment notice, and dark footer.
- **Portal rhythm:** Vertical `24px` (`space-y-6`) stack inside `.sc-wrap`. Filter bars sit above a single-line underline tab bar (`overflow-x: auto` horizontal scroll on narrow screens). Doctor lists use a 2-column grid from `768px` upward; pharmacy map and store cards split `6/6` from `1024px`; Doctor desk splits `5/7` (queue / Rx uploader); Pharmacy desk splits `8/4` (inventory / 30-min holds) with `min-w-0` on grid tracks so wide tables scroll inside their card borders without triggering page overflow.
- **Breakpoints:** Mobile baseline (`390px`), `sm` (`640px`), `md` (`768px`), and `lg` (`1024px`).

## Elevation & Depth

SmartClinic India is predominantly flat, separating hierarchy through tonal surface stepping (alabaster `#f3f5f3` -> sage stone `#e6ece9` -> sheet white `#ffffff` -> mineral teal `#0b4a52`) and `1px` hairlines (`#ced8d4`).

**Shadow Vocabulary:**
- **Interactive Hover (`--sc-shadow-sm`):** `0 1px 2px rgba(11, 42, 46, 0.05), 0 4px 12px rgba(11, 42, 46, 0.04)` — applied only when hovering interactive role portal cards.
- **Overlay Surface (`--sc-shadow-md`):** `0 6px 24px rgba(11, 42, 46, 0.09)` — reserved for floating drawers, modals, and map pin depth (`0 2px 6px rgba(11, 42, 46, 0.28)` on Leaflet markers).

**The Flat Sheet Rule.** Keep resting cards, toolbars, and tables shadowless with crisp `1px` borders; depth appears only on interaction or layered overlays.

## Shapes

Controlled architectural rounding communicates calm institutional signage without bubbly softness:
- **Small controls (`6px`):** Buttons, inputs, selects, quick-city chips, Leaflet pins, and status badges (`5px` on compact pills).
- **Inset strips & notices (`10px`):** Sage-stone filter toolbars, alert banners, and nested reservation summaries.
- **Primary sheets & plaques (`14px`):** Mineral-teal OPD boards, doctor/pharmacy header plaques, portal selection cards, and main dashboard panels (`12px` on pharmacy result cards and the map frame).
- **Full borders:** Avoid one-sided `border-l-4` or `border-t-4` accent stripes on rounded cards; use clean `border-t-2` straight rules only on unboxed grid columns (such as the 4-step workflow).

## Components

- **Buttons (`.sc-btn`):** Crisp `6px` rounded rectangular actions (`44px` standard height, `36px` compact `.sc-btn-sm`). Variants include **Primary** (`#0b4a52` fill, `#083940` hover, `#d7e0dd` fill / `#465a5c` ink when disabled so disabled state stays legible), **Secondary** (white fill, `#8fa59e` border, `#e6ece9` hover), **Danger** (soft oxblood tint `#fae9e7` with `#9f2f24` text), **Danger Solid** (`#9f2f24` fill for urgent slot submission/confirmation), and **On Dark** (translucent `#f3f7f6` 12% fill inside mineral-teal headers).
- **Inputs & Selects (`.sc-input`):** White `44px` fields with `1px solid #8fa59e`, placeholder `#63797b`, caret `#0b4a52`, and a `2px` mineral-teal focus halo (`rgba(11, 74, 82, 0.16)`). On desktop filter bars, city selects constrain width (`260px`) so long city names never push adjacent GPS buttons onto a second row.
- **Underline Navigation Tabs (`.sc-tab-bar` / `.sc-tab`):** Single-row `flex-nowrap overflow-x-auto` strip with a `1px` bottom hairline and a `2px` mineral-teal underline on `aria-selected="true"`.
- **Semantic Badges (`.sc-badge-*`):** Compact `5px` radius labels pairing soft surface tint, `1px` tinted border, and dark hue-matched ink (`ok`, `info`, `warn`, `danger`, `neutral`).
- **Sticky Shell Header (`TopBar`):** Opaque `#0b4a52` header housing a keyboard skip link, single-stroke geometric `BrandMark` (inverted cross plaque), city and role/ID monospace badges, live/offline dot indicator, `API docs`, `Privacy & data`, and `Sign out`. Subtitle hides below `640px` to keep mobile header height tight.
- **Signature Component — Live OPD Queue Board (`.sc-board` / `.sc-board-urgent`):** Deep mineral-teal departure plaque (`#083940` footer bar, `rgba(243,247,246,0.16)` row dividers) showing live city-switchable doctors, serving token (`Ready`, `T-xx`, or oxblood `E-xx`), wait minutes, normal slots, and urgent slots. Displays a 5-column tabular table from `640px` upward and switches to stacked 2-line plaque rows below `640px` so the `Urgent` column is never clipped.
- **Interactive Pharmacy Map (`StoreMap`):** Leaflet map mounted on a sage-stone (`#e6ece9`) fallback canvas with XSS-escaped custom `divIcon` pins (`#0b4a52` You, `#1f5e3d` Best choice with inline SVG star, `#14556a` Full Rx, `#864f0e` Partial stock, selected pin `#f2c14e` border, elevated `zIndexOffset` for selected and best-choice pins).

## Do's and Don'ts

### Do:
- **Do** pair every color-coded semantic status with plain text (such as `In stock`, `Out of stock`, `Open`, or `Alt: Pantocid 40`).
- **Do** apply `.sc-mono` (tabular `JetBrains Mono`) to tokens, IDs, counts, times, distances, and rupee amounts formatted to two decimals (`Rs. 142.56`).
- **Do** keep `min-w-0` on CSS Grid children that contain horizontal-scroll tables or wide `<select>` elements so `390px` viewports maintain `0px` document overflow.
- **Do** start hero entrance animations from a visible state (`opacity: 0.92`, `translateY(8px)`) and honor `prefers-reduced-motion: reduce`.
- **Do** disclose Razorpay Test Sandbox mode, demo seed accounts, and temporary storage honestly in ochre (`#864f0e`) notice banners.

### Don't:
- **Don't** introduce indigo, violet, purple, gradient text, giant gradient icon circles, or colored one-sided `border-t-4` / `border-l-4` stripes on cards.
- **Don't** place floating eyebrow or kicker labels above headings; place sequential step numbers inline inside the heading (`1. Pick your city or GPS`).
- **Don't** expose raw backend route paths (like `/api/doctors`) in patient-facing UI labels.
- **Don't** use Unicode star/glyph characters as icons; use `lucide-react` or inline SVG paths with one consistent stroke weight.
- **Don't** stack mobile `.sc-tab-bar` tabs vertically across full width; keep them on one horizontally scrollable row.
