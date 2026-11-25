"""เทรน K-Means (K=4) จัดกลุ่มพฤติกรรมการเงินจากอัตราส่วนในข้อมูล Townsend
Run: python train_kmeans.py --source ../raw/Townsend_aggregate.dta --out-dir .
แล้วแปลงเป็นไฟล์หน้าเว็บด้วย colab/export_to_web.py (ดู colab/README.md)
"""

import argparse, json, hashlib, os
import numpy as np, pandas as pd
from sklearn.cluster import KMeans
from sklearn.metrics import silhouette_score, adjusted_rand_score

SEED = 20261031
REFS = [40, 64, 88, 112, 136, 160]
FEATS = ["surplus_ratio", "buffer_months", "debt_income"]
K_DESIGN = 4
COLS = ["newid", "month", "agg_IS_28", "agg_IS_29_2", "agg_BS_03", "agg_BS_15", "agg_BS_18"]
MODEL_VERSION = "townsend-kmeans-v8-family"
# protocol v4: เงินเหลือต่อรายได้หักเงินที่ให้ออกไปนอกครัวเรือนด้วย ให้ตรงกับสูตรในเว็บ
#   เว็บ:  (รายรับสุทธิ − ค่าใช้จ่าย − ส่งให้ครอบครัว) / รายรับสุทธิ
#   เทรน:  (รายได้สุทธิ − รายจ่ายบริโภค − เงิน/ของที่ให้ออกไป) / รายได้สุทธิ
# Townsend ไม่มีคอลัมน์ "เงินโอนออก" แยก ของขวัญและเงินที่ให้คนนอกครัวเรือนบันทึกเป็นการลดลงของ
# ส่วนทุน (Contributed Capital) ตามคู่มือ Financial Account User's Manual
# agg_CF_14_1 = ส่วนทุนเปลี่ยนแปลงต่อเดือน (บวก = ได้รับ, ลบ = ให้ออกไป) จึงใช้เฉพาะส่วนที่ติดลบเป็นเงินที่ให้ออกไป
TRANSFER_COL = "agg_CF_14_1"


def outflow(series):
    """เงินที่ให้ออกไปต่อเดือน: ส่วนที่ติดลบของ agg_CF_14_1 (เดือนที่ไม่มีข้อมูลถือว่าไม่ได้ให้)"""
    return (-series).clip(lower=0).fillna(0)


def slog(x):
    return np.sign(x) * np.log1p(np.abs(x))


def build_windows(d):
    rows, excl = [], {
        "incomplete_flows": 0,
        "nonpositive_consumption": 0,
        "nonpositive_income": 0,
        "missing_balance": 0,
    }
    g = {k: v.set_index("month").sort_index() for k, v in d.groupby("newid")}
    for hh, h in g.items():
        for r in REFS:
            w = h.loc[r - 11 : r]
            inc, con = w["agg_IS_28"], w["agg_IS_29_2"]
            if inc.notna().sum() < 10 or con.notna().sum() < 10:
                excl["incomplete_flows"] += 1
                continue
            mcon, minc = con.mean(), inc.mean()
            mtr = outflow(w[TRANSFER_COL]).mean()  # เงินที่ให้ออกไปเฉลี่ยต่อเดือน
            if not mcon > 0:
                excl["nonpositive_consumption"] += 1
                continue
            if not minc > 0:
                excl["nonpositive_income"] += 1
                continue
            if r not in h.index or h.loc[r, ["agg_BS_03", "agg_BS_15", "agg_BS_18"]].isna().any():
                excl["missing_balance"] += 1
                continue
            b = h.loc[r]
            ann = 12 * minc
            raw = {
                "surplus_ratio": (minc - mcon - mtr) / minc,
                "buffer_months": b["agg_BS_03"] / mcon,
                "networth_income": b["agg_BS_18"] / ann,
                "debt_income": max(b["agg_BS_15"], 0) / ann,
            }
            # descriptive outcome: deposits < 1 month of frozen consumption base in next 12 months
            fut = h.loc[r + 1 : r + 12, "agg_BS_03"] if r + 12 <= 160 else pd.Series(dtype=float)
            outcome = None
            if len(fut) == 12 and fut.notna().all():
                outcome = bool((fut / mcon < 1).any())
            rows.append(
                {
                    "hh": hh,
                    "ref": r,
                    **{f"raw_{k}": v for k, v in raw.items()},
                    "drop_below_1m_next12": outcome,
                }
            )
    return pd.DataFrame(rows), excl


def transform(df):
    X = pd.DataFrame(index=df.index)
    X["surplus_ratio"] = df["raw_surplus_ratio"].clip(-1, 1)
    X["buffer_months"] = np.log1p(df["raw_buffer_months"].clip(lower=0))
    X["debt_income"] = np.log1p(df["raw_debt_income"])
    return X


def hh_weights(df):
    return (1.0 / df.groupby("hh")["hh"].transform("size")).values


