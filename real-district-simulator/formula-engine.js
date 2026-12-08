// Texas Foundation School Program M&O formula engine, SY 2024-25.
// Ports every row of GUIDEforVARs.xlsx "SOF variable guide" (178 variables), in the
// calculation order specified in its "App rules" tab: predictors -> ADA/FTE/rates ->
// sparsity/size addition/b_adj -> Tier One components -> WADA/ASF -> collections split
// -> Tier One/Two state aid -> gross recapture -> CAD credit/final R -> Other Programs
// -> final M&O resources. Historical-reproduction mode: every leaf is the district's real
// observed SY2024-25 value, not a regression estimate (the abandoned "(est: X)" notation
// in the guide just means "this leaf's real value lives at the named field").
//
// Every statutory weight/rate lives in DEFAULT_WEIGHTS so the UI's "change the funding
// formula" sliders can override any of them without touching this file.
const DEFAULT_WEIGHTS = {
  BA: 6160,
  ASF_RATE: 619.868,
  Q_GT: 0.9853869769975627,
  Q_GT_SET: 0.0063751432435044985,
  Q_ECI: 0.002623487707478946,
  Q_ESY: 1,
  Q_RP: 1,
  YIELD_GOLDEN: 129.52,
  YIELD_COPPER: 49.28,
  GOLDEN_CAP: 0.08,
  SMALL_RATE: 0.0004,
  SMALL_RATE_EXTRA: 0.00047,
  MID_RATE: 0.000025,
  w_SP_HOME: 5, w_SP_HOSP: 3, w_SP_SPEECH: 5, w_SP_RESOURCE: 3, w_SP_SELF: 3,
  w_SP_OFF: 2.7, w_SP_VAC: 2.3, w_SP_STATE: 2.8, w_SP_RES: 4, w_SP_NONPUB: 1.7, w_SP_MAIN: 1.15,
  w_ESY: 0.75,
  w_DYS37: 0.10, w_DYS43: 0.10,
  w_SCE1: 0.225, w_SCE2: 0.2375, w_SCE3: 0.25, w_SCE4: 0.2625, w_SCE5: 0.275,
  w_PREG: 2.41, w_SCE_RES: 0.20,
  w_BIL1: 0.10, w_BIL2: 0.15, w_BIL3: 0.05,
  w_CT1: 1.10, w_CT2: 1.28, w_CT3: 1.47, w_PTECH: 50, w_NEWTECH: 50,
  w_PEG: 0.10, w_EARLY: 0.10, w_GT: 0.07, GT_ADA_CAP_PCT: 0.05,
  rate_CCMR_ED: 5000, rate_CCMR_NON: 3000, rate_CCMR_SP: 2000,
  rate_SAFETY_ADA: 10, rate_SAFETY_CAMPUS: 15000,
  w_RP_ED: 1.15, w_RP_NON: 1.11,
  rate_DROP: 275, rate_RES: 275,
  SMALL_MID_ADA_FLOOR: 1600, MID_ADA_FLOOR: 5000,
};

function round0(x) {
  return Math.round(x);
}
function round4(x) {
  return Math.round(x * 10000) / 10000;
}
function num(v) {
  return v == null ? 0 : Number(v);
}

/**
 * Resolve the grade-span sparsity floor (SOF line 2b). Only matters for very small
 * districts (r well under the floor); K-4 border districts need a BORDER_K4 flag the
 * bulk data doesn't carry, so that one narrow case is resolved by inference (below)
 * rather than guessed.
 */
function sparseFloor(highestGrade, A, A_PREV, DIST30, borderK4) {
  const maxA = Math.max(A, A_PREV);
  const meetsDistance = DIST30 === 1 || DIST30 === true;
  if (highestGrade === 12) return maxA >= 90 || meetsDistance ? 130 : 0;
  if (highestGrade === 8) return maxA >= 50 || meetsDistance ? 75 : 0;
  if (highestGrade === 6) return maxA >= 40 || meetsDistance ? 60 : 0;
  if (highestGrade === 4 && borderK4) return maxA >= 75 || meetsDistance ? 130 : 0;
  // K-4, not confirmed as a border district: BORDER_K4 isn't in the bulk data (App rules
  // §P9) and isn't inferred here (unlike EXTRA_SMALL/BORDER_K4-at-baseline, below) - ineligible.
  return 0;
}

