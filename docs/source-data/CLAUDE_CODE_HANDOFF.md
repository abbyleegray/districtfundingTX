# Texas M&O Funding Simulator — Full Build Handoff

This supersedes the chat-built prototype (`funding_simulator.html`), which proved out the
interaction design on a 35-variable, 3-district subset. This document specifies the complete,
production build: all 178 variables, all 1,019 districts.

---

## 1. Files to transfer into the Claude Code project folder

1. **`GUIDEforVARs.xlsx`** — the authoritative formula specification. Four tabs:
   - `SOF variable guide` (178 rows) — every variable's name, code, description, type, exact
     equation, real data location, statute citation. This is the formula engine's source of truth.
   - `App rules` — scope, calculation order, rounding rules, "shared money counted once" rules,
     the CAD_CREDIT inference method, and several easy-to-miss correctness traps (see §4 below).
   - `Verification` — the validation results (zero records outside tolerance across all 1,019
     districts on every major component, plus a full Eanes ISD line-by-line match). Use this to
     confirm the ported formula engine still matches before considering any component "done."
   - `Regression targets` — leftover from an earlier, abandoned approach. Not needed for this build.
2. **`consolidated24_25data_1.xlsx`** — real data for all 1,019 districts. Relevant tabs:
   `inputs_dpe`, `outputs_dpe`, `mo_asahe_dpe`, `Enrollment by Demographic`, `Staff information`,
   `Expenditures` (Federal Funds lives here — column `AF Federal Funds`), `Grades` (has a direct
   K-3 enrollment column), `Buses`, `District Type`.
3. **`funding_simulator.html`** — the chat-built prototype. Useful as a working reference for the
   interaction model (sliders, info popups, stacked bar, comparison logic) — but see §6 for the
   bug it contains and §7 for why it should not be copied forward as-is.
4. This document.

---

## 2. Architecture

Plain HTML/CSS/JS, no build step — someone should be able to open `index.html` directly in a
browser with no bundler, consistent with wanting instant local preview. Split into separate files
so Claude Code only needs to touch the one file that actually changed on each edit, rather than
re-reading one sprawling file every time:

- `index.html` — structure only
- `styles.css` — all styling
- `data/districts.json` — generated once from the Excel data (see §3), not re-derived at runtime
- `formula-engine.js` — pure functions implementing every equation from the SOF variable guide
- `ui.js` — rendering, slider wiring, info popups, chart drawing, tooltip logic
- Keep the project in a git repo (same GitHub setup as the original app) for version history.

---

## 3. Data pipeline — build `districts.json` once, from these exact sources

For each of the 1,019 districts (excluding charters, per the App rules scope), pull every
variable's value from the exact sheet/column the `SOF variable guide`'s "Regression target /
data location" column specifies — that column is the authoritative map from a formula variable
to its real data source; don't re-derive this mapping by column-name-guessing.

**New addition beyond the 178-variable guide — Federal funding**: no formula exists for this, by
design (TEC's funding formula doesn't cover federal revenue at all). Pull it as a direct observed
value per district from `Expenditures`, column **"AF Federal Funds"**. No calculation — just a
real number that gets added to the final total.

**Also pull while building this file** (useful for later refinement, not required for v1):
`Grades` sheet's K-3 enrollment column (for a more precise Early Education denominator than total
enrollment), `Buses` sheet (fleet counts — not route miles, but a partial Transportation proxy),
`District Type` sheet (TEA/NCES classification codes — useful for the sparsity/K-12/sole-county
eligibility flags the formula guide references).

---

## 4. Formula engine — implement all 178 rows, not the prototype's 35-variable subset

Port every equation directly from the `SOF variable guide` tab. Five correctness rules from the
`App rules` tab that are easy to get wrong — treat these as hard requirements, not suggestions:

1. **No circular WADA.** WADA (`W`) is computed *after* Tier One, from Tier One's components.
   Never use `W` or `T1` as an input to any component that's already inside them.
2. **Shared money is counted once.** ASF appears in multiple display lines but is one payment;
   same for IMTF. Don't let it get added into the total twice because it's referenced from two
   places in the spec.
3. **CAD_CREDIT is inferred, not a lookup.** Compute gross Tier One recapture and gross
   copper-penny recapture from existing columns, then `CAD_CREDIT = (that gross sum) − RECAPTURE`
   (the real reported net figure). The exact formula is in `SOF variable guide` row `58c`. The
   chat prototype hardcoded this to `0` — the real build should use the actual inference.
