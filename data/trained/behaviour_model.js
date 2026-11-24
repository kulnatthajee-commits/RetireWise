// โมเดล K-Means (K=4) กลุ่มพฤติกรรมการเงิน
// ที่มา: colab/behaviour_kmeans/train_kmeans.py
var RW_BEHAVIOUR_MODEL = {
 "version": "townsend-kmeans-v8-family",
 "transfer_column": "agg_CF_14_1",
 "k": 4,
 "features": [
  "surplus_ratio",
  "buffer_months",
  "debt_income"
 ],
 "transform": {
  "surplus_ratio": "clip(-1,1)",
  "buffer_months": "log1p(max(0,x))",
  "networth_income": "sign(x)*log1p(|x|)",
  "debt_income": "log1p(max(0,x))"
 },
 "clip_lo": {
  "surplus_ratio": -0.911659,
  "buffer_months": 0.0,
  "debt_income": 0.0
 },
 "clip_hi": {
  "surplus_ratio": 0.91303,
  "buffer_months": 5.049996,
  "debt_income": 2.31279
 },
 "mean": {
  "surplus_ratio": 0.264449,
  "buffer_months": 1.472887,
  "debt_income": 0.602788
 },
 "sd": {
  "surplus_ratio": 0.450035,
  "buffer_months": 1.283677,
  "debt_income": 0.568943
 },
 "centroids": [
  [
   0.590084,
   -0.622547,
   -0.323164
  ],
  [
   -0.967878,
   -0.219878,
   1.714624
  ],
  [
   -1.295687,
   -0.415072,
   -0.337434
  ],
  [
   0.404114,
   1.259997,
   -0.376756
  ]
 ],
 "ood_distance_p95": 1.778832,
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
 ],
 "source_sha256": "afb623685d16cc0f9fb3aa60a988f9fbc5f7afd40f99e5c6c0757516611baf21",
 "protocol_sha256": "c4f69b766e2cbe2f6263bacde1310b6ab377738aa0d97888454d3e27833542ba"
};
if (typeof module !== 'undefined') module.exports = RW_BEHAVIOUR_MODEL;