def wsil(X, lab, w, rng, n=3000):
    # weighted-by-resampling silhouette (households equal weight)
    idx = rng.choice(len(X), size=min(n, len(X)), replace=True, p=w / w.sum())
    if len(set(lab[idx])) < 2:
        return float("nan")
    return float(silhouette_score(X[idx], lab[idx]))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--source", required=True)
    ap.add_argument("--out-dir", default=".")
    a = ap.parse_args()
    out = a.out_dir
    os.makedirs(out, exist_ok=True)
    sha = hashlib.sha256(open(a.source, "rb").read()).hexdigest()
    proto_hash = hashlib.sha256(
        open(os.path.join(os.path.dirname(__file__), "protocol.json"), "rb").read()
    ).hexdigest()
    d = pd.read_stata(a.source, columns=COLS + [TRANSFER_COL])
    hhs = np.array(sorted(d["newid"].unique()))
    rng = np.random.default_rng(SEED)
    rng.shuffle(hhs)
    n = len(hhs)
    split = {
        **{h: "train" for h in hhs[: int(0.6 * n)]},
        **{h: "val" for h in hhs[int(0.6 * n) : int(0.8 * n)]},
        **{h: "test" for h in hhs[int(0.8 * n) :]},
    }
    W, excl = build_windows(d)
    ext = W["raw_surplus_ratio"] <= -1
    excl["extreme_dissaving_surplus_le_-1"] = int(ext.sum())
    W = W.loc[~ext].reset_index(drop=True)
    W["split"] = W["hh"].map(split)
    T = transform(W)
    tr = W["split"] == "train"
    lo, hi = T[tr].quantile(0.01), T[tr].quantile(0.99)
    Tc = T.clip(lo, hi, axis=1)
    mu, sd = Tc[tr].mean(), Tc[tr].std(ddof=0)
    Z = ((Tc - mu) / sd).values
    w = hh_weights(W)
    idx = {s: np.where(W["split"] == s)[0] for s in ["train", "val", "test"]}
    Ztr, wtr, Zva, wva = Z[idx["train"]], w[idx["train"]], Z[idx["val"]], w[idx["val"]]
    srng = np.random.default_rng(SEED + 1)
    sel = []
    tr_hh = W.loc[idx["train"], "hh"].values
    uh = np.unique(tr_hh)
    for k in range(2, 9):
        km = KMeans(k, n_init=50, random_state=SEED).fit(Ztr, sample_weight=wtr)
        base_val = km.predict(Zva)
        aris = []
        for b in range(30):
            bh = srng.choice(uh, size=len(uh), replace=True)
            bi = np.concatenate([np.where(tr_hh == h)[0] for h in bh])
            kb = KMeans(k, n_init=10, random_state=SEED + b).fit(Ztr[bi], sample_weight=wtr[bi])
            aris.append(adjusted_rand_score(base_val, kb.predict(Zva)))
        sil = wsil(Zva, base_val, wva, np.random.default_rng(SEED + 2))
        sel.append(
            {
                "k": k,
                "val_silhouette": round(sil, 4),
                "ari_mean": round(float(np.mean(aris)), 4),
                "ari_p10": round(float(np.percentile(aris, 10)), 4),
                "train_inertia": round(float(km.inertia_), 2),
            }
        )
    ok = [s for s in sel if s["ari_mean"] >= 0.85] or sel
    best = max(s["val_silhouette"] for s in ok)
    k4 = [s for s in sel if s["k"] == K_DESIGN][0]
    assert k4["ari_mean"] >= 0.85, "k=4 not stable enough; protocol v3 requires ARI>=0.85"
    k = K_DESIGN
    k_rule = "protocol_v3_design_k4 (user decision 2026-10-31; best stable-k silhouette reported for transparency)"
    km = KMeans(k, n_init=50, random_state=SEED).fit(Ztr, sample_weight=wtr)
    lab = km.predict(Z)
    dist = np.linalg.norm(Z - km.cluster_centers_[lab], axis=1)
    ood_thr = float(np.quantile(dist[idx["train"]], 0.95))
    test_sil = wsil(
        Z[idx["test"]], lab[idx["test"]], w[idx["test"]], np.random.default_rng(SEED + 3)
    )
    W["cluster"] = lab
    W["dist"] = dist
    prof = []
    for c in range(k):
        m = W["cluster"] == c
        mt = m & (W["split"] == "train")
        o = W.loc[m & W["drop_below_1m_next12"].notna()]
        ow = hh_weights(o) if len(o) else np.array([])
        q = lambda col: [round(float(x), 3) for x in W.loc[mt, col].quantile([0.25, 0.5, 0.75])]
        prof.append(
            {
                "cluster": c,
                "train_share_hh_weighted": round(
                    float(w[idx["train"]][lab[idx["train"]] == c].sum() / w[idx["train"]].sum()), 4
                ),
                "train_windows": int(mt.sum()),
                "train_households": int(W.loc[mt, "hh"].nunique()),
                "test_share_hh_weighted": round(
                    float(w[idx["test"]][lab[idx["test"]] == c].sum() / w[idx["test"]].sum()), 4
                ),
                "median_iqr_raw": {f: q("raw_" + f) for f in FEATS},
                "centroid_z": dict(
                    zip(FEATS, [round(float(x), 3) for x in km.cluster_centers_[c]])
                ),
                "drop_below_1m_next12_all_splits": {
                    "windows": int(len(o)),
                    "households": int(o["hh"].nunique()) if len(o) else 0,
                    "share_hh_weighted": (
                        round(
                            float((ow * o["drop_below_1m_next12"].astype(float)).sum() / ow.sum()),
                            4,
                        )
                        if len(o)
                        else None
                    ),
                },
            }
        )
    med = {p["cluster"]: {f: p["median_iqr_raw"][f][1] for f in FEATS} for p in prof}
    names = {}
    c_buf = max(med, key=lambda c: med[c]["buffer_months"])
    names[c_buf] = ("high_buffer", "ออมได้ มีเงินสำรองสูง")
    rest = [c for c in med if c not in names]
    c_debt = max(rest, key=lambda c: med[c]["debt_income"])
    names[c_debt] = ("high_debt", "ภาระหนี้สูงเทียบรายได้")
    rest = [c for c in med if c not in names]
    c_def = min(rest, key=lambda c: med[c]["surplus_ratio"])
    names[c_def] = ("spending_over_income", "รายจ่ายใกล้หรือเกินรายได้")
    rest = [c for c in med if c not in names]
    names[rest[0]] = ("thin_buffer", "ออมได้ แต่เงินสำรองบาง")
    assert (
        med[c_def]["surplus_ratio"] < 0.2 and med[rest[0]]["surplus_ratio"] > 0.3
    ), "naming rule assumptions failed"
    for p in prof:
        p["key"], p["name_th"] = names[p["cluster"]]
    # temporal persistence: same household, consecutive windows (24 months apart)
    s = W.sort_values(["hh", "ref"])
    s["next"] = s.groupby("hh")["cluster"].shift(-1)
    s["nref"] = s.groupby("hh")["ref"].shift(-1)
    pp = s[(s["nref"] - s["ref"]) == 24]
    persistence = round(float((pp["cluster"] == pp["next"]).mean()), 4)
    model = {
        "version": MODEL_VERSION,
        "transfer_column": TRANSFER_COL,
        "k": k,
        "features": FEATS,
        "transform": {
            "surplus_ratio": "clip(-1,1)",
            "buffer_months": "log1p(max(0,x))",
            "networth_income": "sign(x)*log1p(|x|)",
            "debt_income": "log1p(max(0,x))",
        },
        "clip_lo": {f: round(float(lo[f]), 6) for f in FEATS},
        "clip_hi": {f: round(float(hi[f]), 6) for f in FEATS},
        "mean": {f: round(float(mu[f]), 6) for f in FEATS},
        "sd": {f: round(float(sd[f]), 6) for f in FEATS},
        "centroids": [[round(float(x), 6) for x in c] for c in km.cluster_centers_],
        "ood_distance_p95": round(ood_thr, 6),
        "profiles": prof,
        "source_sha256": sha,
        "protocol_sha256": proto_hash,
    }
    report = {
        "source_sha256": sha,
        "protocol_sha256": proto_hash,
        "transfer_column": {"name": TRANSFER_COL, "use": "negative part = gifts/transfers given out"},
        "versions": {
            "sklearn": __import__("sklearn").__version__,
            "numpy": np.__version__,
            "pandas": pd.__version__,
        },
        "households": int(n),
        "windows_built": int(len(W)),
        "exclusions": excl,
        "split_windows": {s2: int(len(v)) for s2, v in idx.items()},
        "split_households": {s2: int(W.loc[v, "hh"].nunique()) for s2, v in idx.items()},
        "selection": sel,
        "chosen_k": k,
        "k_rule_applied": k_rule,
        "best_val_silhouette_stable_k": best,
        "test_silhouette": round(test_sil, 4),
        "ood_distance_p95": round(ood_thr, 4),
        "test_share_ood": round(float((dist[idx["test"]] > ood_thr).mean()), 4),
        "temporal_persistence_24m": persistence,
        "temporal_pairs": int(len(pp)),
        "profiles": prof,
    }
    json.dump(
        model, open(os.path.join(out, "behaviour_model.json"), "w"), ensure_ascii=False, indent=1
    )
    json.dump(
        report, open(os.path.join(out, "training_report.json"), "w"), ensure_ascii=False, indent=1
    )
    print(
        json.dumps(
            {
                k2: report[k2]
                for k2 in [
                    "windows_built",
                    "exclusions",
                    "split_windows",
                    "split_households",
                    "selection",
                    "chosen_k",
                    "test_silhouette",
                    "test_share_ood",
                    "temporal_persistence_24m",
                ]
            },
            indent=1,
        )
    )
    for p in prof:
        print(
            p["cluster"],
            p["train_share_hh_weighted"],
            p["median_iqr_raw"],
            p["drop_below_1m_next12_all_splits"],
        )


if __name__ == "__main__":
    main()
