'use strict';
const assert = require('node:assert/strict');
const F = require('../js/core/finance.js');
let checks = 0;
function near(a, b, tol = 1e-6) {
  assert.ok(Math.abs(a - b) <= tol * Math.max(1, Math.abs(b)), `${a} != ${b}`);
  checks++;
}
const plan = (changes = {}) => ({
  ...F.defaults(),
  name: 'test',
  cur: 35,
  ret: 36,
  end: 37,
  sav: 1000,
  mon: 100,
  exp: 100,
  rPre: 0,
  rPost: 0,
  inf: 0,
  fee: 0,
  ...changes
});

// Independent closed-form checks: ordinary annuity, PV, inflation and start-of-month lump.
let p = plan(),
  c = F.calculate(p);
near(c.projected, 2200);
near(c.required, 1200);
near(c.balance, 1000);
assert.equal(c.success, true);
checks++;
p = plan({ rPre: 12 });
c = F.calculate(p);
const im = Math.pow(1.12, 1 / 12) - 1;
near(c.projected, 1000 * 1.12 + (100 * (1.12 - 1)) / im);
p = plan({ ret: 35, end: 36, sav: 0, mon: 0, rPost: 12 });
c = F.calculate(p);
// สมการ 2.3 เงินงวดต้นงวด
near(c.required, (100 * (1 + im) * (1 - 1 / 1.12)) / im);
p = plan({
  ret: 35,
  end: 36,
  sav: 0,
  mon: 0,
  lumps: [{ label: 'ทุนทันที', type: 'income', amount: 1200, age: 35, basis: 'start' }]
});
c = F.calculate(p);
near(c.projected, 1200);
near(c.balance, 0);
assert.equal(c.success, true);
checks++;
p = plan({ ret: 35, end: 36, inf: 12, sav: 1e6, mon: 0 });
c = F.calculate(p);
const ig = Math.pow(1.12, 1 / 12);
near(c.annual[0].expense, (100 * (1.12 - 1)) / (ig - 1));
p = plan({ fee: 1, rPre: 10, mon: 0 });
c = F.calculate(p);
near(c.projected, 1000 * 1.1 * 0.99);

// Future pension cannot fund earlier months; no negative portfolio / implicit borrowing.
p = plan({
  ret: 35,
  end: 38,
  sav: 0,
  mon: 0,
  exp: 100,
  incomes: [{ label: 'เริ่มช้า', amount: 1000, start: 37, end: 38, basis: 'start', index: false }]
});
c = F.calculate(p);
near(c.required, 2400);
near(c.firstShortfall, 35);
near(c.unfunded, 2400);
near(c.balance, 10800);
assert.equal(c.success, false);
checks++;
p = plan({ ret: 35, end: 37, sav: 2400, mon: 0, exp: 100, left: 100, leftToday: false });
c = F.calculate(p);
near(c.required, 2500);
near(c.balance, 0);
assert.equal(c.success, false);
checks++;
p = plan({ ret: 35, end: 37, sav: 5000, mon: 0 });
p.finance.debtPayment = 100;
p.finance.debtEndAge = 36;
c = F.calculate(p);
near(c.required, 3600);
near(c.balance, 1400);
p.finance.autoDebt = false;
c = F.calculate(p);
near(c.required, 2400);
near(c.balance, 2600);
assert.equal(F.budget(p).known, false);
checks++;
p = plan({
  ret: 35,
  end: 38,
  sav: 10000,
  mon: 0,
  exp: 100,
  lumps: [{ label: 'รับภายหลัง', amount: 1500, type: 'income', age: 36, basis: 'start' }]
});
c = F.calculate(p);
near(c.required, 2100);
near(c.balance, 7900);
p = plan({
  ret: 35,
  end: 37,
  sav: 0,
  mon: 0,
  exp: 100,
  lumps: [{ label: 'รับช้า', amount: 10000, type: 'income', age: 36, basis: 'start' }]
});
c = F.calculate(p);
near(c.required, 1200);

