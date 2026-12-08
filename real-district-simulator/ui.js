// UI for the real-district Texas M&O Funding Simulator.
// Loads data/districts.json (1,019 real districts) and data/var-guide.json (plain-language
// descriptions + equations + statute links for every SOF-guide variable), then renders:
// grouped input cards (population/count sliders, each paired with its own "change the
// funding formula" weight slider where one applies), a baseline-vs-modified stacked bar,
// and a what-changed report table.

let DISTRICTS = {};
let VAR_GUIDE = {};
let DISTRICT_LIST = [];

let currentDistrictId = null;
let baselineInputs = null; // pristine district record, never mutated
let currentInputs = null; // working copy, mutated by population/count sliders
let currentWeights = {}; // only overridden keys; merged over DEFAULT_WEIGHTS in the engine
let baselineExtraSmall = false;
let baselineBorderK4 = false;
let attendanceRatePct = 95; // UI state for the A slider, expressed as % of N (fixes the prototype's ADA-as-raw-number bug

const SEGMENT_COLORS = {
  'Regular Program + Size': '#1A2B45',
  'Special Education': '#8C2F39',
  'Dyslexia': '#B8902E',
  'Compensatory Ed': '#4C6B52',
  'Bilingual / ESL': '#5B7B9A',
  'CTE': '#7A5C8E',
  'Early Education': '#C97A3D',
  'Gifted & Talented': '#6E8F6B',
  'CCMR Outcomes': '#9A6B9A',
  'School Safety': '#B06A3E',
  'Other Tier One': '#8A8F99',
  'Tier Two': '#2E5C8A',
  'ASF': '#4E8F8C',
  'Other Programs': '#A35D3A',
  'Federal': '#2F6B3A',
};
const SEGMENTS_ORDER = Object.keys(SEGMENT_COLORS);

function segmentsFromResult(r) {
  return {
    'Regular Program + Size': r.REG + r.SM,
    'Special Education': r.SPED,
    'Dyslexia': r.DYS,
    'Compensatory Ed': r.SCE,
    'Bilingual / ESL': r.BIL,
    'CTE': r.CTE,
    'Early Education': r.PEG + r.EARLY,
    'Gifted & Talented': r.GT,
    'CCMR Outcomes': r.CCMR,
    'School Safety': r.SAFETY,
    'Other Tier One': r.GROW + r.TIA + r.MENTOR + r.RPEP + r.TRAN + r.NIFA + r.DROP_RES + r.TUITION + r.ASSESS + r.CERT,
    'Tier Two': r.S2,
    'ASF': r.ASF,
    'Other Programs': r.O,
    'Federal': r.FEDERAL,
  };
}

function grossTotal(segments) {
  return Object.values(segments).reduce((a, b) => a + b, 0);
}

