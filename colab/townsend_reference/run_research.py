"""Townsend: ฐานอ้างอิงเงินฝากต่อรายจ่าย (ได้ไฟล์ townsend-reference.json -> คัดลอกไป data/townsend_reference.json)"""

from pathlib import Path
import sys, json, hashlib, argparse, platform, math
from collections import Counter

HERE = Path(__file__).resolve().parent
for parent in HERE.parents:
    if (parent / '.training_deps').is_dir():
        sys.path.insert(0, str(parent / '.training_deps'))
        break
import numpy as np
import pandas as pd
from sklearn.linear_model import LogisticRegression
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.metrics import roc_auc_score, average_precision_score, brier_score_loss
import sklearn

SEED = 20261030
ANCHORS = [16, 40, 64, 88, 112, 136]
FEATURES = [
    'deposit_months',
    'debt_to_assets_ex_cash',
    'assets_ex_cash_to_expense',
    'net_income_mean_to_expense',
    'net_income_sd_to_expense',
    'negative_net_income_month_share',
    'deposit_change_over_past12_to_expense',
]
DEPOSIT = 'agg_BS_03'
EXPENSE = 'agg_IS_29_2'
INCOME = 'agg_IS_28'
BANDS = [0, 0.25, 0.5, 1, 2, 3, 6, 12, 24, 60, 120, None]


def save(path, value):
    Path(path).write_text(
        json.dumps(value, ensure_ascii=False, indent=2, allow_nan=False), encoding='utf-8'
    )


def finite(x):
    return np.isfinite(x)


def valid(values, nonnegative=False):
    a = np.asarray(values, float)
    return finite(a) & (a >= 0 if nonnegative else True)


def weights(frame):
    counts = frame.groupby('household').size()
    return frame.household.map(1 / counts).to_numpy(float)


def weighted_quantile(x, w, qs):
    good = np.isfinite(x)
    x = np.asarray(x)[good]
    w = np.asarray(w)[good]
    if not len(x):
        return np.full(len(qs), np.nan)
    order = np.argsort(x)
    x = x[order]
    w = w[order]
    centers = (np.cumsum(w) - 0.5 * w) / sum(w)
    return np.interp(qs, centers, x, left=x[0], right=x[-1])


def summarize(values):
    a = np.asarray(values, float)
    a = a[np.isfinite(a)]
    if not len(a):
        return {'n': 0, 'median': None, 'p25': None, 'p75': None}
    q = np.quantile(a, [0.25, 0.5, 0.75])
    return {'n': len(a), 'median': float(q[1]), 'p25': float(q[0]), 'p75': float(q[2])}


def source_info(path, labels):
    return {
        'title': 'Townsend Thai Monthly Survey Household Financial Accounting (Month 0–160)',
        'publisher': 'Townsend Thai Project',
        'sha256': hashlib.sha256(path.read_bytes()).hexdigest(),
        'population_th': 'ตัวอย่างครัวเรือนชนบทในอดีต 4 จังหวัด ไม่ใช่ตัวแทนครัวเรือนไทยทั้งหมด ไม่มีตัวแปรอายุ',
        'unit': 'dimensionless within-file ratios; source stock divided by same-file mean monthly flow',
        'currency_price_base_certified': False,
        'cash_in_hand_used_as_reserve': False,
        'reserve_numerator': {'column': DEPOSIT, 'label': labels[DEPOSIT]},
        'cash_consumption_denominator': {'column': EXPENSE, 'label': labels[EXPENSE]},
        'net_income': {'column': INCOME, 'label': labels[INCOME]},
        'url': 'https://townsend-thai.mit.edu/data-archive/',
        'manual': 'thai_training_sources_2026_10_18/references/Townsend_Financial_Account_Manual.pdf',
    }


