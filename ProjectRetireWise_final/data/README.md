# ข้อมูลที่หน้าเว็บใช้ (data/)

แต่ละไฟล์เป็น `.js` ที่ประกาศตัวแปร 1 ตัว (`var RW_... = {JSON};`) เพื่อให้เปิด `index.html` จากไฟล์ได้เลยโดยไม่ต้องมี server
ข้อมูลเหล่านี้ใช้แสดงประกอบและจัดกลุ่มเท่านั้น ระดับความพร้อม 1–4 คำนวณจากสูตรใน `js/core/finance.js` ไม่ได้มาจาก ML

## data/trained/ — ผลเทรนโมเดลจาก Colab

| ไฟล์ | ตัวแปร | คืออะไร | สคริปต์ที่เทรน |
| --- | --- | --- | --- |
| `behaviour_model.js` | `RW_BEHAVIOUR_MODEL` | โมเดล K-Means (K=4) กลุ่มพฤติกรรมการเงิน | `colab/behaviour_kmeans/train_kmeans.py` |
| `behaviour_report.js` | `RW_BEHAVIOUR_REPORT` | รายงานผลเทรนโมเดลข้างบน (`training_report.json`) | `colab/behaviour_kmeans/train_kmeans.py` |
| `townsend_reference.js` | `RW_TOWNSEND_V6_DATA` | ฐานอ้างอิงเงินฝากต่อรายจ่ายของครัวเรือนชนบท (หน้าเว็บใช้ค่ากลางเงินสำรองฉุกเฉิน `deposit_reserve.median`) | `colab/townsend_reference/run_research.py` |

## data/reference/ — ข้อมูลอ้างอิงจากรายงานทางการ

| ไฟล์ | ตัวแปร | คืออะไร | ที่มา |
| --- | --- | --- | --- |
| `inflation.js` | `RW_INFLATION` | สมมติฐานเงินเฟ้อ ค่าตั้งต้น 2% และช่วงทดสอบ ±1 จุด | กรอบเป้าหมายเงินเฟ้อ 1–3% ของ ธปท. (ตั้งค่าเอง) |
| `ses_reference.js` | `RW_SES_DATA` | ตารางค่าใช้จ่ายครัวเรือน ค.7 และ ค.9 | รายงาน SES 2568 สำนักงานสถิติแห่งชาติ (`docs/references/SES_2568_report.pdf`) |
| `findex_age.js` | `RW_FINDEX_AGE` | การออมเพื่อวัยเกษียณของคนไทยแยกช่วงอายุ | World Bank Global Findex 2025 (`colab/reference_data/build_findex_reference.py`) |

## อัปเดตข้อมูลหลังเทรนใหม่

```
python colab/export_to_web.py <ไฟล์ JSON ที่ได้> data/trained/<ไฟล์>.js <ตัวแปรตามตาราง>
```

เช่น `python colab/export_to_web.py training_report.json data/trained/behaviour_report.js RW_BEHAVIOUR_REPORT`
แล้วรัน `npm test` และรีเฟรชหน้าเว็บ (ไม่ต้อง build)

## ข้อมูลดิบ (ไม่ได้อยู่ในโปรเจกต์)

- **Townsend Thai Monthly Survey (Month 0–160)** ไฟล์ `Townsend_aggregate.dta` วางไว้ที่ `colab/raw/`
  ดาวน์โหลดจาก Harvard Dataverse DOI [10.7910/DVN/SJIYDT](https://dataverse.harvard.edu/dataset.xhtml?persistentId=doi:10.7910/DVN/SJIYDT)
  สัญญาอนุญาต CC0 1.0 · SHA256 `afb623685d16cc0f9fb3aa60a988f9fbc5f7afd40f99e5c6c0757516611baf21`
- **Findex 2025** ไฟล์ microdata ของประเทศไทย ระบุ path ตอนรัน `build_findex_reference.py --source <ไฟล์>`