4. **Golden pennies fill before copper pennies, always.** If a user-adjustable "total enrichment
   pennies" control exists, the engine (not the UI) should allocate the first 8 pennies to golden
   and anything beyond that to copper — never let a user set golden and copper independently, since
   invalid combinations (copper positive while golden isn't maxed) aren't physically possible.
5. **Use rounding exactly as specified** in the `App rules` tab (most awards round to whole
   dollars at specific steps) — the Verification tab's tight tolerances assume this.

**Gaps that were acceptable in the 35-variable chat prototype but must be complete here:**
- CCMR needs all three graduate categories (economically disadvantaged, non-disadvantaged, special
  education) — the prototype only modeled one, which is why its CCMR figure ran far below reality.
- Dyslexia needs both PIC 37 (non-SpEd) and PIC 43 (within-SpEd) counts, not just PIC 37.
- Special Education needs all 9 instructional arrangements plus Non-Public Contracts, Mainstream,
  and Extended Year — not just the 5 arrangements the prototype demoed.
- Tier One's total needs to include Subchapter D (Transportation, NIFA, Dropout Recovery, Tuition,
  Assessment/Certification reimbursement) — the prototype omitted all of these.
- ASF should use the district's real prior-year ADA where available, not current-year ADA as a stand-in.

---

## 5. The funding visualization — one stacked bar, settled after several rounds of iteration

**What it shows:** total real money coming into the district (gross revenue), stacked by segment:
Regular Program + Size Adjustment, Special Education, Dyslexia, Bilingual, Gifted & Talented,
CCMR, School Safety, **Tier Two** (as its own segment — this is new, the prototype didn't surface
Tier Two at all), and **Federal** (as its own segment, the direct observed value from §3).

**Deliberately excluded: Recapture.** The bar's scope is gross incoming revenue only — recapture
is an outflow, not revenue, so it never belongs in this chart at all, not even as an annotation.
(We went through a longer design process that considered a second chart or a waterfall for this;
the final answer is simpler than any of those — recapture just isn't part of what this bar is
showing, full stop.)

**Comparison mechanism:** baseline bar always shown. A second, identically-structured stacked bar
appears next to it the moment any input or weight differs from the district's real baseline values.

**Hover tooltips, on every segment of both bars:** percent of that bar's own total, plus the
dollar amount. On the **modified bar specifically**, also show the shift from baseline — e.g.
"Bilingual: 2.1% of total (up from 1.8% at baseline)." This is a genuinely different signal from
the existing side-report table: a category's dollars can rise while its *share* of the total still
falls, if other categories grew faster — this is the only place in the tool that surfaces that.

---

## 6. The bug in the prototype — fix in the port, don't carry it forward

Sliders were given fixed literal bounds (e.g., `min:0.5, max:2`) intended as multipliers, but the
multiplication was never actually applied — so a district with real ADA in the thousands got a
slider whose literal range topped out at 2. **Every input slider's bounds must be computed
relative to the loaded district's own baseline value**, recalculated fresh each time a different
district is selected — never a fixed literal range.

**Refined ADA specifically** should not be a raw-number slider at all: represent it as **percent
of Enrollment (attendance rate)**, 0–100%, starting at the district's real attendance rate. This
makes it structurally impossible to set ADA above Enrollment (which can't happen in reality) and
matches the Enrollment × AttendanceRate relationship the whole project has used from the start.

**Sliders should not default to their maximum position.** Center them on the district's real
baseline value so a user can move in either direction (more or less), not just downward.

---

## 7. UI requirements, settled through iteration — build these in from the start

- **Weight/formula-parameter sliders are paired directly under their corresponding input slider**,
  inside the same variable card — not listed as separate, disconnected rows. Label this control
  something like "Change the funding formula!" and give it a visually distinct treatment (color)
  from the population-input slider above it, so "this is about the district" and "this is about
  the law" stay spatially and visually separate within one card.
- **Remove the "SOF ##" numbering** from group headers in the left panel — purely internal
  bookkeeping, not useful to a user.
- **Rewrite every info-box description in plain language.** No unexplained jargon — e.g., don't
  say "funding cap" and assume that's self-explanatory; say what happens in practice: "even if more
  students qualify, the district can only count up to 5% of its students toward this funding."
  Apply this standard to all 178 variables' descriptions, not just the ones already flagged.
- **Move the variable code (e.g., `CCMR_ED`) into the info popup only** — don't show it inline
  next to the plain-language label in the main list.
- **Info popup structure, in this order:** plain-language description first, then "Equation:"
  with the formula, then the TEC statute citation. This was explicit and should stay fixed.
- **District dropdown includes all 1,019 districts**, not the 3-district prototype sample.

---

## 8. Suggested build order

1. Build the data pipeline (`districts.json`) and spot-check a handful of districts' values
   against `outputs_dpe` directly, the same way the chat session validated Eanes.
2. Port the full 178-variable formula engine; run it against every district and compare to the
   `Verification` tab's tolerances before moving on — don't build the UI on top of an unverified engine.
3. Add Federal funding as a direct per-district value (no formula) once the formula engine passes.
4. Build the UI: slider-bounds-relative-to-baseline fix, weight-slider pairing, plain-language info
   boxes, the stacked bar with Tier Two and Federal segments, hover tooltips.
5. Wire in the district dropdown for all 1,019 districts last, once everything above is confirmed
   correct on the original 3 sample districts.
