// ทดสอบข้อความเตือนช่องจำนวนเงิน: ช่องว่างขึ้นแค่ "กรุณากรอกจำนวนเงิน"
const F = require('../js/core/finance.js');
const P = require('../js/core/planning.js');
let n = 0;
const ok = (c, m) => {
  if (!c) throw Error(m);
  n++;
};
const MSG = 'กรุณากรอกจำนวนเงิน';
ok(P.MISSING_AMOUNT === MSG, 'ข้อความกลาง');

const p = F.migrate({ schemaVersion: 2, name: 't', scope: 'personal', cur: 35, ret: 60, end: 85, sav: '', mon: 0, exp: '' });
p.monthlyMode = 'items';
p.monthlyItems = [
  { label: 'ข้าว', kind: 'expense', category: 'food', amount: '' },
  { label: 'บ้าน', kind: 'expense', category: 'home', amount: -5 },
  { label: 'รถ', kind: 'expense', category: 'travel', amount: 2e8 }
];
let e = P.monthlyErrors(p);
ok(e['monthlyItems.0.amount'] === MSG, 'รายการรายเดือนว่าง');
ok(e['monthlyItems.1.amount'] === 'ห้ามติดลบ กรอกตั้งแต่ 0 ขึ้นไป', 'ค่าติดลบบอกว่าห้ามติดลบ');
ok(e['monthlyItems.2.amount'] === 'กรอกยอด 0 ถึง 100 ล้านบาท', 'ค่าเกินช่วงยังบอกช่วง');

e = F.validate(p, 2);
ok(e.sav === MSG && e.exp === MSG, 'เงินเก็บและค่าใช้จ่ายหลังเกษียณว่าง');
p.incomes = [{ label: 'บำนาญ', amount: '', start: 60, end: 85, basis: 'today', index: false }];
ok(F.validate(p, 2)['incomes.0.amount'] === MSG, 'รายได้หลังเกษียณว่าง');
ok(F.validate({ ...p, cur: '' }, 0).cur === 'กรุณากรอกอายุ', 'ช่องอายุว่างบอกให้กรอกอายุ');

p.healthPremiums = [{ amount: '', everyMonths: 12, start: 60, end: 62, basis: 'today', index: false }];
ok(P.healthErrors(p)['healthPremiums.0.amount'] === MSG, 'เบี้ยประกันว่าง');

p.assetEntryMode = 'items';
p.assetEntries = [{ label: 'เงินฝาก', type: 'deposit', balance: '', retirementAmount: 0 }];
ok(P.assetErrors(p)['assetEntries.0.balance'] === MSG, 'จำนวนเงินเก็บว่าง');

console.log('form-messages ok', n);
