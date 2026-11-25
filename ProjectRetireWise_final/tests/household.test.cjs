'use strict';
// แผนครัวเรือน: สมาชิกในครอบครัวถูกแปลงเป็นแถวรายจ่ายหลังเกษียณ โดยเครื่องคำนวณไม่เปลี่ยน
const assert = require('node:assert/strict');
const P = require('../js/core/planning.js');
const Finance = require('../js/core/finance.js');

const base = () => {
  const p = Finance.defaults();
  Object.assign(p, { name: 'บ้าน', scope: 'household', cur: 40, ret: 55, end: 85, sav: 500000, mon: 10000, exp: 30000, inf: 2, rPre: 3, rPost: 2 });
  p.household = P.emptyHousehold();
  return p;
};
const clone = x => JSON.parse(JSON.stringify(x));
const member = o => ({ ...P.emptyMember(), ...o });

// 1) ไม่มีสมาชิก → ผลเท่าเดิม
{
  const a = base(),
    b = P.syncHousehold(clone(a));
  assert.deepEqual(b.expenses, a.expenses);
  assert.deepEqual(b.incomes, a.incomes);
}

// 2) เกษียณ 55 ส่งเงินให้ลูก 5 ปี → อายุ 55–59 (end = 60 ไม่นับรวม)
{
  const p = base();
  p.household.members.push(member({ type: 'child', amount: 7000, mode: 'years', years: 5 }));
  const r = P.householdRows(p);
  assert.equal(r.expenses.length, 1);
  assert.equal(r.expenses[0].start, 55);
  assert.equal(r.expenses[0].end, 60);
  assert.match(r.expenses[0].label, /ลูก/);
}

// 3) จนสิ้นสุดแผน → ถึงอายุสิ้นสุด และจำนวนปีเกินแผนจะถูกตัดที่สิ้นสุดแผน
{
  const p = base();
  p.household.members.push(member({ type: 'parent', amount: 5000, mode: 'plan' }));
  p.household.members.push(member({ type: 'child', amount: 3000, mode: 'years', years: 99 }));
  const r = P.householdRows(p);
  assert.equal(r.expenses[0].end, 85);
  assert.equal(r.expenses[1].end, 85);
}

// 4) ไม่นับซ้ำก่อนเกษียณ: ทุกแถวเริ่มที่อายุเกษียณ
{
  const p = base();
  p.household.members.push(member({ type: 'spouse', amount: 4000 }));
  assert.equal(P.householdRows(p).expenses[0].start, 55);
  assert.deepEqual(P.householdRows(p).incomes, []);
}

// 5) แถวที่สร้าง = กรอกเองด้วยมือ ให้ผลคำนวณเท่ากัน
{
  const p = base();
  p.household.members.push(member({ type: 'child', amount: 6000, mode: 'years', years: 5 }));
  const auto = P.syncHousehold(clone(p));
  const manual = clone(p);
  manual.scope = 'personal';
  manual.expenses.push({ label: 'ลูก', amount: 6000, start: 55, end: 60, basis: 'today', index: true });
  const A = Finance.calculate(auto),
    M = Finance.calculate(manual);
  assert.equal(Math.round(A.required), Math.round(M.required));
  assert.equal(Math.round(A.projected), Math.round(M.projected));
}

// 6) sync ซ้ำไม่เพิ่มแถวซ้ำ และกลับเป็นแผนส่วนบุคคลแล้วแถวหายแต่ข้อมูลสมาชิกยังอยู่
{
  const p = base();
  p.household.members.push(member({ amount: 6000 }));
  P.syncHousehold(p);
  P.syncHousehold(p);
  assert.equal(p.expenses.filter(x => x.household).length, 1);
  p.scope = 'personal';
  P.syncHousehold(p);
  assert.equal(p.expenses.filter(x => x.household).length, 0);
  assert.equal(p.household.members.length, 1);
}

// 7) ตรวจข้อมูล
{
  const p = base();
  p.household.members.push(member({ amount: '' }));
  p.household.members.push(member({ amount: 1000, mode: 'years', years: '' }));
  p.household.members.push(member({ amount: 1000, mode: 'years', years: 2.5 }));
  const e = P.householdErrors(p);
  assert.ok(e['household.members.0.amount']);
  assert.ok(e['household.members.1.years']);
  assert.ok(e['household.members.2.years']);
  p.scope = 'personal';
  assert.deepEqual(P.householdErrors(p), {});
}
console.log('ผ่าน household');
