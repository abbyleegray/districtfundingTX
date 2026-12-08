# Builds data/var-guide.json (plain-language descriptions, equations, and statute links for
# every SOF-guide variable, used by the UI's info popups) from the "SOF variable guide" tab
# of GUIDEforVARs.xlsx. Run from the repo root:
#   python3 real-district-simulator/scripts/build_var_guide.py
import json
import os

import openpyxl

SRC = os.path.join(os.path.dirname(__file__), '..', '..', 'docs', 'source-data', 'GUIDEforVARs.xlsx')
OUT = os.path.join(os.path.dirname(__file__), '..', 'data', 'var-guide.json')
OVERRIDES = os.path.join(os.path.dirname(__file__), 'desc_overrides.json')
EXTRA_VARS = os.path.join(os.path.dirname(__file__), 'extra_vars.json')

wb = openpyxl.load_workbook(SRC, data_only=True, read_only=True)
ws = wb['SOF variable guide']
rows = list(ws.iter_rows(values_only=True))
keys = ['sof', 'name', 'code', 'desc', 'type_unit', 'calc', 'data_loc', 'statute', 'funds_use', 'predictor']

out = {}
for row in rows[1:]:
    rec = dict(zip(keys, row))
    code = rec.get('code')
    if not code:
        continue
    out[code] = {
        'sof': rec['sof'],
        'name': rec['name'],
        'desc': rec['desc'],
        'calc': rec['calc'],
        'statute': rec['statute'],
        'funds_use': rec['funds_use'],
    }

# A few variables (e.g. FEDERAL, REV_WITH_FEDERAL) aren't rows in the source spreadsheet at
# all -- they're added later in the pipeline -- so they need full entries, not just a desc override.
with open(EXTRA_VARS) as f:
    extra_vars = json.load(f)
out.update(extra_vars)

with open(OVERRIDES) as f:
    overrides = json.load(f)
for code, desc in overrides.items():
    out[code]['desc'] = desc

with open(OUT, 'w') as f:
    json.dump(out, f, indent=0)
print('wrote', len(out), 'variables to', OUT, f'({len(overrides)} plain-language overrides applied)')