def descriptive(data, source):
    deposits = []
    volatilities = []
    groups = {k: [] for k in ('agriculture', 'business', 'labor', 'other')}
    excluded = Counter()
    for _, g in data.groupby('newid', sort=True):
        g = g.set_index('month')
        past = g.reindex(range(149, 161))
        last = g.loc[160]
        e = past[EXPENSE].to_numpy(float)
        if not (valid(e).all() and (e > 0).all() and finite(last[DEPOSIT]) and last[DEPOSIT] >= 0):
            excluded['incomplete_or_nonpositive_reference_consumption_or_deposit'] += 1
            continue
        denominator = float(e.mean())
        deposits.append(float(last[DEPOSIT] / denominator))
        income = past[INCOME].to_numpy(float)
        if not valid(income).all():
            excluded['missing_reference_income_history'] += 1
            continue
        volatility = float(income.std(ddof=1) / denominator)
        volatilities.append(volatility)
        cols = [f'agg_IS_{i:02}' for i in range(1, 7)]
        gross = past[cols].to_numpy(float)
        if valid(gross, True).all():
            means = gross.mean(axis=0)
            totals = [means[:3].sum(), means[3], means[4], means[5]]
            if sum(totals) > 0:
                groups[list(groups)[int(np.argmax(totals))]].append(volatility)
    reserve = summarize(deposits)
    reserve['below_one_month_percent'] = float(np.mean(np.asarray(deposits) < 1) * 100)
    reserve['below_three_month_percent'] = float(np.mean(np.asarray(deposits) < 3) * 100)
    reserve['bands'] = []
    cumulative = 0
    for lo, hi in zip(BANDS[:-1], BANDS[1:]):
        n = sum(v >= lo and (hi is None or v < hi) for v in deposits)
        pct = n / len(deposits) * 100
        reserve['bands'].append(
            {
                'lower_inclusive': lo,
                'upper_exclusive': hi,
                'count': n,
                'percent': pct,
                'cumulative_lower_percent': cumulative,
                'cumulative_upper_percent': cumulative + pct,
            }
        )
        cumulative += pct
    volatility = summarize(volatilities)
    volatility['groups'] = []
    labels = {
        'agriculture': 'เกษตร (รายรับจากเพาะปลูก ปศุสัตว์ ประมงรวมกัน)',
        'business': 'ธุรกิจ',
        'labor': 'แรงงานรับจ้าง',
        'other': 'รายรับอื่น',
    }
    for key, a in groups.items():
        s = summarize(a)
        volatility['groups'].append(
            {'id': key, 'label_th': labels[key], **s, 'suppressed': len(a) < 30}
        )
        if len(a) < 30:
            volatility['groups'][-1].update(median=None, p25=None, p75=None)
    return {
        'schema_version': 1,
        'source': source,
        'window': {
            'anchor_month': 160,
            'past_months': [149, 160],
            'one_observation_per_household': True,
            'requires_complete_positive_cash_consumption': True,
        },
        'deposit_reserve': reserve,
        'income_volatility': volatility,
        'reference_exclusions': dict(excluded),
        'income_source_definition_th': 'จัดกลุ่มจากรายรับก่อนหักต้นทุนเฉลี่ยย้อนหลัง 12 เดือนที่มากที่สุด ระหว่างเกษตร ธุรกิจ แรงงาน และอื่น ไม่ใช่แหล่งรายได้สุทธิหรือสัดส่วนรายได้ของผู้ใช้',
        'limitations_th': [
            'ค่าที่พบในตัวอย่างนี้ไม่ใช่เกณฑ์เงินสำรองที่ดีหรือเพียงพอ',
            'ช่วงใน histogram ให้เพียงขอบสะสม ไม่ใช่เปอร์เซ็นไทล์จุดเดียวของผู้ใช้',
            'เงินฝากไม่รวมเงินสดในมือที่ชุดบัญชีประมาณค่า และไม่เท่ากับสินทรัพย์พร้อมใช้ทั้งหมด',
            'ฐานหารคือรายจ่ายบริโภคที่เป็นเงินสดเฉลี่ย 12 เดือน ไม่ใช่ยอดรายจ่ายปัจจุบันโดยอัตโนมัติ',
            'ความผันผวนคือส่วนเบี่ยงเบนมาตรฐานของรายได้สุทธิ 12 เดือนหารรายจ่ายเฉลี่ย ไม่สามารถแทนด้วยคำตอบใกล้เคียงกันสามระดับ',
            'ข้อมูลรายได้สุทธิทางบัญชีไม่ใช่รายรับเงินสดทุกกรณี และข้อมูลมีความเสี่ยงด้านการรายงานรายจ่ายต่ำ',
            'หน่วยเงินและฐานราคาของ release ยังไม่ได้รับรองอย่างเป็นทางการ จึงไม่แสดงจำนวนเงินบาทอ้างอิง',
        ],
    }


