// รายงานผลเทรนโมเดลกลุ่มพฤติกรรม
// ที่มา: colab/behaviour_kmeans/train_kmeans.py
var RW_BEHAVIOUR_REPORT = {
 "source_sha256": "afb623685d16cc0f9fb3aa60a988f9fbc5f7afd40f99e5c6c0757516611baf21",
 "protocol_sha256": "c4f69b766e2cbe2f6263bacde1310b6ab377738aa0d97888454d3e27833542ba",
 "transfer_column": {
  "name": "agg_CF_14_1",
  "use": "negative part = gifts/transfers given out"
 },
 "versions": {
  "sklearn": "1.9.1",
  "numpy": "2.5.3",
  "pandas": "3.0.5"
 },
 "households": 800,
 "windows_built": 2962,
 "exclusions": {
  "incomplete_flows": 548,
  "nonpositive_consumption": 132,
  "nonpositive_income": 479,
  "missing_balance": 1,
  "extreme_dissaving_surplus_le_-1": 678
 },
 "split_windows": {
  "train": 1780,
  "val": 566,
  "test": 616
 },
 "split_households": {
  "train": 420,
  "val": 136,
  "test": 142
 },
 "selection": [
  {
   "k": 2,
   "val_silhouette": 0.3681,
   "ari_mean": 0.9316,
   "ari_p10": 0.8899,
   "train_inertia": 859.03
  },
  {
   "k": 3,
   "val_silhouette": 0.3366,
   "ari_mean": 0.9296,
   "ari_p10": 0.8753,
   "train_inertia": 627.77
  },
  {
   "k": 4,
   "val_silhouette": 0.3231,
   "ari_mean": 0.9048,
   "ari_p10": 0.8432,
   "train_inertia": 498.28
  },
  {
   "k": 5,
   "val_silhouette": 0.3122,
   "ari_mean": 0.87,
   "ari_p10": 0.796,
   "train_inertia": 432.69
  },
  {
   "k": 6,
   "val_silhouette": 0.3015,
   "ari_mean": 0.7584,
   "ari_p10": 0.6734,
   "train_inertia": 389.87
  },
  {
   "k": 7,
   "val_silhouette": 0.2875,
   "ari_mean": 0.6569,
   "ari_p10": 0.4783,
   "train_inertia": 354.46
  },
  {
   "k": 8,
   "val_silhouette": 0.2895,
   "ari_mean": 0.5941,
   "ari_p10": 0.4314,
   "train_inertia": 322.66
  }
 ],
 "chosen_k": 4,
 "k_rule_applied": "protocol_v3_design_k4 (user decision 2026-10-31; best stable-k silhouette reported for transparency)",
 "best_val_silhouette_stable_k": 0.3681,
 "test_silhouette": 0.3128,
 "ood_distance_p95": 1.7788,
 "test_share_ood": 0.0633,
 "temporal_persistence_24m": 0.5933,
 "temporal_pairs": 1982,
 "profiles": [
  {
   "cluster": 0,
   "train_share_hh_weighted": 0.3779,
   "train_windows": 723,
   "train_households": 281,
   "test_share_hh_weighted": 0.3903,
   "median_iqr_raw": {
    "surplus_ratio": [
     0.385,
     0.532,
     0.681
    ],
    "buffer_months": [
     0.191,
     0.759,
     2.054
    ],
    "debt_income": [
     0.115,
     0.408,
     0.885
    ]
   },
   "centroid_z": {
    "surplus_ratio": 0.59,
    "buffer_months": -0.623,
    "debt_income": -0.323
   },
   "drop_below_1m_next12_all_splits": {
    "windows": 965,
    "households": 446,
    "share_hh_weighted": 0.5805
   },
   "key": "thin_buffer",
   "name_th": "ออมได้ แต่เงินสำรองบาง"
  },
  {
   "cluster": 1,
   "train_share_hh_weighted": 0.2042,
   "train_windows": 309,
   "train_households": 173,
   "test_share_hh_weighted": 0.1609,
   "median_iqr_raw": {
    "surplus_ratio": [
     -0.451,
     -0.134,
     0.16
    ],
    "buffer_months": [
     0.558,
     1.661,
     6.111
    ],
    "debt_income": [
     2.652,
     3.762,
     5.084
    ]
   },
   "centroid_z": {
    "surplus_ratio": -0.968,
    "buffer_months": -0.22,
    "debt_income": 1.715
   },
   "drop_below_1m_next12_all_splits": {
    "windows": 416,
    "households": 253,
    "share_hh_weighted": 0.4096
   },
   "key": "high_debt",
   "name_th": "ภาระหนี้สูงเทียบรายได้"
  },
  {
   "cluster": 2,
   "train_share_hh_weighted": 0.175,
   "train_windows": 274,
   "train_households": 177,
   "test_share_hh_weighted": 0.1843,
   "median_iqr_raw": {
    "surplus_ratio": [
     -0.549,
     -0.274,
     -0.045
    ],
    "buffer_months": [
     0.195,
     1.027,
     3.83
    ],
    "debt_income": [
     0.08,
     0.486,
     0.927
    ]
   },
   "centroid_z": {
    "surplus_ratio": -1.296,
    "buffer_months": -0.415,
    "debt_income": -0.337
   },
   "drop_below_1m_next12_all_splits": {
    "windows": 407,
    "households": 279,
    "share_hh_weighted": 0.5367
   },
   "key": "spending_over_income",
   "name_th": "รายจ่ายใกล้หรือเกินรายได้"
  },
  {
   "cluster": 3,
   "train_share_hh_weighted": 0.2429,
   "train_windows": 474,
   "train_households": 181,
   "test_share_hh_weighted": 0.2646,
   "median_iqr_raw": {
    "surplus_ratio": [
     0.284,
     0.508,
     0.703
    ],
    "buffer_months": [
     10.306,
     18.074,
     39.527
    ],
    "debt_income": [
     0.034,
     0.264,
     0.933
    ]
   },
   "centroid_z": {
    "surplus_ratio": 0.404,
    "buffer_months": 1.26,
    "debt_income": -0.377
   },
   "drop_below_1m_next12_all_splits": {
    "windows": 628,
    "households": 265,
    "share_hh_weighted": 0.0264
   },
   "key": "high_buffer",
   "name_th": "ออมได้ มีเงินสำรองสูง"
  }
 ]
};
if (typeof module !== 'undefined') module.exports = RW_BEHAVIOUR_REPORT;
