// ฐานอ้างอิงเงินฝากต่อรายจ่ายครัวเรือนชนบท
// ที่มา: colab/townsend_reference/run_research.py
var RW_TOWNSEND_V6_DATA = {
 "schema_version": 1,
 "source": {
  "title": "Townsend Thai Monthly Survey Household Financial Accounting (Month 0–160)",
  "publisher": "Townsend Thai Project",
  "sha256": "afb623685d16cc0f9fb3aa60a988f9fbc5f7afd40f99e5c6c0757516611baf21",
  "population_th": "ตัวอย่างครัวเรือนชนบทในอดีต 4 จังหวัด ไม่ใช่ตัวแทนครัวเรือนไทยทั้งหมด ไม่มีตัวแปรอายุ",
  "unit": "dimensionless within-file ratios; source stock divided by same-file mean monthly flow",
  "currency_price_base_certified": false,
  "cash_in_hand_used_as_reserve": false,
  "reserve_numerator": {
   "column": "agg_BS_03",
   "label": "Deposits at Financial Institutions"
  },
  "cash_consumption_denominator": {
   "column": "agg_IS_29_2",
   "label": "Consumption Expenditure"
  },
  "net_income": {
   "column": "agg_IS_28",
   "label": "Total Net Income"
  },
  "url": "https://townsend-thai.mit.edu/data-archive/",
  "manual": "thai_training_sources_2026_10_18/references/Townsend_Financial_Account_Manual.pdf"
 },
 "window": {
  "anchor_month": 160,
  "past_months": [
   149,
   160
  ],
  "one_observation_per_household": true,
  "requires_complete_positive_cash_consumption": true
 },
 "deposit_reserve": {
  "n": 676,
  "median": 2.7312700748443604,
  "p25": 0.5946766138076782,
  "p75": 11.127822637557983,
  "below_one_month_percent": 31.21301775147929,
  "below_three_month_percent": 51.62721893491125,
  "bands": [
   {
    "lower_inclusive": 0,
    "upper_exclusive": 0.25,
    "count": 128,
    "percent": 18.93491124260355,
    "cumulative_lower_percent": 0,
    "cumulative_upper_percent": 18.93491124260355
   },
   {
    "lower_inclusive": 0.25,
    "upper_exclusive": 0.5,
    "count": 33,
    "percent": 4.881656804733728,
    "cumulative_lower_percent": 18.93491124260355,
    "cumulative_upper_percent": 23.816568047337277
   },
   {
    "lower_inclusive": 0.5,
    "upper_exclusive": 1,
    "count": 50,
    "percent": 7.396449704142012,
    "cumulative_lower_percent": 23.816568047337277,
    "cumulative_upper_percent": 31.21301775147929
   },
   {
    "lower_inclusive": 1,
    "upper_exclusive": 2,
    "count": 83,
    "percent": 12.278106508875739,
    "cumulative_lower_percent": 31.21301775147929,
    "cumulative_upper_percent": 43.49112426035503
   },
   {
    "lower_inclusive": 2,
    "upper_exclusive": 3,
    "count": 55,
    "percent": 8.136094674556213,
    "cumulative_lower_percent": 43.49112426035503,
    "cumulative_upper_percent": 51.62721893491124
   },
   {
    "lower_inclusive": 3,
    "upper_exclusive": 6,
    "count": 83,
    "percent": 12.278106508875739,
    "cumulative_lower_percent": 51.62721893491124,
    "cumulative_upper_percent": 63.90532544378698
   },
   {
    "lower_inclusive": 6,
    "upper_exclusive": 12,
    "count": 85,
    "percent": 12.57396449704142,
    "cumulative_lower_percent": 63.90532544378698,
    "cumulative_upper_percent": 76.4792899408284
   },
   {
    "lower_inclusive": 12,
    "upper_exclusive": 24,
    "count": 60,
    "percent": 8.875739644970414,
    "cumulative_lower_percent": 76.4792899408284,
    "cumulative_upper_percent": 85.3550295857988
   },
   {
    "lower_inclusive": 24,
    "upper_exclusive": 60,
    "count": 61,
    "percent": 9.023668639053255,
    "cumulative_lower_percent": 85.3550295857988,
    "cumulative_upper_percent": 94.37869822485206
   },
   {
    "lower_inclusive": 60,
    "upper_exclusive": 120,
    "count": 25,
    "percent": 3.698224852071006,
    "cumulative_lower_percent": 94.37869822485206,
    "cumulative_upper_percent": 98.07692307692307
   },
   {
    "lower_inclusive": 120,
    "upper_exclusive": null,
    "count": 13,
    "percent": 1.9230769230769231,
    "cumulative_lower_percent": 98.07692307692307,
    "cumulative_upper_percent": 99.99999999999999
   }
  ]
 },
 "income_volatility": {
  "n": 676,
  "median": 1.9743192540718435,
  "p25": 0.6077970983432613,
  "p75": 5.563837089501049,
  "groups": [
   {
    "id": "agriculture",
    "label_th": "เกษตร (รายรับจากเพาะปลูก ปศุสัตว์ ประมงรวมกัน)",
    "n": 309,
    "median": 4.739765589895721,
    "p25": 2.1678481417125313,
    "p75": 8.23392579679948,
    "suppressed": false
   },
   {
    "id": "business",
    "label_th": "ธุรกิจ",
    "n": 78,
    "median": 1.7148270195558821,
    "p25": 0.7304864209533353,
    "p75": 2.9586573588243423,
    "suppressed": false
   },
   {
    "id": "labor",
    "label_th": "แรงงานรับจ้าง",
    "n": 226,
    "median": 0.7456444156969142,
    "p25": 0.33816943436848923,
    "p75": 1.7877107868004525,
    "suppressed": false
   },
   {
    "id": "other",
    "label_th": "รายรับอื่น",
    "n": 43,
    "median": 0.289647148588979,
    "p25": 0.09797512375744687,
    "p75": 0.9137613018576727,
    "suppressed": false
   }
  ]
 },
 "reference_exclusions": {
  "incomplete_or_nonpositive_reference_consumption_or_deposit": 124
 },
 "income_source_definition_th": "จัดกลุ่มจากรายรับก่อนหักต้นทุนเฉลี่ยย้อนหลัง 12 เดือนที่มากที่สุด ระหว่างเกษตร ธุรกิจ แรงงาน และอื่น ไม่ใช่แหล่งรายได้สุทธิหรือสัดส่วนรายได้ของผู้ใช้",
 "limitations_th": [
  "ค่าที่พบในตัวอย่างนี้ไม่ใช่เกณฑ์เงินสำรองที่ดีหรือเพียงพอ",
  "ช่วงใน histogram ให้เพียงขอบสะสม ไม่ใช่เปอร์เซ็นไทล์จุดเดียวของผู้ใช้",
  "เงินฝากไม่รวมเงินสดในมือที่ชุดบัญชีประมาณค่า และไม่เท่ากับสินทรัพย์พร้อมใช้ทั้งหมด",
  "ฐานหารคือรายจ่ายบริโภคที่เป็นเงินสดเฉลี่ย 12 เดือน ไม่ใช่ยอดรายจ่ายปัจจุบันโดยอัตโนมัติ",
  "ความผันผวนคือส่วนเบี่ยงเบนมาตรฐานของรายได้สุทธิ 12 เดือนหารรายจ่ายเฉลี่ย ไม่สามารถแทนด้วยคำตอบใกล้เคียงกันสามระดับ",
  "ข้อมูลรายได้สุทธิทางบัญชีไม่ใช่รายรับเงินสดทุกกรณี และข้อมูลมีความเสี่ยงด้านการรายงานรายจ่ายต่ำ",
  "หน่วยเงินและฐานราคาของ release ยังไม่ได้รับรองอย่างเป็นทางการ จึงไม่แสดงจำนวนเงินบาทอ้างอิง"
 ]
};
if (typeof module !== 'undefined') module.exports = RW_TOWNSEND_V6_DATA;