// ---------- Variable config: group -> list of { code, dataKey, weightKey, weightLabel, max } ----------
// `max` is a multiplier applied to baseline for slider bounds (handoff §6 fix: bounds are
// always relative to the loaded district's own baseline, recomputed on every district switch).
const GROUPS = [
  {
    title: 'Special Education',
    vars: [
      { code: 'SP_HOME', dataKey: 'SP_HOME', weightKey: 'w_SP_HOME' },
      { code: 'SP_HOSP', dataKey: 'SP_HOSP', weightKey: 'w_SP_HOSP' },
      { code: 'SP_SPEECH', dataKey: 'SP_SPEECH', weightKey: 'w_SP_SPEECH' },
      { code: 'SP_RESOURCE', dataKey: 'SP_RESOURCE', weightKey: 'w_SP_RESOURCE' },
      { code: 'SP_SELF', dataKey: 'SP_SELF', weightKey: 'w_SP_SELF' },
      { code: 'SP_OFF', dataKey: 'SP_OFF', weightKey: 'w_SP_OFF' },
      { code: 'SP_VAC', dataKey: 'SP_VAC', weightKey: 'w_SP_VAC' },
      { code: 'SP_STATE', dataKey: 'SP_STATE', weightKey: 'w_SP_STATE' },
      { code: 'SP_RES', dataKey: 'SP_RES', weightKey: 'w_SP_RES' },
      { code: 'SP_NONPUB', dataKey: 'SP_NONPUB', weightKey: 'w_SP_NONPUB', note: 'ADA-based, additive only — not subtracted from regular-program ADA.' },
      { code: 'SP_MAIN', dataKey: 'SP_MAIN', weightKey: 'w_SP_MAIN', note: 'ADA-based, additive only — not subtracted from regular-program ADA.' },
      { code: 'SP_ESY_W', dataKey: 'SP_ESY_W', weightKey: 'w_ESY' },
    ],
    outputs: [
      { code: 'SP_FTE', get: (r) => r.SP_FTE, fmt: fmtPlain },
      { code: 'SP_GROSS', get: (r) => r.SP_GROSS, fmt: fmtDollar },
      { code: 'ECI', get: (r) => r.ECI, fmt: fmtDollar },
      { code: 'SPED', label: 'Special education allotment (final)', get: (r) => r.SPED, fmt: fmtDollar },
    ],
  },
  {
    title: 'CTE (Career & Technical Education)',
    vars: [
      { code: 'CT1', dataKey: 'CT1', weightKey: 'w_CT1' },
      { code: 'CT2', dataKey: 'CT2', weightKey: 'w_CT2' },
      { code: 'CT3', dataKey: 'CT3', weightKey: 'w_CT3' },
      { code: 'PTECH', dataKey: 'PTECH', weightKey: 'w_PTECH' },
      { code: 'NEWTECH', dataKey: 'NEWTECH', weightKey: 'w_NEWTECH' },
    ],
    outputs: [
      { code: 'CT_FTE', get: (r) => r.CT_FTE, fmt: fmtPlain },
      { code: 'CTE', label: 'CTE allotment (final)', get: (r) => r.CTE, fmt: fmtDollar },
    ],
  },
  {
    title: 'Dyslexia',
    vars: [
      { code: 'DYS37', dataKey: 'DYS37', weightKey: 'w_DYS37' },
      { code: 'DYS43', dataKey: 'DYS43', weightKey: 'w_DYS43' },
    ],
    outputs: [{ code: 'DYS', label: 'Dyslexia allotment (final)', get: (r) => r.DYS, fmt: fmtDollar }],
  },
  {
    title: 'Compensatory Education',
    vars: [
      { code: 'COMP1', dataKey: 'COMP1', weightKey: 'w_SCE1' },
      { code: 'COMP2', dataKey: 'COMP2', weightKey: 'w_SCE2' },
      { code: 'COMP3', dataKey: 'COMP3', weightKey: 'w_SCE3' },
      { code: 'COMP4', dataKey: 'COMP4', weightKey: 'w_SCE4' },
      { code: 'COMP5', dataKey: 'COMP5', weightKey: 'w_SCE5' },
      { code: 'PREG', dataKey: 'PREG', weightKey: 'w_PREG' },
      { code: 'SCE_RES', dataKey: 'SCE_RES', weightKey: 'w_SCE_RES' },
    ],
    outputs: [
      { code: 'SCE_POV', get: (r) => r.SCE_POV, fmt: fmtDollar },
      { code: 'SCE', label: 'Compensatory education allotment (final)', get: (r) => r.SCE, fmt: fmtDollar },
    ],
  },
  {
    title: 'Bilingual / English as a Second Language',
    vars: [
      { code: 'BIL1', dataKey: 'BIL1', weightKey: 'w_BIL1' },
      { code: 'BIL2', dataKey: 'BIL2', weightKey: 'w_BIL2' },
      { code: 'BIL3', dataKey: 'BIL3', weightKey: 'w_BIL3' },
    ],
    outputs: [{ code: 'BIL', label: 'Bilingual/ESL allotment (final)', get: (r) => r.BIL, fmt: fmtDollar }],
  },
  {
    title: 'Public Education Grant & Early Education',
    vars: [
      { code: 'PEG_ADA', dataKey: 'PEG_ADA', weightKey: 'w_PEG' },
      { code: 'K3_TARGET', dataKey: 'K3_TARGET', weightKey: 'w_EARLY' },
    ],
    outputs: [
      { code: 'PEG', label: 'Public Education Grant allotment', get: (r) => r.PEG, fmt: fmtDollar },
      { code: 'EARLY', label: 'Early education allotment', get: (r) => r.EARLY, fmt: fmtDollar },
    ],
  },
  {
    title: 'Gifted & Talented',
    vars: [
      { code: 'GT_N', dataKey: 'GT_N', weightKey: 'w_GT' },
    ],
    outputs: [
      { code: 'GT_CAP', get: (r) => r.GT_CAP, fmt: fmtDollar },
      { code: 'GT_PRORATED', get: (r) => r.GT_PRORATED, fmt: fmtDollar },
      { code: 'GT_SET', get: (r) => r.GT_SET, fmt: fmtDollar },
      { code: 'GT', label: 'Gifted & talented allotment (final)', get: (r) => r.GT, fmt: fmtDollar },
    ],
  },
  {
    title: 'College, Career, or Military Readiness (CCMR) Outcomes',
    vars: [
      { code: 'CCMR_ED', dataKey: 'CCMR_ED', weightKey: 'rate_CCMR_ED' },
      { code: 'CCMR_NON', dataKey: 'CCMR_NON', weightKey: 'rate_CCMR_NON' },
      { code: 'CCMR_SP', dataKey: 'CCMR_SP', weightKey: 'rate_CCMR_SP' },
    ],
    outputs: [{ code: 'CCMR', label: 'CCMR outcomes bonus (final)', get: (r) => r.CCMR, fmt: fmtDollar }],
  },
  {
    title: 'Rural Pathway Excellence Partnership (R-PEP)',
    vars: [
      { code: 'RP_ED', dataKey: 'RP_ED', weightKey: 'w_RP_ED' },
      { code: 'RP_NON', dataKey: 'RP_NON', weightKey: 'w_RP_NON' },
    ],
    outputs: [
      { code: 'RP_BONUS', get: (r) => r.RP_BONUS, fmt: fmtDollar },
      { code: 'RPEP', label: 'R-PEP allotment (final)', get: (r) => r.RPEP, fmt: fmtDollar },
    ],
  },
  {
    title: 'Teacher Incentive Allotment (TIA)',
    vars: [
      { code: 'TIA_M_N', dataKey: 'TIA_M_N', weightKey: 'TIA_M_RATE', weightLabel: 'Master rate ($/teacher, this district)', weightIsDistrictField: true },
      { code: 'TIA_E_N', dataKey: 'TIA_E_N', weightKey: 'TIA_E_RATE', weightLabel: 'Exemplary rate ($/teacher, this district)', weightIsDistrictField: true },
      { code: 'TIA_R_N', dataKey: 'TIA_R_N', weightKey: 'TIA_R_RATE', weightLabel: 'Recognized rate ($/teacher, this district)', weightIsDistrictField: true },
      { code: 'TIA_FEE', dataKey: 'TIA_FEE', dollar: true },
    ],
    outputs: [{ code: 'TIA', label: 'TIA allotment (final)', get: (r) => r.TIA, fmt: fmtDollar }],
  },
  {
    title: 'School Safety',
    vars: [
      { code: 'SAFE_ADA', dataKey: 'SAFE_ADA', weightKey: 'rate_SAFETY_ADA' },
      { code: 'CAMPUSES', dataKey: 'CAMPUSES', weightKey: 'rate_SAFETY_CAMPUS' },
    ],
    outputs: [{ code: 'SAFETY', label: 'School safety allotment (final)', get: (r) => r.SAFETY, fmt: fmtDollar }],
  },
  {
    title: 'Dropout Recovery, Residential Placement & Facilities',
    vars: [
      { code: 'DROP_ADA', dataKey: 'DROP_ADA', weightKey: 'rate_DROP' },
      { code: 'RES_ADA', dataKey: 'RES_ADA', weightKey: 'rate_RES' },
      { code: 'NIFA', dataKey: 'NIFA', dollar: true },
      { code: 'TUITION', dataKey: 'TUITION', dollar: true },
      { code: 'ASSESS', dataKey: 'ASSESS', dollar: true },
      { code: 'CERT', dataKey: 'CERT', dollar: true },
    ],
    outputs: [{ code: 'DROP_RES', label: 'Dropout recovery & residential placement allotment (final)', get: (r) => r.DROP_RES, fmt: fmtDollar }],
  },
  {
    title: 'Transportation & Fast Growth',
    vars: [
      { code: 'TRAN_REG', dataKey: 'TRAN_REG', dollar: true },
      { code: 'TRAN_PRIV', dataKey: 'TRAN_PRIV', dollar: true },
      { code: 'TRAN_SP', dataKey: 'TRAN_SP', dollar: true },
      { code: 'TRAN_CT', dataKey: 'TRAN_CT', dollar: true },
      { code: 'GROW', dataKey: 'GROW', dollar: true },
      { code: 'MENTOR', dataKey: 'MENTOR', dollar: true },
    ],
    outputs: [{ code: 'TRAN', label: 'Transportation allotment (final)', get: (r) => r.TRAN, fmt: fmtDollar }],
  },
  {
    title: 'Available School Fund (ASF)',
    vars: [{ code: 'ASF_ADA', dataKey: 'ASF_ADA', weightKey: 'ASF_RATE' }],
    outputs: [{ code: 'ASF', label: 'ASF distribution (final)', get: (r) => r.ASF, fmt: fmtDollar }],
  },
  {
    title: 'Property Value & Tax Rate',
    vars: [
      { code: 'V', dataKey: 'V', dollar: true, maxMult: 3 },
      { code: 't', dataKey: 't', rate: true, max: 1.2 },
      { code: 'tr', dataKey: 'tr', rate: true, max: 1.2 },
      { code: 'mcr', dataKey: 'mcr', rate: true, max: 1.2 },
      { code: 'L_RAW', dataKey: 'L_RAW', dollar: true, maxMult: 3 },
      { code: 'LEASE_LOCAL', dataKey: 'LEASE_LOCAL', dollar: true },
      { code: 'TIF_LOCAL', dataKey: 'TIF_LOCAL', dollar: true },
      { code: 'REFUND', dataKey: 'REFUND', dollar: true },
    ],
    outputs: [
      { code: 'L', label: 'Total local M&O collections (adjusted)', get: (r) => r.L, fmt: fmtDollar },
      { code: 'C1', label: 'Tier One local collections', get: (r) => r.C1, fmt: fmtDollar },
      { code: 'F', label: 'Local fund assignment (Tier One)', get: (r) => r.F, fmt: fmtDollar },
      { code: 'S1', label: 'Tier One state aid', get: (r) => r.S1, fmt: fmtDollar },
      { code: 'g_rate', label: 'Golden-penny rate', get: (r) => r.g_rate, fmt: fmtRate },
      { code: 'c_rate', label: 'Copper-penny rate', get: (r) => r.c_rate, fmt: fmtRate },
      { code: 'Cg', label: 'Golden-penny local collections', get: (r) => r.Cg, fmt: fmtDollar },
      { code: 'Eg', label: 'Golden-penny guaranteed entitlement', get: (r) => r.Eg, fmt: fmtDollar },
      { code: 'Sg', label: 'Golden-penny state aid', get: (r) => r.Sg, fmt: fmtDollar },
      { code: 'Cc', label: 'Copper-penny local collections', get: (r) => r.Cc, fmt: fmtDollar },
      { code: 'Ec', label: 'Copper-penny guaranteed entitlement', get: (r) => r.Ec, fmt: fmtDollar },
      { code: 'Sc', label: 'Copper-penny state aid', get: (r) => r.Sc, fmt: fmtDollar },
      { code: 'S2', label: 'Tier Two state aid (final, golden + copper)', get: (r) => r.S2, fmt: fmtDollar },
    ],
  },
  {
    title: 'Other State Aid Programs',
    vars: [
      { code: 'CH313', dataKey: 'CH313', dollar: true },
      { code: 'TIF_AID', dataKey: 'TIF_AID', dollar: true },
      { code: 'TSBVI', dataKey: 'TSBVI', dollar: true },
      { code: 'TSD', dataKey: 'TSD', dollar: true },
      { code: 'PARTNER', dataKey: 'PARTNER', dollar: true },
      { code: 'HOM_CEIL', dataKey: 'HOM_CEIL', dollar: true },
      { code: 'HOM_EXEMPT', dataKey: 'HOM_EXEMPT', dollar: true },
      { code: 'COMP_AID', dataKey: 'COMP_AID', dollar: true },
      { code: 'UIL_N', dataKey: 'UIL_N' },
      { code: 'TXFIRST', dataKey: 'TXFIRST', dollar: true },
    ],
    outputs: [
      { code: 'REFUND_AID', get: (r) => r.REFUND_AID, fmt: fmtDollar },
      { code: 'SAIM', get: (r) => r.SAIM, fmt: fmtDollar },
      { code: 'OER', get: (r) => r.OER, fmt: fmtDollar },
      { code: 'OER_N', get: (r) => r.OER_N, fmt: fmtPlain },
      { code: 'UIL', get: (r) => r.UIL, fmt: fmtDollar },
      { code: 'ATTEND_SOLD', get: (r) => r.ATTEND_SOLD, fmt: fmtDollar },
      { code: 'TSBVI_COMP', get: (r) => r.TSBVI_COMP, fmt: fmtDollar },
      { code: 'TSD_COMP', get: (r) => r.TSD_COMP, fmt: fmtDollar },
      { code: 'OTHER_ADJ', get: (r) => r.OTHER_ADJ, fmt: fmtDollar },
      { code: 'O', label: 'Other Programs total (final)', get: (r) => r.O, fmt: fmtDollar },
    ],
  },
  {
    title: 'Recapture (Robin Hood)',
    vars: [],
    outputs: [
      { code: 'R1', get: (r) => r.R1, fmt: fmtDollar },
      { code: 'R2', get: (r) => r.R2, fmt: fmtDollar },
      { code: 'CAD_CREDIT', get: (r) => r.CAD_CREDIT, fmt: fmtDollar },
      { code: 'CREDRECAP', get: (_r, inputs) => inputs.CREDRECAP ?? 0, fmt: fmtDollar },
      { code: 'R', label: 'Recapture owed (final)', get: (r) => r.R, fmt: fmtDollar },
    ],
  },
  {
    title: 'Bottom-Line Totals',
    vars: [],
    outputs: [
      { code: 'FSP_OPS', get: (r) => r.FSP_OPS, fmt: fmtDollar },
      { code: 'IMTF', get: (r) => r.IMTF, fmt: fmtDollar },
      { code: 'FSF', get: (r) => r.FSF, fmt: fmtDollar },
      { code: 'ASF_FUND', get: (r) => r.ASF_FUND, fmt: fmtDollar },
      { code: 'STATE_MO', get: (r) => r.STATE_MO, fmt: fmtDollar },
      { code: 'REV_MO', label: 'Total gross M&O revenue (state + local, final)', get: (r) => r.REV_MO, fmt: fmtDollar },
      { code: 'REV_CORE', get: (r) => r.REV_CORE, fmt: fmtDollar },
      { code: 'REV_PER_STUDENT', get: (r) => r.REV_PER_STUDENT, fmt: fmtDollar },
      { code: 'FEDERAL', get: (_r, inputs) => inputs.FEDERAL ?? 0, fmt: fmtDollar },
      { code: 'REV_WITH_FEDERAL', label: 'Total resources including federal funds', get: (r) => r.REV_WITH_FEDERAL, fmt: fmtDollar },
    ],
  },
];

