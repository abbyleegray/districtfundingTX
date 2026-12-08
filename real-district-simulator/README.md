# Texas M&O Funding Simulator — Real Districts

A standalone, build-step-free app (plain HTML/CSS/JS — open `index.html` in a browser, or
serve the folder statically) that reproduces the Texas Foundation School Program's M&O
formula for any of the state's 1,019 traditional ISDs using real SY2024-25 data, and lets
you drag sliders to see how a change to a district's population counts — or to the funding
formula's own weights — would change its revenue.

This is a sibling to `../` (the synthetic-hypothetical-district Vite/React app), not a
replacement — see `docs/source-data/CLAUDE_CODE_HANDOFF.md` for why this one is deliberately
a separate, simpler stack. The two use different SY constants (this one is pre-HB2 2024-25
figures; the other models current/2025-26 law) and should not be reconciled against each other.

## Running it

No build step. Either:
- Open `index.html` directly in a browser, or
- Serve the folder statically (`python3 -m http.server 8080` from this directory, or any
  static file server) — needed if your browser blocks `fetch()` of local JSON over `file://`.

## Files

- `index.html`, `styles.css`, `ui.js` — the app
- `formula-engine.js` — the pure formula engine (`calculateDistrict(d, weights, opts)`),
  no DOM dependency, usable from Node for testing
- `data/districts.json` — the 1,019-district dataset (leaf inputs the engine needs, plus a
  handful of real TEA-reported reference fields used only to verify the engine)
- `data/var-guide.json` — plain-language description + equation + statute link for every
  one of the 178 SOF-guide variables, used by the UI's info popups
- `scripts/` — the data pipeline that produces the two files above from the source
  spreadsheets in `../docs/source-data/` (`extract.py` → `extract_slim.py` →
  `build_var_guide.py`, in that order)

## Formula engine — what's real-data-driven vs. inferred

Every leaf value is this district's real SY2024-25 number (the guide's "(est: FIELD)"
notation describes an abandoned regression-prediction approach — for this historical-
reproduction build, every such leaf is simply the named field's real value). Two flags
aren't in the source data at all and are inferred from which assumption reproduces the
district's own reported numbers, not guessed at:

- `EXTRA_SMALL` (an eligibility flag for a slightly higher small-district rate) — resolved
  per-district by checking which rate reproduces the reported Small/Mid-Size allotment.
- `BORDER_K4` (a sparsity-floor eligibility flag for K-4 border districts) — only matters
  for one district in the whole dataset (Texhoma ISD, a real Texas–Oklahoma border
  arrangement), resolved the same way.

Both are frozen at whatever the real baseline implies when you load a district, so moving
a what-if slider can't flip an eligibility flag that was never actually in question.

## Validation

Verified against every arithmetic check in `GUIDEforVARs.xlsx`'s "Verification" tab across
all 1,019 districts (0 outside tolerance on every one: REG, SM, SPED, DYS, SCE, BIL, CTE,
EARLY, GT, CCMR, SAFETY, and the Basic Allotment itself), plus the three districts the
original prototype demoed (Eanes, Rankin, Houston ISD) load with exactly the same baseline
figures the prototype hardcoded.

## Known prototype bugs fixed here

- Slider bounds are computed relative to each loaded district's own baseline value, not a
  fixed literal range (the prototype's bounds were calibrated to a mid-size district and
  were nonsensical for Houston ISD's six-figure ADA).
- Refined ADA is represented as an attendance-rate percentage of enrollment (0–100%), not
  a raw ADA slider, so it's structurally impossible to set ADA above enrollment.
- Sliders start centered on the district's real baseline, not at the slider's maximum.