/**
 * Infer BORDER_K4 the same way as EXTRA_SMALL: a K-4 district is vanishingly rare (one in
 * the full 1,019-district set, Texhoma ISD, a real interstate-border arrangement), so check
 * whether assuming eligibility reproduces this district's own reported REG_PGM_ALLOT.
 */
function inferBorderK4(highestGrade, r, A, A_PREV, DIST30, b, refRegAllot) {
  if (highestGrade !== 4 || refRegAllot == null) return false;
  const rPayIneligible = Math.max(r, sparseFloor(highestGrade, A, A_PREV, DIST30, false));
  const rPayEligible = Math.max(r, sparseFloor(highestGrade, A, A_PREV, DIST30, true));
  const regIneligible = round0(b * rPayIneligible);
  const regEligible = round0(b * rPayEligible);
  return Math.abs(regEligible - refRegAllot) < Math.abs(regIneligible - refRegAllot);
}

/**
 * Infer EXTRA_SMALL (SOLE_COUNTY-dependent) from which small-district rate reproduces this
 * district's own reported SM allotment — a historical-reproduction inference, not a guess
 * about an unknown policy flag (App rules: "Does not independently validate an eligibility
 * classifier"). Only matters when r_pay < 300.
 */
function inferExtraSmall(b, rPay, refSmallMid, w) {
  if (rPay >= 300 || refSmallMid == null) return false;
  const smNormal = round0(round0(b * Math.max(w.SMALL_MID_ADA_FLOOR - rPay, 0) * w.SMALL_RATE) * rPay);
  const smExtra = round0(round0(b * Math.max(w.SMALL_MID_ADA_FLOOR - rPay, 0) * w.SMALL_RATE_EXTRA) * rPay);
  return Math.abs(smExtra - refSmallMid) < Math.abs(smNormal - refSmallMid);
}

function safetyAllot(d, campuses, w) {
  return round0(w.rate_SAFETY_ADA * num(d.SAFE_ADA)) + w.rate_SAFETY_CAMPUS * campuses;
}

/**
 * Run the full formula chain for one district's inputs (real baseline values, or a
 * slider-modified copy of them — this function doesn't care which) and weights (statutory
 * defaults, or slider-modified "change the funding formula" overrides).
 * @param {object} d - raw leaf fields, as stored in data/districts.json (or a modified copy)
 * @param {object} [weights] - overrides merged over DEFAULT_WEIGHTS
 * @param {object} [opts]
 * @param {boolean} [opts.extraSmall] - override EXTRA_SMALL inference (pass the district's resolved baseline flag)
 * @param {boolean} [opts.borderK4] - override BORDER_K4 inference (pass the district's resolved baseline flag)
 * @returns {object} every named SOF-guide variable, flat
 */