// Inserted first so the base-allotment/sparsity mechanics that every later program group
// depends on (b_adj, REG/SM, B, T1, W) are explained before those groups reference them.
GROUPS.unshift({
  title: 'Tier One Formula Mechanics',
  vars: [],
  outputs: [
    { code: 'r', get: (r) => r.r, fmt: fmtPlain },
    { code: 'A_PREV', get: (_r, inputs) => inputs.A_PREV ?? 0, fmt: fmtPlain },
    { code: 'DIST30', get: (_r, inputs) => fmtBool(inputs.DIST30), fmt: (v) => v },
    { code: 'SPARSE_FLOOR', get: (r) => r.SPARSE_FLOOR, fmt: fmtPlain },
    { code: 'r_pay', get: (r) => r.r_pay, fmt: fmtPlain },
    { code: 'EXTRA_SMALL', get: (r) => fmtBool(r.EXTRA_SMALL), fmt: (v) => v },
    { code: 'BORDER_K4', get: (r) => fmtBool(r.BORDER_K4), fmt: (v) => v },
    { code: 'b', label: 'Basic allotment (as adjusted for this district)', get: (r) => r.b, fmt: fmtDollar },
    { code: 's_small', get: (r) => r.s_small, fmt: fmtDollar },
    { code: 'K12', get: (r) => fmtBool(r.K12), fmt: (v) => v },
    { code: 's_mid', get: (r) => r.s_mid, fmt: fmtDollar },
    { code: 's', label: 'Size addition (selected)', get: (r) => r.s, fmt: fmtDollar },
    { code: 'b_adj', get: (r) => r.b_adj, fmt: fmtDollar },
    { code: 'REG', label: 'Regular program allotment', get: (r) => r.REG, fmt: fmtDollar },
    { code: 'SM', label: 'Small/mid-size allotment', get: (r) => r.SM, fmt: fmtDollar },
    { code: 'B', label: 'Tier One program subtotal', get: (r) => r.B, fmt: fmtDollar },
    { code: 'T1', label: 'Tier One total cost', get: (r) => r.T1, fmt: fmtDollar },
    { code: 'W', get: (r) => r.W, fmt: fmtPlain },
  ],
});

