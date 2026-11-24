const assert = require('node:assert/strict'),
  F = require('../js/core/finance.js'),
  P = require('../js/core/planning.js');
let n = 0;
const eq = (a, b) => {
  assert.deepEqual(a, b);
  n++;
};
const p = F.defaults();
Object.assign(p, {
  cur: 35,
  ret: 60,
  end: 90,
  sav: 100000,
  mon: 0,
  exp: 15000,
  monthlyMode: 'items',
  monthlyItems: [
    { label: 'ค่าเน็ต', kind: 'expense', amount: 599 },
    { label: 'ครอบครัว', kind: 'family', amount: 2000 },
    { label: 'ออมเกษียณ', kind: 'retirement', amount: 1500 },
    { label: 'เงินท่องเที่ยว', kind: 'saving', amount: 500 },
    { label: 'ผ่อนรถ', kind: 'debt', amount: 3000 }
  ]
});
p.finance.income = 20000;
p.finance.debtEndAge = 55;
P.syncMonthly(p);
eq(p.finance.cashExpense, 599);
eq(p.finance.obligations, 2500);
eq(p.finance.debtPayment, 3000);
eq(p.mon, 1500);
eq(P.summarizeMonthly(p).total, 7599);
eq(F.budget(p).remaining, 12401);
eq(Object.keys(F.validate(p, 1)), []);
p.monthlyItems[2].amount = 2500;
P.syncMonthly(p);
eq(p.mon, 2500);
p.futureSavingOverride = true;
p.mon = 3500;
P.syncMonthly(p);
eq(p.mon, 3500);
eq(p.finance.actualSaving, 2500);
p.futureSavingOverride = false;
P.syncMonthly(p);
eq(p.mon, 2500);
const before = F.calculate(p),
  imported = F.migrate(JSON.parse(JSON.stringify(p)));
eq(F.calculate(imported), before);
for (const bad of ['', null, -1, Infinity, 'abc']) {
  p.monthlyItems[0].amount = bad;
  assert.ok(P.monthlyErrors(p)['monthlyItems.0.amount']);
  n++;
  P.syncMonthly(p);
  eq(p.finance.cashExpense, null);
  eq(p.mon, '');
}
p.monthlyItems[0].amount = 0;
P.syncMonthly(p);
eq(p.finance.cashExpense, 0);
eq(p.mon, 2500);
p.monthlyItems[0].label = '';
assert.ok(P.monthlyErrors(p)['monthlyItems.0.label']);
n++;
p.monthlyItems[0].label = 'ค่าเน็ต';
p.monthlyItems[0].kind = 'bad';
assert.ok(P.monthlyErrors(p)['monthlyItems.0.kind']);
n++;
const legacy = F.defaults();
Object.assign(legacy, { cur: 35, ret: 60, end: 90, sav: 500000, mon: 7000, exp: 23000 });
Object.assign(legacy.finance, {
  income: 55000,
  cashExpense: 27000,
  obligations: 2000,
  actualSaving: 5000,
  debtPayment: 8000,
  debtEndAge: 55
});
const result = F.calculate(legacy),
  budget = F.budget(legacy);
P.enableMonthly(legacy);
eq(legacy.mon, 7000);
eq(legacy.futureSavingOverride, true);
eq(F.calculate(legacy), result);
eq(F.budget(legacy), budget);
const len = legacy.monthlyItems.length;
P.enableMonthly(legacy);
eq(legacy.monthlyItems.length, len);
const a = F.defaults();
a.assetEntryMode = 'items';
a.assetInventoryComplete = true;
a.assetEntries = [
  { label: 'เงินเก็บ', type: 'deposit', balance: 100000, retirementAmount: 30000 },
  { label: 'รถ', type: 'property', balance: 250000, retirementAmount: 0 },
  { label: 'บ้าน', type: 'property', balance: 2000000, retirementAmount: 0 }
];
P.syncAssets(a);
eq(a.finance.assets, 2350000);
eq(a.sav, 30000);
eq(a.finance.bankDeposits, 100000);
// เงินฝากธนาคารต้องนับได้แม้ยังไม่ยืนยันว่ารายการทรัพย์สินครบ
const b = F.defaults();
b.assetEntryMode = 'items';
b.assetInventoryComplete = false;
b.assetEntries = [{ label: 'ออมทรัพย์', type: 'deposit', balance: 80000, retirementAmount: 0 }];
P.syncAssets(b);
eq(b.finance.bankDeposits, 80000);
eq(b.finance.assets, null);
b.assetEntries = [{ label: 'รถ', type: 'property', balance: 250000, retirementAmount: 0 }];
P.syncAssets(b);
eq(b.finance.bankDeposits, null);
a.assetEntries[1].retirementAmount = 250000;
assert.ok(P.assetErrors(a)['assetEntries.1.retirementAmount']);
n++;
const u = F.defaults();
u.mon = 2000;
u.finance.cashExpense = 15000;
P.enableMonthly(u);
eq(u.finance.debtPayment, null);
eq(u.finance.obligations, null);
eq(u.finance.actualSaving, null);
eq(u.mon, 2000);
eq(F.budget(u).known, false);
u.monthlyConfirmed = true;
P.syncMonthly(u);
eq(u.finance.debtPayment, 0);
eq(u.finance.actualSaving, 2000);
u.monthlyItems = [];
eq(P.summarizeMonthly(u).valid, false);
u.monthlyItems = [{ label: 'ไม่มีค่าใช้จ่าย', kind: 'expense', amount: 0 }];
u.monthlyUnknownKeys = { bad: true };
eq(P.summarizeMonthly(u).valid, false);
P.syncMonthly(u);
eq(u.finance.cashExpense, null);
eq(F.defaults().inf, 2);
console.log(JSON.stringify({ unified_ux_checks: n, passed: true }));
