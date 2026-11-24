"""Synthetic parity fixtures (not real rows): Python reference predictions for the JS predictor."""

import json, numpy as np
from pathlib import Path

HERE = Path(__file__).resolve().parent
# อ่านโมเดลจากไฟล์ที่หน้าเว็บใช้ (data/trained/behaviour_model.js = 'var X = {JSON};')
src = (HERE.parents[1] / 'data' / 'trained' / 'behaviour_model.js').read_text(encoding='utf-8')
m = json.loads(src[src.index(' = ', src.index('var ')) + 3 : src.rindex(';', 0, src.index('if (typeof module'))])
F = m['features']
tf = {
    'surplus_ratio': lambda x: max(-1, min(1, x)),
    'buffer_months': lambda x: np.log1p(max(0, x)),
    'debt_income': lambda x: np.log1p(max(0, x)),
}
rng = np.random.default_rng(7)
C = np.array(m['centroids'])
out = []
for i in range(300):
    raw = {
        'surplus_ratio': float(rng.uniform(-1.5, 1)),
        'buffer_months': float(rng.choice([0, rng.uniform(0, 60)])),
        'debt_income': float(rng.choice([0, rng.uniform(0, 12)])),
    }
    v = np.array(
        [
            (min(m['clip_hi'][f], max(m['clip_lo'][f], tf[f](raw[f]))) - m['mean'][f]) / m['sd'][f]
            for f in F
        ]
    )
    d = np.linalg.norm(C - v, axis=1)
    c = int(d.argmin())
    out.append(
        {
            'raw': raw,
            'cluster': c,
            'distance': float(d[c]),
            'ood': bool(d[c] > m['ood_distance_p95']),
        }
    )
json.dump(out, open(HERE / 'parity_fixtures.json', 'w'), indent=0)
print(
    len(out),
    'fixtures; cluster counts',
    np.bincount([o['cluster'] for o in out]),
    'ood',
    sum(o['ood'] for o in out),
)
