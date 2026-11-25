const assert = require('node:assert/strict'),
  fs = require('node:fs'),
  vm = require('node:vm'),
  path = require('node:path'),
  F = require('../js/core/finance.js'),
  P = require('../js/core/planning.js');
let n = 0;
const eq = (a, b) => {
    assert.deepEqual(a, b);
    n++;
  },
  ok = x => {
    assert.ok(x);
    n++;
  },
  near = (a, b) => {
    assert.ok(Math.abs(a - b) < 1e-6, `${a} != ${b}`);
    n++;
  };
const p = P.enableInflation(F.defaults());
Object.assign(p, { cur: 40, ret: 60, end: 90, sav: 100000, mon: 2000, exp: 15000 });
p.finance.autoDebt = false;
for (const k of ['rPre', 'rPost', 'fee', 'step']) eq(p[k], 0);
const c = F.calculate(p);
near(c.projected, 100000 + 2000 * 20 * 12);
near(F.buildSchedule(p).schedule[240].expense, 15000 * Math.pow(1.02, 240 / 12));
const rows = P.inflationScenarios(p);
eq(
  rows.map(x => x.rate),
  [1, 2, 3]
);
eq(
  rows.map(x => x.plan.inf),
  [2, 2, 2]
);
eq(F.calculate(rows[1].plan), c);
const results = rows.map(x => F.calculate(x.plan));
ok(results[0].required < results[1].required && results[1].required < results[2].required);
eq(
  results.map(x => x.projected),
  [c.projected, c.projected, c.projected]
);
p.incomes = [
  {
    label: 'รายได้สุทธิที่ปรับตามฐาน',
    amount: 8000,
    start: 60,
    end: 90,
    basis: 'today',
    index: true
  }
];
p.expenses = [
  { label: 'สุขภาพเพิ่ม', amount: 3000, start: 70, end: 80, basis: 'today', index: true }
];
p.lumps = [
  { label: 'รับ', amount: 300000, age: 60, type: 'income', basis: 'today' },
  { label: 'จ่าย', amount: 100000, age: 65, type: 'expense', basis: 'today' }
];
p.left = 50000;
p.finance.autoDebt = true;
p.finance.debtPayment = 1000;
p.finance.debtEndAge = 65;
const builds = P.inflationScenarios(p).map(x => F.buildSchedule(x.plan));
eq(
  builds[0].schedule.map(x => x.income),
  builds[1].schedule.map(x => x.income)
);
eq(
  builds[1].schedule.map(x => x.lump),
  builds[2].schedule.map(x => x.lump)
);
for (let i = 0; i < builds[0].N; i++) {
  if (
    builds[0].schedule[i].expense > builds[1].schedule[i].expense + 1e-8 ||
    builds[1].schedule[i].expense > builds[2].schedule[i].expense + 1e-8
  )
    throw Error('expense monotonicity');
}
n++;
ok(builds[0].target < builds[1].target && builds[1].target < builds[2].target);
for (const inf of [0, 1, 5, 8]) {
  const q = { ...p, inf };
  eq(
    P.inflationScenarios(q).map(x => x.rate),
    [Math.max(0, inf - 1), inf, inf + 1]
  );
  eq(Object.keys(F.validate(q)), []);
}
for (const inf of [-1, 9, 15, '', null]) ok(F.validate({ ...p, inf }, 3).inf);
const a = P.enableInflation(F.defaults());
Object.assign(a, {
  assetEntryMode: 'items',
  assetAllocationMode: 'include_by_default',
  assetInventoryComplete: true,
  assetEntries: [
    { label: 'เงินเก็บ', type: 'deposit', balance: 100000, excludeFromRetirement: false },
    { label: 'ฉุกเฉิน', type: 'cash', balance: 20000, excludeFromRetirement: true },
    { label: 'รถ', type: 'property', balance: 250000, excludeFromRetirement: true }
  ]
});
P.syncAssets(a);
eq(a.sav, 100000);
eq(a.finance.assets, 370000);
eq(a.finance.cashDeposits, 120000);
a.assetEntries[0].balance = 150000;
P.syncAssets(a);
eq(a.sav, 150000);
a.assetEntries[0].excludeFromRetirement = true;
P.syncAssets(a);
eq(a.sav, 0);
a.assetEntries[1].excludeFromRetirement = false;
P.syncAssets(a);
eq(a.sav, 20000);
a.assetEntries[0].balance = '';
ok(P.assetErrors(a)['assetEntries.0.balance']);
const old = F.defaults();
Object.assign(old, {
  assetEntryMode: 'items',
  assetEntries: [{ label: 'เดิม', type: 'deposit', balance: 100000, retirementAmount: 30000 }]
});
P.enableSimpleSavings(old);
eq(old.assetEntries.length, 2);
eq(
  old.assetEntries.map(x => x.excludeFromRetirement),
  [false, true]
);
eq(old.sav, 30000);
eq(P.summarizeAssets(old).assets, 100000);
P.enableSimpleSavings(old);
eq(old.assetEntries.length, 2);
const q = F.defaults();
q.monthlyMode = 'items';
q.monthlyItems = [
  {
    label: 'สัตว์เลี้ยง',
    kind: 'expense',
    category: 'custom',
    customCategory: 'สัตว์เลี้ยง',
    amount: 599
  },
  { label: 'ออม', kind: 'retirement', category: 'retirement', amount: 1500 }
];
P.syncMonthly(q);
eq(q.mon, 1500);
eq(q.finance.cashExpense, 599);
eq(P.summarizeMonthly(q).total, 2099);
q.monthlyItems[0].customCategory = '';
ok(P.monthlyErrors(q)['monthlyItems.0.customCategory']);
q.monthlyItems[0].customCategory = 'สัตว์เลี้ยง';
q.monthlyItems[1].kind = 'expense';
ok(P.monthlyErrors(q)['monthlyItems.1.category']);
const legacy = F.defaults();
legacy.rPre = 8;
legacy.fee = 1;
P.enableInflation(legacy);
eq(legacy.legacyAssumptions.rPre, 8);
eq(legacy.rPre, 0);
P.enableInflation(legacy);
eq(legacy.legacyAssumptions.rPre, 8);
const { html, scripts } = require('./load-app.cjs');
for (const m of html.matchAll(/<script>([\s\S]*?)<\/script>/g)) {
  new vm.Script(s);
  n++;
}
ok(!html.includes('RW_MARKET'));
ok(!html.includes('data-action="choose-market"'));
ok(!html.includes('data-action="random-mc"'));
ok(html.includes('excludeFromRetirement'));
ok(!html.includes('id="monthly-pills"'));
console.log(
  JSON.stringify({
    inflation_scope_checks: n,
    passed: true,
    case_rates_pct: [1, 2, 3],
    auto_return_pct: 0
  })
);