// Required contribution solver solves a real cash-flow goal including bequest.
p = plan({ sav: 0, mon: 0 });
near(F.requiredContribution(p), 100, 1e-5);
p = plan({ sav: 0, mon: 0, left: 120, leftToday: false });
near(F.requiredContribution(p), 110, 1e-5);
assert.equal(F.requiredContribution(plan({ ret: 35, mon: 0 })), null);
checks++;
assert.ok(F.validate(plan({ ret: 35, mon: 100 })).mon);
checks++;
assert.ok(F.validate(plan({ ret: 35, mon: 0, employer: 100 })).employer);
checks++;

// Unknown values are not zero; current profile is invariant to goal levers.
p = plan();
assert.equal(F.budget(p).known, false);
checks++;
Object.assign(p.finance, {
  income: 50000,
  cashExpense: 20000,
  debtPayment: 5000,
  debtEndAge: 36,
  obligations: 1000,
  actualSaving: 3000,
  cashDeposits: 100000,
  assets: 500000,
  debts: 50000,
  saved: 'yes',
  borrowed: 'no'
});
near(F.budget(p).available, 24000);
near(F.budget(p).remaining, 23900);
near(F.indicators(p).liquid, 5);
near(F.indicators(p).debt, 0.1);
assert.deepEqual(F.indicators(p), F.indicators({ ...p, mon: 10000, ret: 37, end: 38 }));
checks++;
for (const saved of ['yes', 'no'])
  for (const borrowed of ['yes', 'no']) {
    assert.ok(F.indicators({ ...p, finance: { ...p.finance, saved, borrowed } }).tag);
    checks++;
  }
assert.equal(
  F.indicators({ ...p, finance: { ...p.finance, cashExpense: 0, assets: 0 } }).liquid,
  null
);
checks++;

// แผนที่มีค่าธรรมเนียม เงินรับ รายจ่ายเป็นช่วง และเงินก้อน ต้องคำนวณได้ครบทุกเดือนและได้ผลเดิมทุกครั้ง
p = plan({
  ret: 37,
  end: 42,
  sav: 50000,
  mon: 300,
  exp: 100,
  rPre: 4,
  rPost: 2,
  fee: 0.5,
  inf: 2,
  step: 3,
  left: 500,
  leftToday: true,
  incomes: [{ label: 'เงินรับ', amount: 20, start: 38, end: 42, basis: 'today', index: true }],
  expenses: [{ label: 'เพิ่ม', amount: 10, start: 39, end: 41, basis: 'start', index: false }],
  lumps: [{ label: 'รับ', amount: 1000, type: 'income', age: 37, basis: 'start' }]
});
c = F.calculate(p);
assert.ok(c.points.every(x => Number.isFinite(x.balance)));
assert.deepEqual(F.calculate(p), c);
checks++;

// Reject malformed input and unsafe calculations before calculation.
for (const changes of [
  { cur: 35.5 },
  { ret: 34 },
  { end: 36 },
  { sav: Infinity },
  { sav: [] },
  { mon: ' ' },
  { rPre: -100 },
  { fee: 100 }
]) {
  assert.ok(Object.keys(F.validate(plan(changes))).length);
  checks++;
}
assert.ok(
  Object.keys(
    F.validate({ ...plan(), finance: { ...F.defaults().finance, cashDeposits: 100, assets: 50 } })
  ).length
);
checks++;
const old = {
  name: 'legacy',
  cur: 35,
  ret: 36,
  end: 38,
  sav: 1000,
  mon: 100,
  exp: 100,
  rPre: 0,
  rPost: 0,
  inf: 0,
  lump: 500,
  pen: 20,
  penS: 36,
  penE: 38,
  penIdx: false,
  step: '',
  left: ''
};
const converted = F.migrate(old);
assert.equal(converted.schemaVersion, 2);
assert.equal(converted.lumps.length, 1);
assert.equal(F.migrate(converted).lumps.length, 1);
near(converted.fee, 0);
assert.deepEqual(F.validate(converted, null, { basic: true }), {});
checks += 4;
console.log(
  JSON.stringify(
    { passed: true, checks, engine: 'RW-MONTHLY-2.0' },
    null,
    2
  )
);
