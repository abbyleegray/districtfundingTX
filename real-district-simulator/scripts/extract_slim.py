# Step 2 of the data pipeline: pull only the true leaf inputs the formula engine needs
# (plus Verification-tab reference fields, used only to cross-check the engine, and
# precomputed TIA per-teacher rates - see the "stable rate" note below) out of the raw
# join, into the slim file the app actually ships. Run after extract.py, from the repo
# root: python3 real-district-simulator/scripts/extract_slim.py
import json
import os

IN_DIR = os.path.dirname(__file__)
d = json.load(open(os.path.join(IN_DIR, 'districts_raw.json')))

LEAF_MAP_INPUTS = {
    'A': 'ADA_TOT_REFINED', 'N': 'TOT_ENROLL', 't': 'PY1_MO_RATE_ADOPT', 'mcr': 'MAX_COMPR_RATE',
    'L_RAW': 'PY1_MO_COLL_LOCAL', 'LEASE_LOCAL': 'PY1_IFA_LEASE_PURCH_LOCAL', 'TIF_LOCAL': 'PY1_TAX_TIF_PAYMENT',
    'REFUND': 'TAX_REFUNDS_261115C', 'SAFE_ADA': 'SCHOOL_SAFETY_ADA', 'ASF_ADA': 'ASF_ADA', 'CAMPUSES': 'CAMPUS_CNT',
    'SP_HOME': 'SPECED_HOMEBOUND_FTE', 'SP_HOSP': 'SPECED_HOSPITAL_FTE', 'SP_SPEECH': 'SPECED_SPEECH_FTE',
    'SP_RESOURCE': 'SPECED_RESOURCE_FTE', 'SP_SELF': 'SPECED_SELF_CONTAIN_FTE', 'SP_OFF': 'SPECED_OFF_CAMP_FTE',
    'SP_VAC': 'SPECED_VAC_FTE', 'SP_STATE': 'SPECED_ST_SCHOOL_FTE', 'SP_RES': 'SPECED_RES_CT_FTE',
    'SP_NONPUB': 'SPECED_NONPUB_FTE', 'SP_MAIN': 'SPECED_MAINSTREAM_ADA',
    'DYS37': 'DYSLEXIA_ENROLL_NONSPED', 'DYS43': 'DYSLEXIA_ENROLL_SPED',
    'COMP1': 'TIER_1_STU_CNT', 'COMP2': 'TIER_2_STU_CNT', 'COMP3': 'TIER_3_STU_CNT', 'COMP4': 'TIER_4_STU_CNT', 'COMP5': 'TIER_5_STU_CNT',
    'PREG': 'PRS_FTE', 'SCE_RES': 'SCE_RES_FAC_NON_ENROLL',
    'BIL1': 'BIL_ADA_TOT_REFINED', 'BIL2': 'BIL_LEP_DUAL_ADA', 'BIL3': 'BIL_NONLEP_DUAL_ADA',
    'CT1': 'VOCED_FTE_TIER_1', 'CT2': 'VOCED_FTE_TIER_2', 'CT3': 'VOCED_FTE_TIER_3',
    'PTECH': 'VOCED_ADV_PT_ADA', 'NEWTECH': 'VOCED_ADV_NT_ADA', 'PEG_ADA': 'PEG_ADA',
    'K3_TARGET': 'EARLY_ED_ADA', 'GT_N': 'GT_ENROLL',
    'CCMR_ED': 'CCMR_ECODIS_ENROLL', 'CCMR_NON': 'CCMR_NONECODIS_ENROLL', 'CCMR_SP': 'CCMR_SPED_ENROLL',
    'TIA_M_N': 'TIA_MAST_TCHR_CNT', 'TIA_M_ALLOT': 'TIA_MAST_TCHR_ALLOT',
    'TIA_E_N': 'TIA_EXEMP_TCHR_CNT', 'TIA_E_ALLOT': 'TIA_EXEMP_TCHR_ALLOT',
    'TIA_R_N': 'TIA_RECOG_TCHR_CNT', 'TIA_R_ALLOT': 'TIA_RECOG_TCHR_ALLOT',
    'TIA_FEE': 'TIA_FEE_REIMB', 'MENTOR': 'MENTOR_ALLOT',
    'RP_ED': 'RPEP_ECODIS_FTE', 'RP_NON': 'RPEP_NONECODIS_FTE',
    'TRAN_REG': 'TRANS_REG_ALLOT', 'TRAN_PRIV': 'TRANS_PRIVATE_ALLOT', 'TRAN_SP': 'TRANS_SPECED_ALLOT', 'TRAN_CT': 'TRANS_VOCED_ALLOT',
    'NIFA': 'NIFA_ALLOT', 'DROP_ADA': 'DROPOUT_ADA', 'RES_ADA': 'RES_FAC_ADA',
    'TUITION': 'TUITION_PAID', 'ASSESS': 'COLLEGE_PREP_REIMB', 'CERT': 'CERT_EXAM_REIMB',
    'TIF_AID': 'SUPP_TIF_PAYMENT', 'CH313': 'CH313_TAX_CREDIT',
    'OER_RAW': 'ASA_OERIM_48_308', 'UIL_N': 'NE_UIL_STUD_COUNT', 'TXFIRST': 'TX_FIRST_EHS_ADJ',
    'A_PREV': 'PY1_ADA_TOT_REFINED', 'DIST30': 'FLAG_30MI', 'HIGHEST_GRADE': 'HIGHEST_GRADE',
}
LEAF_MAP_OUTPUTS = {
    'tr': 'TIER_I_MO_TAX_RATE', 'V': 'CPTD_PROPERTY_VALUE',
    'SP_ESY_W': 'SPECED_EYS_WEIGHTED_FTE', 'GROW': 'FGA_ALLOT_ADJ',
    'CREDRECAP': 'CREDRECAP', 'RECAPTURE': 'RECAPTURE',
    'TSBVI': 'TSBVI_FOUNDATION_AMT', 'TSD': 'TSD_FOUNDATION_AMT', 'PARTNER': 'SB1882_TOT_AID',
    'COMP_AID': 'ASA_TC_48_283',
    # verification reference fields (not inputs to formulas, used only to check computed values)
    'ref_SPECED_SUM_TOT_FTE': 'SPECED_SUM_TOT_FTE', 'ref_REG_PGM_ALLOT': 'REG_PGM_ALLOT',
    'ref_SMALL_MID_ALLOT': 'SMALL_MID_ALLOT', 'ref_DISTRICT_BA': 'DISTRICT_BA',
    'ref_SPECED_BLOCK_GRANT': 'SPECED_BLOCK_GRANT', 'ref_DYSLEXIA_ALLOT': 'DYSLEXIA_ALLOT',
    'ref_SCE_ALLOT': 'SCE_ALLOT', 'ref_SCE_BLOCK_GRANT': 'SCE_BLOCK_GRANT', 'ref_BIL_BLOCK_GRANT': 'BIL_BLOCK_GRANT', 'ref_VOCED_BLOCK_GRANT': 'VOCED_BLOCK_GRANT',
    'ref_EARLY_ED_ALLOT': 'EARLY_ED_ALLOT', 'ref_GT_BLOCK_GRANT': 'GT_BLOCK_GRANT',
    'ref_CCMR_OUTCOMES_ALLOT': 'CCMR_OUTCOMES_ALLOT', 'ref_SAFETY_ALLOT': 'SAFETY_ALLOT',
    'ref_TIER_II_WADA': 'TIER_II_WADA', 'ref_TIER_I_TOT_COST_P2': 'TIER_I_TOT_COST_P2',
    'ref_TIER_I_STATE_SHARE': 'TIER_I_STATE_SHARE', 'ref_TIER_I_LOCAL_SHARE': 'TIER_I_LOCAL_SHARE',
    'ref_ASF_ALLOT': 'ASF_ALLOT', 'ref_TIER_II_AID_LV2': 'TIER_II_AID_LV2', 'ref_TIER_II_AID_LV3': 'TIER_II_AID_LV3',
    'ref_TIER_II_DTR_LV2': 'TIER_II_DTR_LV2', 'ref_TIER_II_DTR_LV3': 'TIER_II_DTR_LV3',
    'ref_OTHER_PROGRAMS_AMOUNT': 'OTHER_PROGRAMS_AMOUNT', 'ref_PY1_MO_COLL_TOT': 'PY1_MO_COLL_TOT',
    'ref_TCHR_INCENTIVE_ALLOT': 'TCHR_INCENTIVE_ALLOT', 'ref_RPEP_PRORATED_ALLOT': 'RPEP_PRORATED_ALLOT',
    'ref_TRANS_TOT_ALLOT': 'TRANS_TOT_ALLOT',
}
LEAF_MAP_MO_ASAHE = {
    'HOM_CEIL': 'ASAHE_065', 'HOM_EXEMPT': 'ASAHE',
}
LEAF_MAP_EXPEND = {
    'FEDERAL': 'AF Federal Funds',
}

