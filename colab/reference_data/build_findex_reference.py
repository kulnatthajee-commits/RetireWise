"""Findex 2025 Thailand microdata (survey year 2024) -> weighted indicators by age band for the web.
Run: python build_findex_reference.py --source <Findex_Microdata_2025_updateThailand.csv> --published <Findex2025_Thailand_only.csv>
Codes verified by reproducing World Bank published Thailand 2024 aggregates (all adults) before use.
"""

import argparse, json, hashlib, numpy as np, pandas as pd

ap = argparse.ArgumentParser()
ap.add_argument('--source', required=True)
ap.add_argument('--out', default='findex-age-reference.json')
a = ap.parse_args()
d = pd.read_csv(a.source, low_memory=False)
w = d['wgt']
IND = {
    'saved_old_age': ('ออมเพื่อวัยชราในรอบปี', d.fin17f == 1),
    'worry_old_age': ('กังวลเรื่องเงินใช้ยามชราเป็นอันดับแรก', d.fin45 == 1),
    'saved_any': ('ออมเงินในรอบปี (ทุกรูปแบบ)', d.saved == 1),
    'borrowed': ('กู้ยืมเงินในรอบปี', d.borrowed == 1),
}
PUBLISHED = {'saved_old_age': 0.258, 'worry_old_age': 0.172, 'saved_any': 0.631, 'borrowed': 0.491}


def wshare(m, ww):
    return float((ww * m).sum() / ww.sum())


check = {
    k: {'microdata': round(wshare(m, w), 4), 'published': PUBLISHED[k]} for k, (_, m) in IND.items()
}
assert all(abs(v['microdata'] - v['published']) < 0.0015 for v in check.values()), check


def wilson(p, n, z=1.96):
    den = 1 + z * z / n
    c = (p + z * z / (2 * n)) / den
    h = z * np.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / den
    return max(0, c - h), min(1, c + h)


bands = [(15, 24), (25, 34), (35, 44), (45, 54), (55, 64), (65, 120)]
groups = []
for lo, hi in bands:
    s = d[(d.age >= lo) & (d.age <= hi)]
    sw = s.wgt
    neff = float(sw.sum() ** 2 / (sw**2).sum())
    g = {
        'age_min': lo,
        'age_max': None if hi == 120 else hi,
        'n': int(len(s)),
        'n_effective': round(neff, 1),
        'indicators': {},
    }
    for k, (_, m) in IND.items():
        p = wshare(m.loc[s.index], sw)
        l, h = wilson(p, neff)
        g['indicators'][k] = {
            'percent': round(p * 100, 1),
            'ci95': [round(l * 100, 1), round(h * 100, 1)],
        }
    groups.append(g)
out = {
    'schema_version': 1,
    'source': 'World Bank Global Findex 2025, Thailand individual microdata (fieldwork 2024), THA_2024_FINDEX_v02_M',
    'source_sha256': hashlib.sha256(open(a.source, 'rb').read()).hexdigest(),
    'n': int(len(d)),
    'weights': 'wgt (survey weight); CI = Wilson 95% using Kish effective n; national adults 15+',
    'labels': {k: v[0] for k, v in IND.items()},
    'definitions': {
        'saved_old_age': 'fin17f=1; respondents not asked are counted as not saving for old age, same as the World Bank published indicator',
        'worry_old_age': 'fin45=1 (most worrying: money for old age)',
        'saved_any': 'saved=1',
        'borrowed': 'borrowed=1',
    },
    'national': {k: round(wshare(m, w) * 100, 1) for k, (_, m) in IND.items()},
    'published_check': check,
    'groups': groups,
}
json.dump(out, open(a.out, 'w'), ensure_ascii=False, indent=1)
print(json.dumps(check, ensure_ascii=False))
print([(g['age_min'], g['n'], g['indicators']['saved_old_age']['percent']) for g in groups])
