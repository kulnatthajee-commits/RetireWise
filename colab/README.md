# สคริปต์เทรนโมเดล (รันใน Google Colab)

ส่วนนี้ไม่จำเป็นต่อการเปิดเว็บ ใช้เมื่อต้องการเทรนโมเดลหรือสร้างข้อมูลอ้างอิงใหม่เท่านั้น
ผลลัพธ์ที่หน้าเว็บใช้อยู่ที่ `data/trained/` (รายละเอียดแต่ละไฟล์ดู [data/README.md](../data/README.md))

## ขั้นตอนใน Colab

1. อัปโหลดโฟลเดอร์ `colab/` ขึ้น Colab (หรือ Google Drive) และวางข้อมูลดิบ Townsend ที่ `colab/raw/Townsend_aggregate.dta`
2. ติดตั้งไลบรารี: `!pip install -r requirements.txt`
3. รันสคริปต์ตามตารางด้านล่าง (รันจากโฟลเดอร์ของสคริปต์)
4. แปลงไฟล์ JSON ที่ได้เป็นไฟล์หน้าเว็บ: `!python ../export_to_web.py <ไฟล์ JSON> <ไฟล์ปลายทางใน data/> <ตัวแปร>`
5. ดาวน์โหลดไฟล์ `.js` ที่ได้มาวางทับใน `data/` ของโปรเจกต์ แล้วรัน `npm test`

| โฟลเดอร์ | ทำอะไร | คำสั่ง | ไฟล์ผลลัพธ์ → ไฟล์หน้าเว็บ (ตัวแปร) |
| --- | --- | --- | --- |
| `behaviour_kmeans/` | K-Means K=4 กลุ่มพฤติกรรมการเงิน | `python train_kmeans.py --source ../raw/Townsend_aggregate.dta --out-dir .` | `behaviour_model.json` → `trained/behaviour_model.js` (`RW_BEHAVIOUR_MODEL`), `training_report.json` → `trained/behaviour_report.js` (`RW_BEHAVIOUR_REPORT`) |
| `townsend_reference/` | ฐานอ้างอิงเงินฝากต่อรายจ่าย | `python run_research.py` | `townsend-reference.json` → `trained/townsend_reference.js` (`RW_TOWNSEND_V6_DATA`) |
| `reference_data/` | ข้อมูล Findex การออมเพื่อวัยเกษียณ | `python build_findex_reference.py --source <ไฟล์ Findex>` | `findex-age-reference.json` → `reference/findex_age.js` (`RW_FINDEX_AGE`) |

## ฟีเจอร์เงินเหลือต่อรายได้ (protocol v4)

สูตรตอนเทรนตรงกับเว็บแล้ว: (รายได้สุทธิ − รายจ่ายบริโภค − เงินโอน/ของขวัญที่ให้ออกไป) ÷ รายได้สุทธิ
เทียบกับเว็บ (รายรับสุทธิ − ค่าใช้จ่าย − ส่งให้ครอบครัว) ÷ รายรับสุทธิ

Townsend ไม่มีคอลัมน์ "เงินโอนออก" แยก ตามคู่มือ Financial Account User's Manual ของขวัญและเงินที่ให้คนนอกครัวเรือน
บันทึกเป็นการลดลงของส่วนทุน (Contributed Capital) จึงใช้ส่วนที่ติดลบของ `agg_CF_14_1` (เดือนที่ไม่มีข้อมูล = 0)
ค่านี้รวมทรัพย์สินที่สมาชิกนำติดตัวเมื่อย้ายออกด้วย จึงเป็นค่าประมาณ

ถ้าเทรนใหม่ ให้นำ `behaviour_model.js` / `behaviour_report.js` ไปวางทับใน `data/trained/`
และรัน `python behaviour_kmeans/make_parity.py` เพื่อสร้างไฟล์เทสต์ parity ใหม่ก่อนรัน `npm test`

## เรื่อง K ของกลุ่มพฤติกรรม

กฎ silhouette เลือก K=2 แต่โปรเจกต์เลือกใช้ K=4 เพื่อให้แยกพฤติกรรมได้ละเอียดพอจะอธิบายผู้ใช้
กลุ่มนี้ใช้อธิบายพฤติกรรมเท่านั้น ไม่ใช่ระดับความพร้อมเกษียณ (ระดับ 1–4 มาจากสูตรคำนวณ)

## ไฟล์อื่นในโฟลเดอร์

- `parity_fixtures.json` ค่าทำนายจาก Python ใช้ในเทสต์ เพื่อเช็กว่าโค้ด JavaScript ให้ผลตรงกับ Python
  (`behaviour_kmeans/make_parity.py` สร้างไฟล์นี้ใหม่จาก `data/trained/behaviour_model.js`)
- `protocol.json` ค่าที่กำหนดไว้ก่อนเทรน (seed, ฟีเจอร์, เกณฑ์คัดข้อมูล)