out = {}
for did, rec in d.items():
    o = {'id': did, 'name': rec['name']}
    for k, src in LEAF_MAP_INPUTS.items():
        o[k] = rec['inputs'].get(src)
    for k, src in LEAF_MAP_OUTPUTS.items():
        o[k] = rec['outputs'].get(src)
    for k, src in LEAF_MAP_MO_ASAHE.items():
        o[k] = rec['mo_asahe'].get(src)
    for k, src in LEAF_MAP_EXPEND.items():
        o[k] = rec['expenditures'].get(src)
    # TIA rates are precomputed once from the real baseline ALLOT/count here, not derived
    # live in the engine - otherwise a "change the teacher count" slider would also silently
    # change its own per-teacher rate, since both would be the same mutable field.
    for tier in ['M', 'E', 'R']:
        n = o.get(f'TIA_{tier}_N') or 0
        allot = o.get(f'TIA_{tier}_ALLOT') or 0
        o[f'TIA_{tier}_RATE'] = (allot / n) if n else 0
    out[did] = o

OUT_DIR = os.path.join(os.path.dirname(__file__), '..', 'data')
slim_path = os.path.join(OUT_DIR, 'districts.json')
with open(slim_path, 'w') as f:
    json.dump(out, f)
print('wrote', len(out), 'districts to', slim_path)
