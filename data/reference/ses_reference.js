// ตารางค่าใช้จ่ายครัวเรือน SES 2568 (ค.7, ค.9)
// ที่มา: docs/references/SES_2568_report.pdf
var RW_SES_DATA = {
 "schema_version": 1,
 "source": {
  "title": "การสำรวจภาวะเศรษฐกิจและสังคมของครัวเรือน พ.ศ. 2568",
  "publisher": "สำนักงานสถิติแห่งชาติ",
  "survey_year": 2025,
  "published_year": 2026,
  "sha256": "f351ab9369c6e5d992443fc02afec794b1462e28af9a04dfcb48694ee69f7a8e",
  "table": "ค.7",
  "printed_pages": [
   176,
   177,
   178
  ],
  "pdf_pages": [
   200,
   201,
   202
  ],
  "unit": "THB per household per month",
  "statistic": "published survey-weighted mean",
  "population": "private households in survey coverage, all ages; not retirement-only",
  "source_note_th": "ถอดจากรายงานฉบับสมบูรณ์ที่ผู้ใช้ให้มา ตรวจตัวเลขพร้อมหัวตารางและเชิงอรรถ"
 },
 "groups": {
  "national": {
   "label_th": "ทั่วประเทศ",
   "axis": "national",
   "metrics": {
    "total_expenditure": 22420,
    "consumption_expenditure": 19482,
    "food_non_alcoholic_beverages": 7993,
    "housing_total": 4753,
    "imputed_rent": 2397,
    "actual_rent": 579,
    "utilities": 1170,
    "communication": 818,
    "transport_excluding_communication": 3430,
    "healthcare": 276,
    "family_transfers": 1102
   }
  },
  "greater_bangkok": {
   "label_th": "กรุงเทพฯ นนทบุรี ปทุมธานี สมุทรปราการ",
   "axis": "region",
   "metrics": {
    "total_expenditure": 30674,
    "consumption_expenditure": 26420,
    "food_non_alcoholic_beverages": 10262,
    "housing_total": 7052,
    "imputed_rent": 3311,
    "actual_rent": 1356,
    "utilities": 1530,
    "communication": 1195,
    "transport_excluding_communication": 4704,
    "healthcare": 359,
    "family_transfers": 1895
   }
  },
  "central": {
   "label_th": "ภาคกลาง (ไม่รวมกรุงเทพฯ และ 3 จังหวัดข้างต้น)",
   "axis": "region",
   "metrics": {
    "total_expenditure": 23065,
    "consumption_expenditure": 19639,
    "food_non_alcoholic_beverages": 7834,
    "housing_total": 4606,
    "imputed_rent": 2148,
    "actual_rent": 644,
    "utilities": 1274,
    "communication": 847,
    "transport_excluding_communication": 3776,
    "healthcare": 271,
    "family_transfers": 1405
   }
  },
  "north": {
   "label_th": "ภาคเหนือ",
   "axis": "region",
   "metrics": {
    "total_expenditure": 17849,
    "consumption_expenditure": 15841,
    "food_non_alcoholic_beverages": 6749,
    "housing_total": 3823,
    "imputed_rent": 2149,
    "actual_rent": 174,
    "utilities": 982,
    "communication": 634,
    "transport_excluding_communication": 2379,
    "healthcare": 316,
    "family_transfers": 577
   }
  },
  "northeast": {
   "label_th": "ภาคตะวันออกเฉียงเหนือ",
   "axis": "region",
   "metrics": {
    "total_expenditure": 17957,
    "consumption_expenditure": 15959,
    "food_non_alcoholic_beverages": 6977,
    "housing_total": 3762,
    "imputed_rent": 2175,
    "actual_rent": 133,
    "utilities": 955,
    "communication": 621,
    "transport_excluding_communication": 2626,
    "healthcare": 171,
    "family_transfers": 475
   }
  },
  "south": {
   "label_th": "ภาคใต้",
   "axis": "region",
   "metrics": {
    "total_expenditure": 21854,
    "consumption_expenditure": 19013,
    "food_non_alcoholic_beverages": 8031,
    "housing_total": 4277,
    "imputed_rent": 2069,
    "actual_rent": 531,
    "utilities": 1033,
    "communication": 747,
    "transport_excluding_communication": 3553,
    "healthcare": 298,
    "family_transfers": 1097
   }
  },
  "municipal": {
   "label_th": "ในเขตเทศบาลทั้งประเทศ",
   "axis": "area",
   "metrics": {
    "total_expenditure": 25557,
    "consumption_expenditure": 22007,
    "food_non_alcoholic_beverages": 8803,
    "housing_total": 5618,
    "imputed_rent": 2631,
    "actual_rent": 983,
    "utilities": 1300,
    "communication": 937,
    "transport_excluding_communication": 3812,
    "healthcare": 316,
    "family_transfers": 1489
   }
  },
  "nonmunicipal": {
   "label_th": "นอกเขตเทศบาลทั้งประเทศ",
   "axis": "area",
   "metrics": {
    "total_expenditure": 19608,
    "consumption_expenditure": 17218,
    "food_non_alcoholic_beverages": 7267,
    "housing_total": 3978,
    "imputed_rent": 2187,
    "actual_rent": 217,
    "utilities": 1053,
    "communication": 711,
    "transport_excluding_communication": 3088,
    "healthcare": 240,
    "family_transfers": 755
   }
  }
 },
 "metric_definitions": {
  "total_expenditure": {
   "label_th": "รายจ่ายรวม",
   "description_th": "รายจ่ายดำรงชีพทั้งหมดตามนิยาม SES รวมเงินสด/ไม่เป็นเงินสดและค่าเช่าประเมิน ไม่รวมเงินออมและการสะสมทุนตามเชิงอรรถ ไม่ใช่ยอดเงินสดที่แผนต้องจ่าย",
   "table": "ค.7",
   "printed_page": 176,
   "pdf_page": 200,
   "derived": false
  },
  "consumption_expenditure": {
   "label_th": "รายจ่ายเพื่อการบริโภค",
   "description_th": "รวมสินค้าและบริการบริโภคตามนิยาม SES ซึ่งอาจได้มาโดยไม่จ่ายเงิน ไม่ใช่ค่าใช้จ่ายเงินสดทั้งหมด",
   "table": "ค.7",
   "printed_page": 176,
   "pdf_page": 200,
   "derived": false
  },
  "food_non_alcoholic_beverages": {
   "label_th": "อาหารและเครื่องดื่มไม่มีแอลกอฮอล์",
   "description_th": "รวมอาหารปรุงที่บ้าน อาหารสำเร็จรูป และเครื่องดื่มไม่มีแอลกอฮอล์ รวมมูลค่าที่ได้มาโดยไม่ซื้อ ไม่รวมแอลกอฮอล์และยาสูบ",
   "table": "ค.7",
   "printed_page": 176,
   "pdf_page": 200,
   "derived": false
  },
  "housing_total": {
   "label_th": "ที่อยู่อาศัยและการดำเนินการในบ้าน",
   "description_th": "รวมค่าเช่าจริง ค่าเช่าประเมินบ้านตนเอง/อยู่ฟรี ซ่อมบ้าน เครื่องแต่งบ้าน ค่าน้ำไฟ เชื้อเพลิง และบริการครัวเรือน ไม่ใช่ยอดค่าน้ำไฟอย่างเดียว",
   "table": "ค.7",
   "printed_page": 176,
   "pdf_page": 200,
   "derived": false
  },
  "imputed_rent": {
   "label_th": "ค่าเช่าบ้านประเมิน",
   "description_th": "ค่าเช่าประเมินบ้านที่ไม่เสียเงินจริง รวมบ้านของตนเอง เป็นส่วนหนึ่งของ housing_total ไม่ใช่รายจ่ายเงินสดที่ต้องบวกในแผน",
   "table": "ค.7",
   "printed_page": 176,
   "pdf_page": 200,
   "derived": false
  },
  "actual_rent": {
   "label_th": "ค่าเช่าที่จ่ายจริง",
   "description_th": "ค่าเฉลี่ยค่าเช่าที่อยู่อาศัยต่อครัวเรือนทั้งหมดในกลุ่ม รวมผู้ไม่ได้เช่า ไม่ใช่ราคาค่าเช่าตลาดหรือค่าเฉลี่ยเฉพาะผู้เช่า",
   "table": "ค.7",
   "printed_page": 176,
   "pdf_page": 200,
   "derived": false
  },
  "utilities": {
   "label_th": "เชื้อเพลิง แสงสว่าง และน้ำ",
   "description_th": "เฉพาะหมวดย่อยเชื้อเพลิง แสงสว่าง และน้ำ เป็นส่วนหนึ่งของ housing_total",
   "table": "ค.7",
   "printed_page": 176,
   "pdf_page": 200,
   "derived": false
  },
  "communication": {
   "label_th": "การสื่อสาร",
   "description_th": "หมวดสื่อสาร เป็นส่วนหนึ่งของยอดการเดินทางและการสื่อสารในตารางต้นทาง",
   "table": "ค.7",
   "printed_page": 177,
   "pdf_page": 201,
   "derived": false
  },
  "transport_excluding_communication": {
   "label_th": "การเดินทางและยานพาหนะ ไม่รวมสื่อสาร",
   "description_th": "คำนวณจากยอดการเดินทางและการสื่อสารลบการสื่อสาร รวมค่าซื้อยานพาหนะ ซ่อมบำรุง เดินทางประจำ และท่องเที่ยว ยอดปัดเศษอาจต่างจากการรวมหมวดย่อย 1 บาท",
   "table": "ค.7",
   "printed_page": 177,
   "pdf_page": 201,
   "derived": true,
   "formula": "published_transport_and_communication - communication",
   "published_transport_and_communication": [
    4248,
    5899,
    4623,
    3013,
    3247,
    4300,
    4749,
    3799
   ]
  },
  "healthcare": {
   "label_th": "เวชภัณฑ์และค่ารักษาพยาบาล",
   "description_th": "รวมยาและค่ารักษาผู้ป่วยนอก/ในตามนิยาม SES ไม่รวมเบี้ยประกันสุขภาพในหมวดนี้ ไม่ใช่งบสุขภาพที่เหมาะกับผู้เกษียณแต่ละคน",
   "table": "ค.7",
   "printed_page": 177,
   "pdf_page": 201,
   "derived": false
  },
  "family_transfers": {
   "label_th": "เงินและสิ่งของส่งนอกครัวเรือน",
   "description_th": "รวมมูลค่าเงินและสิ่งของที่ส่งให้บุคคลนอกครัวเรือน ไม่ใช่เฉพาะเงินสด และไม่จำเป็นต้องเป็นญาติเท่านั้น",
   "table": "ค.7",
   "printed_page": 178,
   "pdf_page": 202,
   "derived": false
  }
 },
 "limitations": [
  "ค่าเฉลี่ยครัวเรือน ไม่ใช่ค่ามัธยฐาน งบที่ควรใช้ หรือเป้าหมายเกษียณ",
  "รวมเงินสดและรายการไม่เป็นเงินสดตามนิยาม SES; ห้ามใช้แทนกระแสเงินสดผู้ใช้โดยตรง",
  "ภาคกับเขตเทศบาลเป็นการแจกแจงคนละชุด ไม่ใช่ข้อมูลภาคไขว้เขตเทศบาล",
  "ข้อมูลไม่มีรายจ่ายไขว้ตามอายุ ขนาดครัวเรือน และภูมิภาคพร้อมกันในตารางนี้",
  "ไม่ใช้ค่าเฉลี่ย SES เปลี่ยนแผนหรือกำหนดยอดออมให้ผู้ใช้อัตโนมัติ",
  "ห้ามถือว่ารายจ่ายที่ต่ำหรือสูงกว่าค่าเฉลี่ยเป็นระดับความพร้อมเกษียณ",
  "ตารางปัดเศษแต่ละจำนวนอิสระ ผลรวมหมวดย่อยอาจต่างจากยอดรวมเล็กน้อย",
  "ค่า healthcare ไม่รวมเบี้ยประกัน ไม่ใช่ราคาเบี้ยประกันหรือค่าใช้จ่ายผู้สูงวัยโดยเฉพาะ"
 ],
 "expense_bands_by_region": {
  "source": {
   "table": "ค.9",
   "printed_page": 182,
   "pdf_page": 206,
   "unit": "percent of households in the reference region",
   "basis": "total monthly household economic expenditure; not personal cash spending",
   "not_exact_percentiles": true
  },
  "bands": [
   {
    "id": "under_3001",
    "label_th": "ต่ำกว่า 3,001 บาท",
    "lower_inclusive": 0,
    "upper_inclusive": 3000
   },
   {
    "id": "3001_5000",
    "label_th": "3,001–5,000 บาท",
    "lower_inclusive": 3001,
    "upper_inclusive": 5000
   },
   {
    "id": "5001_10000",
    "label_th": "5,001–10,000 บาท",
    "lower_inclusive": 5001,
    "upper_inclusive": 10000
   },
   {
    "id": "10001_15000",
    "label_th": "10,001–15,000 บาท",
    "lower_inclusive": 10001,
    "upper_inclusive": 15000
   },
   {
    "id": "15001_30000",
    "label_th": "15,001–30,000 บาท",
    "lower_inclusive": 15001,
    "upper_inclusive": 30000
   },
   {
    "id": "30001_50000",
    "label_th": "30,001–50,000 บาท",
    "lower_inclusive": 30001,
    "upper_inclusive": 50000
   },
   {
    "id": "50001_100000",
    "label_th": "50,001–100,000 บาท",
    "lower_inclusive": 50001,
    "upper_inclusive": 100000
   },
   {
    "id": "over_100000",
    "label_th": "มากกว่า 100,000 บาท",
    "lower_exclusive": 100000,
    "upper_inclusive": null
   }
  ],
  "groups": {
   "national": {
    "percentages": [
     0.1,
     1.3,
     14.7,
     22.3,
     40.2,
     16,
     5,
     0.5
    ],
    "printed_zero_markers": {}
   },
   "greater_bangkok": {
    "percentages": [
     0,
     0.1,
     3.5,
     14.1,
     44,
     25.9,
     11.3,
     1.2
    ],
    "printed_zero_markers": {
     "under_3001": "0w"
    }
   },
   "central": {
    "percentages": [
     0.1,
     1,
     11.7,
     19.6,
     44.5,
     18.1,
     4.6,
     0.4
    ],
    "printed_zero_markers": {}
   },
   "north": {
    "percentages": [
     0.1,
     2.7,
     24.5,
     26.2,
     34.3,
     9.7,
     2.4,
     0.2
    ],
    "printed_zero_markers": {}
   },
   "northeast": {
    "percentages": [
     0.2,
     1.8,
     20.7,
     29.1,
     36.1,
     9.7,
     2.4,
     0.2
    ],
    "printed_zero_markers": {}
   },
   "south": {
    "percentages": [
     0,
     1,
     14.7,
     22.9,
     41.2,
     15.9,
     4,
     0.3
    ],
    "printed_zero_markers": {
     "under_3001": "0Rd"
    }
   }
  },
  "zero_marker_meanings": {
   "0w": "sample survey value is zero; not proof of impossible population occurrence",
   "0Rd": "rounded data to zero; not literal zero"
  },
  "classification_note_th": "รายงานแสดงช่วงเป็นจำนวนบาทเต็ม หากเงินกรอกมีสตางค์ต้องกำหนดวิธีปัดก่อนจัดช่วงอย่างเปิดเผย ไม่อนุมานเปอร์เซ็นไทล์หรือเกณฑ์ดี–แย่จากช่วง",
  "rounding_note_th": "ผลรวมร้อยละอาจไม่เป็น 100.0 เพราะปัดแต่ละค่าอิสระ ไม่ปรับตัวเลขที่ถอดให้รวมเป็น 100 โดยไม่บอก"
 }
};
if (typeof module !== 'undefined') module.exports = RW_SES_DATA;