def windows(data):
    rows = []
    exclusions = Counter()
    for hid, g in data.groupby('newid', sort=True):
        g = g.set_index('month')
        for t in ANCHORS:
            past = g.reindex(range(t - 11, t + 1))
            last = g.loc[t]
            e = past[EXPENSE].to_numpy(float)
            good = valid(e, True)
            if (
                good.sum() < 10
                or e[good].mean() <= 0
                or not finite(last[DEPOSIT])
                or last[DEPOSIT] < 0
            ):
                exclusions['past_ineligible'] += 1
                continue
            denominator = float(e[good].mean())
            reserve = float(last[DEPOSIT] / denominator)
            if reserve < 3:
                exclusions['initial_reserve_below_three'] += 1
                continue
            future = g.reindex(range(t + 1, t + 13))[DEPOSIT].to_numpy(float)
            if not valid(future, True).all():
                exclusions['future_unknown_primary_label'] += 1
                continue
            income = past[INCOME].to_numpy(float)
            igood = valid(income)
            assets = last['agg_BS_14'] - last['agg_BS_01']
            debt = last['agg_BS_15']
            ratio = lambda x: float(x / denominator) if finite(x) else math.nan
            row = {
                'household': str(hid),
                'anchor': t,
                'target': int((future / denominator < 1).any()),
                'past_valid_months': int(good.sum()),
                'deposit_months': reserve,
                'debt_to_assets_ex_cash': (
                    float(debt / assets)
                    if finite(assets) and assets > 0 and finite(debt) and debt >= 0
                    else math.nan
                ),
                'assets_ex_cash_to_expense': (
                    ratio(assets) if finite(assets) and assets > 0 else math.nan
                ),
                'net_income_mean_to_expense': (
                    ratio(income[igood].mean()) if igood.sum() >= 10 else math.nan
                ),
                'net_income_sd_to_expense': (
                    ratio(income[igood].std(ddof=1)) if igood.sum() >= 10 else math.nan
                ),
                'negative_net_income_month_share': (
                    float((income[igood] < 0).mean()) if igood.sum() >= 10 else math.nan
                ),
                'deposit_change_over_past12_to_expense': (
                    ratio(last[DEPOSIT] - past.iloc[0][DEPOSIT])
                    if finite(past.iloc[0][DEPOSIT]) and past.iloc[0][DEPOSIT] >= 0
                    else math.nan
                ),
            }
            rolling = []
            for u in range(t + 1, t + 13):
                a = g.reindex(range(u - 11, u + 1))[EXPENSE].to_numpy(float)
                if not valid(a, True).all() or a.mean() <= 0:
                    rolling = []
                    break
                rolling.append(float(g.loc[u, DEPOSIT] / a.mean()))
            row['rolling_target'] = int(min(rolling) < 1) if rolling else None
            rows.append(row)
    return pd.DataFrame(rows), dict(exclusions)


class Transform:
    def __init__(self, features):
        self.features = features

    def raw(self, frame):
        x = frame[self.features].to_numpy(float)
        return np.sign(x) * np.log1p(np.abs(x))

    def fit(self, frame, w):
        x = self.raw(frame)
        self.lo = []
        self.hi = []
        self.median = []
        for col in x.T:
            q = weighted_quantile(col, w, [0.01, 0.5, 0.99])
            q = np.nan_to_num(q, nan=0.0)
            self.lo.append(q[0])
            self.median.append(q[1])
            self.hi.append(q[2])
        z = np.clip(x, self.lo, self.hi)
        z = np.where(np.isfinite(z), z, self.median)
        self.mean = np.average(z, axis=0, weights=w)
        self.scale = np.sqrt(np.average((z - self.mean) ** 2, axis=0, weights=w))
        self.scale[self.scale == 0] = 1
        return self

    def apply(self, frame):
        x = self.raw(frame)
        missing = ~np.isfinite(x)
        x = np.clip(x, self.lo, self.hi)
        x = np.where(missing, self.median, x)
        return np.column_stack(((x - self.mean) / self.scale, missing.astype(float)))

    def export(self):
        return {
            'features': self.features,
            'lower': list(map(float, self.lo)),
            'upper': list(map(float, self.hi)),
            'median': list(map(float, self.median)),
            'mean': self.mean.tolist(),
            'scale': self.scale.tolist(),
            'missing_indicators': True,
        }


def metrics(y, p, w):
    return {
        'average_precision': (
            float(average_precision_score(y, p, sample_weight=w)) if len(set(y)) > 1 else None
        ),
        'brier': float(brier_score_loss(y, p, sample_weight=w)),
        'roc_auc': float(roc_auc_score(y, p, sample_weight=w)) if len(set(y)) > 1 else None,
    }


