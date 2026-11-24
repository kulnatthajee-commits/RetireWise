// กรณีอายุยืนกว่าแผน: ใช้สูตรเดิม เปลี่ยนเฉพาะอายุสิ้นสุดแผนเป็น 95 ปี
const assert = require('node:assert/strict');
const F = require('../js/core/finance.js');
const P = require('../js/core/planning.js');
const C = require('../js/core/career.js');
const clone = x => JSON.parse(JSON.stringify(x));

const plan = () => {
  const p = P.enableInflation(F.defaults());
  Object.assign(p, { cur: 35, ret: 60, end: 90, sav: 500000, mon: 7000, exp: 23000 });
  p.finance.autoDebt = false;
  p.career = { path: 'private', sso: { years: 25, wage: '' }, pvd: false, sev: { salary: '', years: '' }, elderly: true };
  C.syncCareer(p, 2026);
  return p;
};
const at95 = p => {
  const q = clone(p);
  q.end = 95;
  P.syncHousehold(q);
  C.syncCareer(q, 2026);
  return q;
};

const p = plan();
const base = F.calculate(p),
  longer = F.calculate(at95(p));
// อายุยืนขึ้น 5 ปี ต้องมีเงินมากขึ้น และเงินออมต้องไม่หมดช้ากว่าเดิม
assert.ok(longer.required > base.required, 'เงินที่ต้องมีต้องเพิ่มเมื่ออยู่นานขึ้น');
assert.ok(F.requiredContribution(at95(p)) >= F.requiredContribution(p), 'เงินออมต่อเดือนที่ต้องการต้องไม่ลดลง');
if (base.firstShortfall !== null && longer.firstShortfall !== null)
  assert.equal(longer.firstShortfall, base.firstShortfall, 'ถ้าเงินหมดก่อน 90 อยู่แล้ว อายุที่เงินหมดต้องเท่าเดิม');

// บำนาญและเบี้ยยังชีพต้องต่อไปจนถึงอายุ 95 ด้วย (สร้างแถวใหม่ตามอายุสิ้นสุดแผน)
const q = at95(p);
assert.equal(q.incomes.find(x => x.career === 'sso').end, 95, 'บำนาญประกันสังคมต่อถึง 95 ปี');
assert.equal(q.incomes.filter(x => x.career === 'elderly').at(-1).end, 95, 'เบี้ยยังชีพขั้นสุดท้ายต่อถึง 95 ปี');
assert.equal(p.incomes.find(x => x.career === 'sso').end, 90, 'แผนเดิมยังสิ้นสุดที่ 90');
assert.equal(p.end, 90, 'แผนเดิมต้องไม่ถูกแก้');

// แผนที่เงินพอถึง 90 พอดีแต่ไม่พอถึง 95
{
  const r = plan();
  Object.assign(r, { sav: 6000000, mon: 20000 });
  const a = F.calculate(r),
    b = F.calculate(at95(r));
  assert.ok(b.required >= a.required);
}
// อายุ 95 ผ่านการคำนวณภายใน (ช่วงกว้าง) แม้ช่องกรอกจำกัดที่ 90
assert.deepEqual(F.validate(q, null, { basic: true }), {});
assert.ok(F.validate(q).end, 'ช่องกรอกยังไม่รับ 95');
console.log('ผ่าน longevity (กรณีอายุยืนกว่าแผน)');