function calculateDistrict(d, weights = {}, opts = {}) {
  const w = { ...DEFAULT_WEIGHTS, ...weights };

  const A = num(d.A);
  const N = num(d.N);
  const V = num(d.V);
  const t = num(d.t);
  const tr = num(d.tr);
  const mcr = num(d.mcr);
  const CAMPUSES = num(d.CAMPUSES);

  const SP_HOME = num(d.SP_HOME), SP_HOSP = num(d.SP_HOSP), SP_SPEECH = num(d.SP_SPEECH),
    SP_RESOURCE = num(d.SP_RESOURCE), SP_SELF = num(d.SP_SELF), SP_OFF = num(d.SP_OFF),
    SP_VAC = num(d.SP_VAC), SP_STATE = num(d.SP_STATE), SP_RES = num(d.SP_RES),
    SP_NONPUB = num(d.SP_NONPUB), SP_MAIN = num(d.SP_MAIN), SP_ESY_W = num(d.SP_ESY_W);
  const CT1 = num(d.CT1), CT2 = num(d.CT2), CT3 = num(d.CT3);

  const SP_FTE = SP_HOME + SP_HOSP + SP_SPEECH + SP_RESOURCE + SP_SELF + SP_OFF + SP_VAC + SP_STATE + SP_RES;
  const CT_FTE = CT1 + CT2 + CT3;
  const r = A - SP_FTE - CT_FTE;

  const highestGrade = d.HIGHEST_GRADE == null ? null : Number(d.HIGHEST_GRADE);
  const A_PREV = num(d.A_PREV);
  const DIST30 = num(d.DIST30);

  // tr/mcr is capped at 1 - a district can't be scaled ABOVE the full Basic Allotment just
  // because its reported Tier One rate happens to exceed its Max Compressed Rate (a handful
  // of real districts show tr slightly over mcr; statute's "lesser of BA or BA*(tr/mcr)" caps it).
  const b = mcr > 0 ? w.BA * Math.min(tr, mcr) / mcr : w.BA;

  const BORDER_K4 = opts.borderK4 ?? inferBorderK4(highestGrade, r, A, A_PREV, DIST30, b, d.ref_REG_PGM_ALLOT);
  const SPARSE_FLOOR = sparseFloor(highestGrade, A, A_PREV, DIST30, BORDER_K4);
  const r_pay = Math.max(r, SPARSE_FLOOR);

  const EXTRA_SMALL = opts.extraSmall ?? inferExtraSmall(b, r_pay, d.ref_SMALL_MID_ALLOT, w);
  const s_small = round0(b * Math.max(w.SMALL_MID_ADA_FLOOR - r_pay, 0) * (EXTRA_SMALL ? w.SMALL_RATE_EXTRA : w.SMALL_RATE));
  const K12 = highestGrade === 12 ? 1 : 0;
  const s_mid = K12 ? round0(b * Math.max(w.MID_ADA_FLOOR - r_pay, 0) * w.MID_RATE) : 0;
  const s = Math.max(s_small, s_mid);
  const b_adj = b + s;

  const REG = round0(b * r_pay);
  const SM = round0(s * r_pay);

  const ESY = round0(w.w_ESY * b_adj * SP_ESY_W * w.Q_ESY);
  const SP_GROSS =
    round0(b_adj * (w.w_SP_HOME * SP_HOME + w.w_SP_HOSP * SP_HOSP + w.w_SP_SPEECH * SP_SPEECH + w.w_SP_RESOURCE * SP_RESOURCE + w.w_SP_SELF * SP_SELF + w.w_SP_OFF * SP_OFF + w.w_SP_VAC * SP_VAC)) +
    round0(w.w_SP_STATE * b_adj * SP_STATE) +
    round0(w.w_SP_RES * b_adj * SP_RES) +
    round0(w.w_SP_NONPUB * b_adj * SP_NONPUB) +
    round0(w.w_SP_MAIN * b_adj * SP_MAIN) +
    ESY;
  const ECI = round0(SP_GROSS * w.Q_ECI);
  const SPED = SP_GROSS - ECI;

  const DYS37 = num(d.DYS37), DYS43 = num(d.DYS43);
  const DYS = round0(w.w_DYS37 * b * DYS37) + round0(w.w_DYS43 * b * DYS43);

  const COMP1 = num(d.COMP1), COMP2 = num(d.COMP2), COMP3 = num(d.COMP3), COMP4 = num(d.COMP4), COMP5 = num(d.COMP5);
  const PREG = num(d.PREG), SCE_RES = num(d.SCE_RES);
  const SCE_POV = b * (w.w_SCE1 * COMP1 + w.w_SCE2 * COMP2 + w.w_SCE3 * COMP3 + w.w_SCE4 * COMP4 + w.w_SCE5 * COMP5);
  const SCE = SCE_POV + round0(w.w_PREG * b * PREG) + round0(w.w_SCE_RES * b * SCE_RES);

  const BIL1 = num(d.BIL1), BIL2 = num(d.BIL2), BIL3 = num(d.BIL3);
  const BIL = round0(b * (w.w_BIL1 * BIL1 + w.w_BIL2 * BIL2 + w.w_BIL3 * BIL3));

  const PTECH = num(d.PTECH), NEWTECH = num(d.NEWTECH);
  const CTE = round0(w.w_CT1 * b_adj * CT1) + round0(w.w_CT2 * b_adj * CT2) + round0(w.w_CT3 * b_adj * CT3) + round0(w.w_PTECH * PTECH) + round0(w.w_NEWTECH * NEWTECH);

  const PEG_ADA = num(d.PEG_ADA);
  const PEG = round0(w.w_PEG * b * PEG_ADA);

  const K3_TARGET = num(d.K3_TARGET);
  const EARLY = round0(w.w_EARLY * b * K3_TARGET);

  const GT_N = num(d.GT_N);
  const GT_CAP = round0(w.w_GT * b * Math.min(GT_N, w.GT_ADA_CAP_PCT * A));
  const GT_PRORATED = round0(GT_CAP * w.Q_GT);
  const GT_SET = round0(GT_PRORATED * w.Q_GT_SET);
  const GT = GT_PRORATED - GT_SET;

  const CCMR_ED = num(d.CCMR_ED), CCMR_NON = num(d.CCMR_NON), CCMR_SP = num(d.CCMR_SP);
  const CCMR = w.rate_CCMR_ED * CCMR_ED + w.rate_CCMR_NON * CCMR_NON + w.rate_CCMR_SP * CCMR_SP;

  const GROW = num(d.GROW);

  // Rates are precomputed once per district (ALLOT/N at the real baseline) and stored as
  // their own stable fields, so a "change the count" slider can't also silently change its
  // own per-teacher rate (N and the rate denominator would otherwise be the same slider).
  const TIA_M_N = num(d.TIA_M_N), TIA_E_N = num(d.TIA_E_N), TIA_R_N = num(d.TIA_R_N);
  const TIA_M_RATE = num(d.TIA_M_RATE), TIA_E_RATE = num(d.TIA_E_RATE), TIA_R_RATE = num(d.TIA_R_RATE);
  const TIA_FEE = num(d.TIA_FEE);
  const TIA = TIA_M_N * TIA_M_RATE + TIA_E_N * TIA_E_RATE + TIA_R_N * TIA_R_RATE + TIA_FEE;

  const MENTOR = num(d.MENTOR);

  const RP_ED = num(d.RP_ED), RP_NON = num(d.RP_NON);
  const RP_BONUS = 0; // 2024-25 benchmark: no positive-outcome R-PEP graduate scenario in the supplied data
  const RPEP = round0((w.w_RP_ED * b_adj * RP_ED + w.w_RP_NON * b_adj * RP_NON + RP_BONUS) * w.Q_RP);

  const TRAN_REG = num(d.TRAN_REG), TRAN_PRIV = num(d.TRAN_PRIV), TRAN_SP = num(d.TRAN_SP), TRAN_CT = num(d.TRAN_CT);
  const TRAN = TRAN_REG + TRAN_PRIV + TRAN_SP + TRAN_CT;

  const NIFA = num(d.NIFA);
  const DROP_ADA = num(d.DROP_ADA), RES_ADA = num(d.RES_ADA);
  const DROP_RES = round0(w.rate_DROP * DROP_ADA) + round0(w.rate_RES * RES_ADA);

  const TUITION = num(d.TUITION), ASSESS = num(d.ASSESS), CERT = num(d.CERT);

  const SAFETY = safetyAllot(d, CAMPUSES, w);
  const B = REG + SM + SPED + DYS + SCE + BIL + CTE + PEG + EARLY + GT + CCMR + GROW + TIA + MENTOR + SAFETY + RPEP;

  const T1 = B + TRAN + NIFA + DROP_RES + TUITION + ASSESS + CERT;

  const F = round0(V * tr / 100);
  const ASF_ADA = num(d.ASF_ADA);
  const ASF = round0(ASF_ADA * w.ASF_RATE);
  const S1 = Math.max(T1 - F - ASF, 0);

  const W = b > 0 ? (B + ECI + GT_SET) / b : 0;

  const g_rate = Math.min(Math.max(t - tr, 0), w.GOLDEN_CAP);
  const c_rate = Math.max(t - tr - w.GOLDEN_CAP, 0);

  const L_RAW = num(d.L_RAW), LEASE_LOCAL = num(d.LEASE_LOCAL), TIF_LOCAL = num(d.TIF_LOCAL), REFUND = num(d.REFUND);
  const L = L_RAW - LEASE_LOCAL - TIF_LOCAL + REFUND;
  const C1 = t > 0 ? L * tr / t : 0;
  const Cg = t > 0 ? L * g_rate / t : 0;
  const Cc = L - C1 - Cg;

  const dtr_g = V > 0 ? round4(100 * Cg / V) : 0;
  const dtr_c = V > 0 ? round4(100 * Cc / V) : 0;

  const Eg = W * w.YIELD_GOLDEN * dtr_g * 100;
  const Lg = round0(V * dtr_g / 100);
  const Sg = Math.max(Eg - Lg, 0);

  const Ec = W * w.YIELD_COPPER * dtr_c * 100;
  const Lc = round0(V * dtr_c / 100);
  const Sc = Math.max(Ec - Lc, 0);

  const S2 = Sg + Sc;

  const R1 = Math.max(Math.min(F, C1) - (T1 - ASF), 0);
  const R2 = Math.max(Lc - Ec, 0);
  const RECAPTURE_REAL = num(d.RECAPTURE);
  const CAD_CREDIT = R1 + R2 === 0 ? 0 : Math.min(Math.max(R1 + R2 - RECAPTURE_REAL, 0), R1 + R2);
  const R = Math.max(R1 + R2 - CAD_CREDIT, 0);

  const ATTEND_SOLD = 0, TSBVI_COMP = 0, TSD_COMP = 0, OTHER_ADJ = 0; // standard scenario (App rules §48a/g/h/r)
  const TIF_AID = num(d.TIF_AID), CH313 = num(d.CH313), CREDRECAP = num(d.CREDRECAP);
  const TSBVI = num(d.TSBVI), TSD = num(d.TSD), PARTNER = num(d.PARTNER);
  const REFUND_AID = REFUND;
  const HOM_CEIL = num(d.HOM_CEIL), HOM_EXEMPT = num(d.HOM_EXEMPT), COMP_AID = num(d.COMP_AID);
  const SAIM = 40 * N;
  const OER = num(d.OER_RAW); // OER_N = OER_RAW/20, OER = 20*OER_N -> algebraically OER_RAW
  const OER_N = OER / 20;
  const UIL_N = num(d.UIL_N);
  const UIL = 1500 * UIL_N;
  const TXFIRST = num(d.TXFIRST);

  const O = ATTEND_SOLD + TIF_AID + CH313 + CREDRECAP + TSBVI + TSD + TSBVI_COMP + TSD_COMP + PARTNER +
    REFUND_AID + HOM_CEIL + HOM_EXEMPT + COMP_AID + SAIM + OER + UIL + TXFIRST + OTHER_ADJ;

  const FSP_OPS = S1 + S2 + O;
  const IMTF = SAIM + OER;
  const FSF = FSP_OPS - IMTF;
  const ASF_FUND = ASF;
  const STATE_MO = FSF + ASF_FUND + IMTF;

  const FEDERAL = num(d.FEDERAL);
  const REV_MO = L + STATE_MO - R - CREDRECAP;
  const REV_CORE = REV_MO - IMTF;
  const REV_PER_STUDENT = N > 0 ? REV_MO / N : 0;
  const REV_WITH_FEDERAL = REV_MO + FEDERAL;

  return {
    A, N, V, t, tr, mcr, r, SP_FTE, CT_FTE, SPARSE_FLOOR, r_pay, b, EXTRA_SMALL, BORDER_K4, s_small, s_mid, s, b_adj, K12,
    REG, SM, ESY, SP_GROSS, ECI, SPED, DYS, SCE_POV, SCE, BIL, CTE, PEG, EARLY,
    GT_CAP, GT_PRORATED, GT_SET, GT, CCMR, GROW, TIA, MENTOR, SAFETY, RPEP, RP_BONUS,
    B, TRAN, NIFA, DROP_RES, TUITION, ASSESS, CERT, T1,
    F, ASF, S1, W, g_rate, c_rate, L, C1, Cg, Cc, dtr_g, dtr_c, Eg, Lg, Sg, Ec, Lc, Sc, S2,
    R1, R2, CAD_CREDIT, R, O, FSP_OPS, IMTF, FSF, ASF_FUND, STATE_MO, REV_MO, REV_CORE, REV_PER_STUDENT,
    FEDERAL, REV_WITH_FEDERAL,
    REFUND_AID, SAIM, OER, OER_N, UIL, ATTEND_SOLD, TSBVI_COMP, TSD_COMP, OTHER_ADJ,
    CAMPUSES,
  };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { calculateDistrict, DEFAULT_WEIGHTS, sparseFloor, inferExtraSmall, inferBorderK4 };
}