def calibration(y, p, w):
    result = []
    for b in range(5):
        ids = np.minimum((p * 5).astype(int), 4) == b
        n = int(ids.sum())
        result.append(
            {
                'interval': [b / 5, (b + 1) / 5],
                'n_rows': n,
                'suppressed': n < 30,
                'mean_prediction': float(np.average(p[ids], weights=w[ids])) if n >= 30 else None,
                'observed_event_rate': (
                    float(np.average(y[ids], weights=w[ids])) if n >= 30 else None
                ),
            }
        )
    return result


def table(train, alpha):
    w = weights(train)
    rate = float(np.average(train.target, weights=w))
    cells = {}
    for lo, hi, key in [(3, 6, '3_6'), (6, 12, '6_12'), (12, np.inf, '12_plus')]:
        ix = train.deposit_months.between(lo, hi, inclusive='left').to_numpy()
        mass = float(w[ix].sum())
        cells[key] = (
            (float(np.dot(w[ix], train.target.to_numpy()[ix])) + alpha * rate) / (mass + alpha)
            if mass + alpha > 0
            else rate
        )
    return {'alpha': alpha, 'cells': cells, 'fallback': rate}


def table_predict(model, frame):
    return np.asarray(
        [
            model['cells']['3_6' if x < 6 else '6_12' if x < 12 else '12_plus']
            for x in frame.deposit_months
        ]
    )


def fit_models(parts):
    train, val, test = parts
    w = weights(train)
    wv = weights(val)
    yt = train.target.to_numpy(int)
    yv = val.target.to_numpy(int)
    candidates = []
    models = []
    reserve_transform = Transform(['deposit_months']).fit(train, w)
    simple = LogisticRegression(C=1, random_state=SEED, max_iter=2000).fit(
        reserve_transform.apply(train), yt, sample_weight=w
    )
    full_transform = Transform(FEATURES).fit(train, w)
    x = full_transform.apply(train)
    xv = full_transform.apply(val)
    for c in [0.01, 0.1, 1, 10]:
        m = LogisticRegression(C=c, random_state=SEED, max_iter=2000).fit(x, yt, sample_weight=w)
        candidates.append(
            {
                'family': 'logistic',
                'C': c,
                'validation_brier': float(
                    brier_score_loss(yv, m.predict_proba(xv)[:, 1], sample_weight=wv)
                ),
            }
        )
        models.append(m)
    for depth in [2, 3]:
        m = HistGradientBoostingClassifier(
            max_depth=depth,
            max_iter=100,
            learning_rate=0.05,
            min_samples_leaf=20,
            random_state=SEED,
        ).fit(x, yt, sample_weight=w)
        candidates.append(
            {
                'family': 'hist_gradient_boosting',
                'max_depth': depth,
                'validation_brier': float(
                    brier_score_loss(yv, m.predict_proba(xv)[:, 1], sample_weight=wv)
                ),
            }
        )
        models.append(m)
    winner = int(np.argmin([c['validation_brier'] for c in candidates]))
    selected = models[winner]
    tables = [table(train, a) for a in [0, 2, 10, 30]]
    table_scores = [
        float(brier_score_loss(yv, table_predict(m, val), sample_weight=wv)) for m in tables
    ]
    best_table = tables[int(np.argmin(table_scores))]
    wt = weights(test)
    y = test.target.to_numpy(int)
    rate = float(np.average(yt, weights=w))
    predictions = {
        'train_prevalence': np.full(len(test), rate),
        'current_reserve_logistic': simple.predict_proba(reserve_transform.apply(test))[:, 1],
        'reserve_band_table': table_predict(best_table, test),
        'full_features': selected.predict_proba(full_transform.apply(test))[:, 1],
    }
    result = {k: metrics(y, p, wt) for k, p in predictions.items()}
    rng = np.random.default_rng(SEED + 1)
    households = sorted(test.household.unique())
    indices = {h: np.flatnonzero(test.household.to_numpy() == h) for h in households}
    replicates = {key: [] for key in predictions}
    improvements = {key: [] for key in predictions if key != 'full_features'}
    for _ in range(500):
        sampled = rng.choice(households, size=len(households), replace=True)
        ids = np.concatenate([indices[h] for h in sampled])
        ww = np.concatenate([np.full(len(indices[h]), 1 / len(indices[h])) for h in sampled])
        scores = {key: metrics(y[ids], p[ids], ww) for key, p in predictions.items()}
        for key, s in scores.items():
            replicates[key].append(s)
        for key in improvements:
            improvements[key].append(scores[key]['brier'] - scores['full_features']['brier'])
    intervals = {
        key: {
            metric: {
                'lower': float(
                    np.quantile([r[metric] for r in rs if r[metric] is not None], 0.025)
                ),
                'upper': float(
                    np.quantile([r[metric] for r in rs if r[metric] is not None], 0.975)
                ),
            }
            for metric in ('brier', 'average_precision', 'roc_auc')
        }
        for key, rs in replicates.items()
    }
    paired = {
        key: {
            'brier_reduction': result[key]['brier'] - result['full_features']['brier'],
            'lower': float(np.quantile(v, 0.025)),
            'upper': float(np.quantile(v, 0.975)),
        }
        for key, v in improvements.items()
    }
    sensitivity = {}
    for name, condition, labelcol in [
        ('strict12_past', test.past_valid_months.eq(12), 'target'),
        ('rolling_denominator', test.rolling_target.notna(), 'rolling_target'),
    ]:
        ix = condition.to_numpy()
        sub = test.loc[condition].copy()
        sensitivity[name] = (
            {
                'n_rows': len(sub),
                'n_households': int(sub.household.nunique()),
                'events': int(sub[labelcol].sum()),
                'test': {
                    k: metrics(sub[labelcol].to_numpy(int), p[ix], weights(sub))
                    for k, p in predictions.items()
                },
            }
            if len(sub)
            else {'n_rows': 0}
        )
    return {
        'status': 'trained_research_only',
        'model_selection': candidates,
        'selected_model': candidates[winner],
        'table_selection': [
            {'alpha': m['alpha'], 'validation_brier': s} for m, s in zip(tables, table_scores)
        ],
        'selected_table': best_table,
        'preprocessing_train_only': full_transform.export(),
        'test': result,
        'test_95_percent_intervals': intervals,
        'paired_brier_improvement': paired,
        'test_calibration': {k: calibration(y, p, wt) for k, p in predictions.items()},
        'sensitivity': sensitivity,
        'bootstrap': {
            'replicates': 500,
            'unit': 'household',
            'paired': True,
            'weights': 'equal household mass within each resample',
        },
        'model_exported_to_web': False,
        'deployment': 'research_only_regardless_of_test_result',
    }


