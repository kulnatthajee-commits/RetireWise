"""แปลงไฟล์ JSON ที่ได้จากการเทรนใน Colab เป็นไฟล์ data/*.js ที่หน้าเว็บโหลดได้ทันที

ใช้ใน Colab เซลล์สุดท้าย หรือในเครื่อง:
    python export_to_web.py training_report.json ../data/trained/behaviour_report.js RW_BEHAVIOUR_REPORT

อาร์กิวเมนต์: <ไฟล์ JSON ที่เทรนได้> <ไฟล์ .js ปลายทางใน data/> <ชื่อตัวแปรเดิมในไฟล์ปลายทาง>
(ชื่อตัวแปรของแต่ละไฟล์ดูได้ที่บรรทัด var ... ในไฟล์ data/ เดิม หรือใน data/README.md)
"""
import json
import sys
from pathlib import Path

source, target, name = sys.argv[1], Path(sys.argv[2]), sys.argv[3]
value = json.loads(Path(source).read_text(encoding='utf-8'))
old = target.read_text(encoding='utf-8').splitlines() if target.exists() else []
header = [line for line in old[:2] if line.startswith('//')] or [f'// ผลเทรนจาก Colab: {Path(source).name}']
target.write_text(
    '\n'.join(header)
    + f'\nvar {name} = {json.dumps(value, ensure_ascii=False, indent=1)};\n'
    + f"if (typeof module !== 'undefined') module.exports = {name};\n",
    encoding='utf-8',
)
print(f'เขียน {target} แล้ว')
