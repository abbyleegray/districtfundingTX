# Step 1 of the data pipeline: join inputs_dpe/outputs_dpe/mo_asahe_dpe/Expenditures from
# the real SY2024-25 workbook into one record per district. Run from the repo root:
#   python3 real-district-simulator/scripts/extract.py
# then extract_slim.py to produce the final data/districts.json the app actually loads.
import json
import os

import openpyxl

SRC = os.path.join(os.path.dirname(__file__), '..', '..', 'docs', 'source-data', 'consolidated24_25data.xlsx')
OUT_DIR = os.path.dirname(__file__)
wb = openpyxl.load_workbook(SRC, data_only=True, read_only=True)

def sheet_to_dict(name, key_col_idx=0):
    ws = wb[name]
    rows = ws.iter_rows(values_only=True)
    header = list(next(rows))
    out = {}
    for row in rows:
        key = row[key_col_idx]
        if key is None:
            continue
        rec = {}
        for h, v in zip(header, row):
            if h is None:
                continue
            rec[h] = v
        out[str(key).strip()] = rec
    return out, header

inputs, inputs_hdr = sheet_to_dict('inputs_dpe')
outputs, outputs_hdr = sheet_to_dict('outputs_dpe')
mo_asahe, mo_asahe_hdr = sheet_to_dict('mo_asahe_dpe')
expend, expend_hdr = sheet_to_dict('Expenditures', key_col_idx=2)

print('inputs:', len(inputs), 'outputs:', len(outputs), 'mo_asahe:', len(mo_asahe), 'expend:', len(expend))

ids_inputs = set(inputs.keys())
ids_outputs = set(outputs.keys())
ids_mo = set(mo_asahe.keys())
ids_exp = set(expend.keys())
print('inputs - outputs:', len(ids_inputs - ids_outputs))
print('outputs - inputs:', len(ids_outputs - ids_inputs))
print('inputs - mo_asahe:', len(ids_inputs - ids_mo))
print('inputs - expend:', len(ids_inputs - ids_exp))
print('common to all 4:', len(ids_inputs & ids_outputs & ids_mo & ids_exp))

districts = {}
for did in sorted(ids_inputs & ids_outputs):
    districts[did] = {
        'id': did,
        'name': outputs[did].get('DistrictName'),
        'inputs': inputs[did],
        'outputs': outputs[did],
        'mo_asahe': mo_asahe.get(did, {}),
        'expenditures': expend.get(did, {}),
    }

raw_path = os.path.join(OUT_DIR, 'districts_raw.json')
with open(raw_path, 'w') as f:
    json.dump(districts, f)
print('wrote', len(districts), 'districts to', raw_path)