def run(source, out):
    out.mkdir(parents=True, exist_ok=True)
    protocol_path = HERE / 'protocol.json'
    protocol = json.loads(protocol_path.read_text(encoding='utf-8'))
    assert protocol['anchor_months'] == ANCHORS
    protocol_hash = hashlib.sha256(protocol_path.read_bytes()).hexdigest()
    reader = pd.io.stata.StataReader(source)
    labels = reader.variable_labels()
    data = reader.read(convert_categoricals=False).sort_values(['newid', 'month'])
    assert not data.duplicated(['newid', 'month']).any()
    data['newid'] = data.newid.astype(str)
    data['month'] = data.month.astype(int)
    ids = np.asarray(sorted(data.newid.unique()))
    rng = np.random.default_rng(SEED)
    rng.shuffle(ids)
    splits = [set(ids[:480]), set(ids[480:640]), set(ids[640:])]
    assert not any(splits[i] & splits[j] for i in range(3) for j in range(i + 1, 3))
    source_meta = source_info(source, labels)
    reference = descriptive(data, source_meta)
    save(out / 'townsend-reference.json', reference)
    financial = [c for c in data if c not in ('newid', 'month')]
    missing_hh = data.groupby('newid')[DEPOSIT].apply(lambda x: float(x.isna().mean()))
    audit = {
        'rows': len(data),
        'households': len(ids),
        'months': [int(data.month.min()), int(data.month.max())],
        'financial_cell_missing_fraction': float(data[financial].isna().to_numpy().mean()),
        'deposit_missing_fraction': float(data[DEPOSIT].isna().mean()),
        'households_with_deposit_missing_at_most20_percent': int((missing_hh <= 0.2).sum()),
        'maximum_household_deposit_missing_fraction': float(missing_hh.max()),
        'full_history_missingness_used_for_eligibility': False,
        'stock_flow_unit_policy': 'Source labels and accounting definitions checked; only same-file ratios, no certified baht or price-base claims.',
        'embedded_labels': {
            c: labels[c] for c in ['agg_BS_01', DEPOSIT, 'agg_BS_14', 'agg_BS_15', EXPENSE, INCOME]
        },
        'net_income_negative_fraction_among_observed': float(
            data.loc[data[INCOME].notna(), INCOME].lt(0).mean()
        ),
    }
    save(out / 'source_audit.json', audit)
    frame, exclusions = windows(data)
    parts = [frame[frame.household.isin(s)].reset_index(drop=True) for s in splits]

    def part_summary(p):
        return {
            'rows': len(p),
            'households': int(p.household.nunique()),
            'events': int(p.target.sum()),
            'positive_households': int(p.loc[p.target.eq(1), 'household'].nunique()),
            'negative_households': int(p.loc[p.target.eq(0), 'household'].nunique()),
            'weighted_event_rate': (
                float(np.average(p.target, weights=weights(p))) if len(p) else None
            ),
        }

    # Persist only train feasibility before accessing test labels for evaluation.
    tr = part_summary(parts[0])
    feasible = (
        tr['events'] >= 30
        and tr['positive_households'] >= 20
        and (tr['rows'] - tr['events']) >= 30
        and tr['negative_households'] >= 20
        and parts[1].target.nunique() == 2
    )
    save(
        out / 'train_feasibility.json',
        {
            'protocol_sha256': protocol_hash,
            'train': tr,
            'feasible': feasible,
            'test_labels_used_for_feasibility': False,
        },
    )
    result = (
        fit_models(parts)
        if feasible and len(parts[2]) and parts[2].target.nunique() == 2
        else {
            'status': 'not_trained_insufficient_events_or_evaluation_classes',
            'model_exported_to_web': False,
            'deployment': 'descriptive_reference_only',
        }
    )
    result.update(
        {
            'date': '2026-10-30',
            'protocol_sha256': protocol_hash,
            'source': source_meta,
            'source_audit': audit,
            'split': dict(zip(('train', 'validation', 'test'), [part_summary(p) for p in parts])),
            'assigned_households': {
                'train': len(splits[0]),
                'validation': len(splits[1]),
                'test': len(splits[2]),
            },
            'household_overlap': 0,
            'anchors': ANCHORS,
            'eligibility_exclusions_all_partitions': exclusions,
            'features': FEATURES,
            'selection_uses_test': False,
            'respondent_records_exported': False,
            'software': {
                'python': platform.python_version(),
                'numpy': np.__version__,
                'pandas': pd.__version__,
                'scikit_learn': sklearn.__version__,
            },
            'limitations': [
                'Historical rural household sample; no age or national representativeness.',
                'Frozen baseline spending denominator defines a specific research event, not a financial-safety standard.',
                'Complete future label coverage conditions inference on retained observations.',
                'Past coverage may be10/12; strict12/12 is sensitivity, not silent interpolation.',
                'No calendar-forward external validation: heldout households share historical calendar periods.',
                'Bootstrap intervals are for fixed test metrics, not personal risks or model-training uncertainty.',
                'Gross revenue source grouping does not equal net-income shares or subjective regularity.',
                'No future label feeds predictors; imputed cash is excluded from the asset measure and never serves as reserve. Models are not deployed into the web.',
            ],
        }
    )
    save(out / 'transition_report.json', result)
    save(
        out / 'verification.json',
        {
            'protocol_locked_before_test': True,
            'protocol_sha256': protocol_hash,
            'household_overlap': 0,
            'full_windows_overlap_within_household': False,
            'reference_household_weight_equal': True,
            'future_missing_is_unknown': True,
            'no_respondent_records_exported': True,
            'no_web_classifier': True,
            'reference_reserve_n': reference['deposit_reserve']['n'],
            'reference_volatility_n': reference['income_volatility']['n'],
            'table_count_total': sum(b['count'] for b in reference['deposit_reserve']['bands']),
        },
    )
    print(
        json.dumps(
            {
                'status': result['status'],
                'reference': {
                    'reserve': reference['deposit_reserve']['n'],
                    'volatility': reference['income_volatility']['n'],
                },
                'train': tr,
                'split': result['split'],
                'test': result.get('test'),
            },
            ensure_ascii=False,
        )
    )
    return result


if __name__ == '__main__':
    p = argparse.ArgumentParser()
    p.add_argument('--source', type=Path, default=HERE.parent / 'raw/Townsend_aggregate.dta')
    p.add_argument('--out-dir', type=Path, default=HERE)
    a = p.parse_args()
    run(a.source, a.out_dir)
