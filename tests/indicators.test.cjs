// ตัวชี้วัดจากแผน: ต้นทุนของการรอ (เริ่มออมช้า) และข้อมูลที่ใช้คิดอัตราทดแทนรายได้
const assert = require('node:assert/strict');
const F = require('../js/core/finance.js');
const P = require('../js/core/planning.js');
const C = require('../js/core/career.js');

const plan = () => {
  const p = P.enableInflation(F.defaults());
  Object.assign(p, { cur: 30, ret: 60, end: 90, sav: 100000, mon: 3000, exp: 15000 });
  p.finance.autoDebt = false;
  p.career = { path: 'private', sso: { years: 30, wage: '' }, pvd: false, sev: { salary: '', years: '' }, elderly: true };
  C.syncCareer(p, 2026);
  return p;
};

// เริ่มออมช้าลง ต้องออมต่อเดือนมากขึ้นเรื่อย ๆ
const p = plan();
const now = F.requiredContribution(p),
  d5 = F.requiredContribution(p, { delayYears: 5 }),
  d10 = F.requiredContribution(p, { delayYears: 10 });
assert.ok(now > 0);
assert.ok(d5 > now, 'ช้า 5 ปีต้องออมมากกว่าตอนนี้');
assert.ok(d10 > d5, 'ช้า 10 ปีต้องออมมากกว่าช้า 5 ปี');
assert.equal(F.requiredContribution(p, { delayYears: 0 }), now, 'delay 0 เท่ากับแบบเดิม');
// เหลือเวลาก่อนเกษียณน้อยกว่าที่รอ: ไม่มีเดือนให้ออม
assert.equal(F.requiredContribution({ ...plan(), cur: 57 }, { delayYears: 5 }), null);

// อัตราทดแทนรายได้: เดือนแรกหลังเกษียณมีบำนาญประกันสังคม + เบี้ยยังชีพ และค่าใช้จ่ายปรับเงินเฟ้อแล้ว
{
  const b = F.buildSchedule(p),
    row = b.schedule[b.R];
  assert.equal(row.age, 60);
  assert.ok(row.income > 0 && row.expense > 15000);
  assert.ok(row.income / row.expense < 1);
}
console.log('ผ่าน indicators (ต้นทุนของการรอ / อัตราทดแทนรายได้)');