function fmtMoney(v) {
  return '$' + Math.round(v).toLocaleString('en-US');
}
function fmtNum(v, dec) {
  return Number(v).toLocaleString('en-US', { maximumFractionDigits: dec === undefined ? 2 : dec });
}

function computeResult(inputs, weights, opts) {
  return calculateDistrict(inputs, weights, opts);
}

async function loadData() {
  const [districtsResp, guideResp] = await Promise.all([fetch('data/districts.json'), fetch('data/var-guide.json')]);
  DISTRICTS = await districtsResp.json();
  VAR_GUIDE = await guideResp.json();
  DISTRICT_LIST = Object.values(DISTRICTS)
    .map((d) => ({ id: d.id, name: d.name }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

function loadDistrict(id) {
  currentDistrictId = id;
  const raw = DISTRICTS[id];
  baselineInputs = { ...raw };
  currentInputs = { ...raw };
  currentWeights = {};
  attendanceRatePct = raw.N > 0 ? round1((raw.A / raw.N) * 100) : 95;

  // Resolve EXTRA_SMALL / BORDER_K4 once at the real baseline and freeze them for this
  // session — they're inferred from how this district's reported numbers actually came
  // out, not from a slider, so they shouldn't flip just because a what-if slider moves A.
  const baselineResult = calculateDistrict(baselineInputs, {});
  baselineExtraSmall = baselineResult.EXTRA_SMALL;
  baselineBorderK4 = baselineResult.BORDER_K4;

  renderGroups();
  renderAll();
}

function round1(x) {
  return Math.round(x * 10) / 10;
}

function isChanged() {
  if (attendanceRatePct !== round1((baselineInputs.A / baselineInputs.N) * 100)) return true;
  for (const key in currentInputs) {
    if (currentInputs[key] !== baselineInputs[key]) return true;
  }
  return Object.keys(currentWeights).length > 0;
}

function currentOpts() {
  return { extraSmall: baselineExtraSmall, borderK4: baselineBorderK4 };
}

// ---------- Rendering: left panel (district picker + grouped cards) ----------
function renderDistrictPicker() {
  const picker = document.getElementById('districtPicker');
  picker.innerHTML = '';
  for (const { id, name } of DISTRICT_LIST) {
    const opt = document.createElement('option');
    opt.value = id;
    opt.textContent = name;
    picker.appendChild(opt);
  }
  picker.value = currentDistrictId;
  picker.onchange = () => loadDistrict(picker.value);
}

function renderDistrictMeta() {
  const el = document.getElementById('districtMeta');
  const d = baselineInputs;
  el.innerHTML = `Enrollment ${fmtNum(d.N, 0)} &middot; Refined ADA ${fmtNum(d.A, 1)} &middot; ${d.CAMPUSES} campuses &middot; Property value ${fmtMoney(d.V)}`;
}

function sliderBounds(baselineValue, maxMult) {
  const base = Math.max(Math.abs(baselineValue), 1);
  const max = base * (maxMult ?? 3);
  return { min: 0, max, step: max / 400 };
}

function renderGroups() {
  const host = document.getElementById('groupsHost');
  host.innerHTML = '';
  READONLY_UPDATERS = [];

  // District basics card: attendance rate (fixes the "A as raw-number slider" bug) + enrollment
  const basics = document.createElement('div');
  basics.className = 'group open';
  basics.innerHTML = `<div class="group-head"><h2>District Basics</h2><span class="chevron">&#9656;</span></div><div class="group-body"></div>`;
  basics.querySelector('.group-head').onclick = () => basics.classList.toggle('open');
  const basicsBody = basics.querySelector('.group-body');
  basicsBody.appendChild(
    attendanceRow('A', 'Refined average daily attendance (ADA)', () => attendanceRatePct, (v) => {
      attendanceRatePct = v;
      currentInputs.A = currentInputs.N * (v / 100);
      renderAll();
    }),
  );
  basicsBody.appendChild(
    numberRow('N', 'PEIMS enrollment', () => currentInputs.N, sliderBounds(baselineInputs.N, 2), (v) => {
      currentInputs.N = v;
      currentInputs.A = v * (attendanceRatePct / 100);
      renderAll();
    }),
  );
  host.appendChild(basics);

  GROUPS.forEach((grp) => {
    const gDiv = document.createElement('div');
    gDiv.className = 'group';
    gDiv.innerHTML = `<div class="group-head"><h2>${grp.title}</h2><span class="chevron">&#9656;</span></div><div class="group-body"></div>`;
    gDiv.querySelector('.group-head').onclick = () => gDiv.classList.toggle('open');
    const body = gDiv.querySelector('.group-body');
    grp.vars.forEach((v) => body.appendChild(renderVarCard(v)));
    if (grp.outputs && grp.outputs.length) {
      if (grp.vars.length) {
        const divider = document.createElement('div');
        divider.className = 'output-divider';
        divider.textContent = 'How this turns into funding (not adjustable)';
        body.appendChild(divider);
      }
      grp.outputs.forEach((o) => body.appendChild(readonlyRow(o.code, o.label || VAR_GUIDE[o.code]?.name || o.code, o.get, o.fmt)));
    }
    host.appendChild(gDiv);
  });

  updateReadonlyRows();
}

function updateReadonlyRows() {
  const cur = computeResult(currentInputs, currentWeights, currentOpts());
  READONLY_UPDATERS.forEach((fn) => fn(cur, currentInputs));
}

function attendanceRow(code, label, getVal, setVal) {
  const row = document.createElement('div');
  row.className = 'var-row';
  const guide = VAR_GUIDE[code] || {};
  row.innerHTML = `
    <div class="var-row-top">
      <div class="var-label"><button class="info-btn" data-code="${code}">i</button>${label}</div>
      <span class="var-value">${fmtNum(getVal(), 1)}%</span>
    </div>
    <div class="slider-wrap"><input type="range" min="0" max="100" step="0.1" value="${getVal()}"></div>
    <div class="nested-note">A = N &times; attendance rate. Represented as % of enrollment, not a raw ADA number, so A can never exceed N.</div>
  `;
  row.querySelector('.info-btn').onclick = () => showInfo(code, guide);
  const input = row.querySelector('input');
  const valLabel = row.querySelector('.var-value');
  input.oninput = () => {
    const v = parseFloat(input.value);
    valLabel.textContent = fmtNum(v, 1) + '%';
    setVal(v);
  };
  return row;
}

// ---------- Read-only rows: formula values that aren't sliders, shown live for teaching ----------
// Registered updaters re-run on every renderAll() so these values track slider changes just
// like the editable rows, without needing their own input control.
let READONLY_UPDATERS = [];

function readonlyRow(code, label, getVal, fmt) {
  const row = document.createElement('div');
  row.className = 'var-row readonly-row';
  const guide = VAR_GUIDE[code] || {};
  row.innerHTML = `
    <div class="var-row-top">
      <div class="var-label"><button class="info-btn" data-code="${code}">i</button>${label}</div>
      <span class="var-value"></span>
    </div>
  `;
  row.querySelector('.info-btn').onclick = () => showInfo(code, guide);
  const valLabel = row.querySelector('.var-value');
  const update = (cur, inputs) => {
    valLabel.textContent = fmt(getVal(cur, inputs));
  };
  READONLY_UPDATERS.push(update);
  return row;
}

function fmtBool(v) {
  return v ? 'Yes' : 'No';
}
function fmtDollar(v) {
  return fmtMoney(v);
}
function fmtPlain(v) {
  return fmtNum(v, 2);
}
function fmtRate(v) {
  return Number(v).toFixed(4);
}

function numberRow(code, label, getVal, bounds, setVal, opts = {}) {
  const row = document.createElement('div');
  row.className = 'var-row';
  const guide = VAR_GUIDE[code] || {};
  const baseline = opts.baseline ?? getVal();
  row.innerHTML = `
    <div class="var-row-top">
      <div class="var-label"><button class="info-btn" data-code="${code}">i</button>${opts.label || label}</div>
      <span class="var-value"></span>
    </div>
    <div class="slider-wrap"><input type="range" min="${bounds.min}" max="${bounds.max}" step="${bounds.step}" value="${getVal()}"></div>
  `;
  row.querySelector('.info-btn').onclick = () => showInfo(code, guide);
  const input = row.querySelector('input');
  const valLabel = row.querySelector('.var-value');
  const fmt = opts.dollar ? fmtMoney : opts.rate ? (v) => v.toFixed(4) : (v) => fmtNum(v, 2);
  valLabel.textContent = fmt(getVal());
  input.oninput = () => {
    const v = parseFloat(input.value);
    valLabel.textContent = fmt(v);
    setVal(v);
  };
  return row;
}

function renderVarCard(cfg) {
  const wrap = document.createElement('div');
  wrap.className = 'var-card';
  const guide = VAR_GUIDE[cfg.code] || {};
  const baseline = baselineInputs[cfg.dataKey] ?? 0;
  const bounds = sliderBounds(baseline, cfg.maxMult);
  if (cfg.max) bounds.max = cfg.max;

  wrap.appendChild(
    numberRow(
      cfg.code,
      guide.name || cfg.code,
      () => currentInputs[cfg.dataKey] ?? 0,
      cfg.rate ? { min: 0, max: cfg.max, step: cfg.max / 400 } : bounds,
      (v) => {
        currentInputs[cfg.dataKey] = v;
        renderAll();
      },
      { dollar: cfg.dollar, rate: cfg.rate },
    ),
  );

  if (cfg.weightKey) {
    const weightRow = document.createElement('div');
    weightRow.className = 'weight-row';
    const isDistrictField = cfg.weightIsDistrictField;
    const getW = () => (isDistrictField ? currentInputs[cfg.weightKey] : currentWeights[cfg.weightKey] ?? DEFAULT_WEIGHTS[cfg.weightKey]);
    const baseW = isDistrictField ? baselineInputs[cfg.weightKey] : DEFAULT_WEIGHTS[cfg.weightKey];
    const wBounds = sliderBounds(baseW, 3);
    weightRow.innerHTML = `
      <div class="weight-label">${cfg.weightLabel || 'Change the funding formula!'} <span class="weight-code">${cfg.weightKey}</span></div>
      <div class="slider-wrap weight-slider"><input type="range" min="${wBounds.min}" max="${wBounds.max}" step="${wBounds.step}" value="${getW()}"></div>
      <span class="var-value weight-value">${fmtNum(getW(), 4)}</span>
    `;
    const input = weightRow.querySelector('input');
    const label = weightRow.querySelector('.weight-value');
    input.oninput = () => {
      const v = parseFloat(input.value);
      label.textContent = fmtNum(v, 4);
      if (isDistrictField) currentInputs[cfg.weightKey] = v;
      else currentWeights[cfg.weightKey] = v;
      renderAll();
    };
    wrap.appendChild(weightRow);
  }

  return wrap;
}

// ---------- Info popups ----------
function showInfo(code, guide) {
  const box = document.getElementById('infoboxContent');
  const statuteHtml = linkifyStatute(guide.statute);
  box.innerHTML = `
    <h3>${guide.name || code} <span class="code-badge">${code}</span></h3>
    <div class="desc">${guide.desc || 'No description available.'}</div>
    <div class="eq-label">Equation</div>
    <div class="eq">${guide.calc || '—'}</div>
    <div class="statute">${statuteHtml}</div>
    <button class="reset-btn closebtn" id="closeInfo">Close</button>
  `;
  document.getElementById('closeInfo').onclick = () => document.getElementById('overlay').classList.remove('show');
  document.getElementById('overlay').classList.add('show');
}

function linkifyStatute(statute) {
  if (!statute) return '';
  return statute.replace(/(https?:\/\/\S+)/g, '<a href="$1" target="_blank" rel="noopener">$1</a>');
}

// ---------- Chart + report ----------
function renderAll() {
  renderDistrictMeta();
  renderChart();
  renderReport();
  updateReadonlyRows();
}

function renderChart() {
  const base = computeResult(baselineInputs, {}, currentOpts());
  const cur = computeResult(currentInputs, currentWeights, currentOpts());
  const changed = isChanged();

  const baseSeg = segmentsFromResult(base);
  const curSeg = segmentsFromResult(cur);
  const baseTotal = grossTotal(baseSeg);
  const curTotal = grossTotal(curSeg);

  const headline = document.getElementById('headline');
  const delta = curTotal - baseTotal;
  headline.innerHTML = `
    <div class="figure">
      <div class="amt ${changed ? 'changed' : ''}">${fmtMoney(changed ? curTotal : baseTotal)}</div>
      <div class="lbl">Total gross M&amp;O revenue (local + state + federal)</div>
      ${changed ? `<div class="delta ${delta >= 0 ? 'up' : 'down'}">${delta >= 0 ? '+' : ''}${fmtMoney(delta)} vs. baseline</div>` : ''}
    </div>
    <div class="figure">
      <div class="amt">${fmtMoney(baseTotal)}</div>
      <div class="lbl">Baseline gross M&amp;O revenue</div>
    </div>
    <div class="figure">
      <div class="amt">${fmtMoney(base.REV_PER_STUDENT)}</div>
      <div class="lbl">Baseline $/enrolled student (state formula only, excludes federal)</div>
    </div>
  `;

  const W = 520, H = 380, barW = 130, gap = 80, top = 20, bottom = 46;
  const maxTotal = Math.max(baseTotal, curTotal) * 1.1;
  const scale = (H - top - bottom) / Math.max(maxTotal, 1);
  const x0 = 70;

  function stackedBar(x, segments, total, labelTop, isBaseline) {
    let y = H - bottom;
    let svg = '';
    SEGMENTS_ORDER.forEach((seg) => {
      const val = Math.max(segments[seg], 0);
      const h = val * scale;
      y -= h;
      const baseVal = baseSeg[seg];
      const pct = total > 0 ? (val / total) * 100 : 0;
      const basePct = baseTotal > 0 ? (baseVal / baseTotal) * 100 : 0;
      const tip = isBaseline
        ? `${seg}: ${fmtMoney(val)} (${pct.toFixed(1)}% of total)`
        : `${seg}: ${fmtMoney(val)} (${pct.toFixed(1)}% of total, vs ${basePct.toFixed(1)}% at baseline)`;
      svg += `<rect x="${x}" y="${y}" width="${barW}" height="${h}" fill="${SEGMENT_COLORS[seg]}"><title>${tip}</title></rect>`;
    });
    svg += `<text x="${x + barW / 2}" y="${y - 10}" text-anchor="middle" font-size="13" font-weight="700" fill="#1A2B45">${fmtMoney(total)}</text>`;
    svg += `<text x="${x + barW / 2}" y="${H - bottom + 18}" text-anchor="middle" font-size="12" fill="#5B6472">${labelTop}</text>`;
    return svg;
  }

  let svg = `<svg viewBox="0 0 ${W} ${H}" width="100%" height="360">`;
  svg += stackedBar(x0, baseSeg, baseTotal, 'Baseline (real district)', true);
  if (changed) svg += stackedBar(x0 + barW + gap, curSeg, curTotal, 'With your changes', false);
  svg += `<line x1="${x0 - 10}" y1="${H - bottom}" x2="${W - 20}" y2="${H - bottom}" stroke="#D8D1BF"></line>`;
  svg += `</svg>`;
  document.getElementById('chartHost').innerHTML = svg;

  const legend = document.getElementById('legendHost');
  legend.innerHTML = SEGMENTS_ORDER.map((s) => `<div class="legend-item"><span class="swatch" style="background:${SEGMENT_COLORS[s]}"></span>${s}</div>`).join('');
}

function renderReport() {
  const base = computeResult(baselineInputs, {}, currentOpts());
  const cur = computeResult(currentInputs, currentWeights, currentOpts());
  const changed = isChanged();
  const tbl = document.getElementById('reportTable');

  if (!changed) {
    tbl.innerHTML = `<tr><td colspan="4" style="text-align:center;color:#5B6472;font-style:italic;border:none;padding:14px;">No changes yet — adjust a slider to see a comparison.</td></tr>`;
    return;
  }

  const baseSeg = segmentsFromResult(base);
  const curSeg = segmentsFromResult(cur);
  let rows = `<tr><th>Funding segment</th><th>Baseline</th><th>With changes</th><th>Change</th></tr>`;
  SEGMENTS_ORDER.forEach((seg) => {
    const b = baseSeg[seg], c = curSeg[seg];
    const diff = c - b;
    if (Math.abs(diff) < 0.5 && b === 0 && c === 0) return;
    const pct = b !== 0 ? (diff / b) * 100 : c !== 0 ? 100 : 0;
    rows += `<tr><td>${seg}</td><td>${fmtMoney(b)}</td><td>${fmtMoney(c)}</td>
      <td class="${diff >= 0 ? 'pos' : 'neg'}">${diff >= 0 ? '+' : ''}${fmtMoney(diff)} (${diff >= 0 ? '+' : ''}${fmtNum(pct, 1)}%)</td></tr>`;
  });
  const baseTotal = grossTotal(baseSeg), curTotal = grossTotal(curSeg);
  const diffTotal = curTotal - baseTotal;
  const pctTotal = baseTotal !== 0 ? (diffTotal / baseTotal) * 100 : 0;
  rows += `<tr class="total"><td>Total gross M&amp;O revenue</td><td>${fmtMoney(baseTotal)}</td><td>${fmtMoney(curTotal)}</td>
    <td class="${diffTotal >= 0 ? 'pos' : 'neg'}">${diffTotal >= 0 ? '+' : ''}${fmtMoney(diffTotal)} (${diffTotal >= 0 ? '+' : ''}${fmtNum(pctTotal, 1)}%)</td></tr>`;

  tbl.innerHTML = rows;
}

// ---------- Init ----------
async function init() {
  await loadData();
  const defaultId = DISTRICT_LIST.find((d) => d.name === 'EANES ISD')?.id || DISTRICT_LIST[0].id;
  renderDistrictPicker();
  loadDistrict(defaultId);
  document.getElementById('districtPicker').value = defaultId;

  document.getElementById('resetBtn').onclick = () => loadDistrict(currentDistrictId);
  document.getElementById('overlay').onclick = (e) => {
    if (e.target.id === 'overlay') e.currentTarget.classList.remove('show');
  };
}

init();
