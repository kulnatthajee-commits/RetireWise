const assert = require('node:assert/strict'),
  F = require('../js/core/finance.js'),
  P = require('../js/core/planning.js');
let n = 0;
const eq = (a, b) => {
    assert.deepEqual(a, b);
    n++;
  },
  near = (a, b) => {
    assert.ok(Math.abs(a - b) < 1e-5, `${a} != ${b}`);
    n++;
  },
  ok = x => {
    assert.ok(x);
    n++;
  };
function base() {
  const p = P.enableInflation(F.defaults());
  Object.assign(p, { cur: 60, ret: 60, end: 62, sav: 100000, mon: 0, exp: 0 });
  p.finance.autoDebt = false;
  return p;
}
const p = base();
p.healthPremiums = [{ amount: 12000, everyMonths: 12, start: 60, end: 62, index: false }];
eq(P.healthErrors(p), {});
let b = F.buildSchedule(p);
eq(
  b.schedule.map(x => x.expense),
  [12000, ...Array(11).fill(0), 12000, ...Array(11).fill(0)]
);
eq(F.calculate(p).required, 24000);
eq(F.calculate(p).balance, 76000);
p.healthPremiums[0].everyMonths = 1;
p.healthPremiums[0].amount = 1000;
b = F.buildSchedule(p);
eq(
  b.schedule.every(x => x.expense === 1000),
  true
);
eq(F.calculate(p).required, 24000);
for (const [frequency, amount, payments] of [
  [3, 3000, 8],
  [6, 6000, 4],
  [12, 12000, 2]
]) {
  p.healthPremiums[0].everyMonths = frequency;
  p.healthPremiums[0].amount = amount;
  b = F.buildSchedule(p);
  eq(b.schedule.filter(x => x.expense > 0).length, payments);
  eq(
    b.schedule.reduce((s, x) => s + x.expense, 0),
    24000
  );
}
p.healthPremiums[0] = { amount: 12000, everyMonths: 12, start: 60, end: 62, index: true };
b = F.buildSchedule(p);
eq(b.schedule[0].expense, 12000);
near(b.schedule[12].expense, 12240);
eq(b.schedule[1].expense, 0);
p.healthPremiums = [
  { amount: 12000, everyMonths: 12, start: 60, end: 61, index: false },
  { amount: 18000, everyMonths: 12, start: 61, end: 62, index: false }
];
eq(P.healthErrors(p), {});
eq(F.calculate(p).required, 30000);
p.healthPremiums[1].start = 60;
ok(P.healthErrors(p)['healthPremiums.1.start']);
p.healthPremiums[1].start = 61;
for (const bad of ['', -1, null, 'abc']) {
  p.healthPremiums[1].amount = bad;
  ok(P.healthErrors(p)['healthPremiums.1.amount']);
}
p.healthPremiums[1].amount = 18000;
p.healthPremiums[1].everyMonths = 2;
ok(P.healthErrors(p)['healthPremiums.1.everyMonths']);
p.healthPremiums[1].everyMonths = 12;
p.healthPremiums[1].end = 61;
ok(P.healthErrors(p)['healthPremiums.1.end']);
const phase = base();
phase.cur = 59;
phase.ret = 61;
phase.end = 63;
phase.mon = 0;
phase.healthPremiums = [{ amount: 12000, everyMonths: 12, start: 60, end: 63, index: false }];
eq(P.healthErrors(phase), {});
b = F.buildSchedule(phase);
eq(b.schedule[12].expense, 0);
eq(b.schedule[24].expense, 12000);
eq(b.schedule[36].expense, 12000);
const timing = base();
timing.end = 61;
timing.sav = 0;
timing.incomes = [
  { label: 'บำนาญ', amount: 1000, start: 60, end: 61, basis: 'start', index: false }
];
timing.healthPremiums = [{ amount: 12000, everyMonths: 12, start: 60, end: 61, index: false }];
eq(F.calculate(timing).required, 11000);
eq(F.calculate(timing).firstShortfall, 60);
timing.healthPremiums[0].everyMonths = 1;
timing.healthPremiums[0].amount = 1000;
eq(F.calculate(timing).required, 0);
eq(F.calculate(timing).success, true);
const g = F.defaults();
g.monthlyMode = 'items';
g.monthlyItems = [
  { label: 'ค่าใช้จ่าย', amount: 15000, category: 'general', kind: 'expense' },
  { label: 'ออมเพื่อเกษียณ', amount: '', category: 'retirement', kind: 'retirement' }
];
g.finance.income = 30000;
g.monthlyItems[1].amount = 6000;
let a = P.monthlyAllocation(g);
eq(a.total, 21000);
eq(a.remaining, 9000);
eq(a.denominator, 30000);
g.finance.income = 18000;
a = P.monthlyAllocation(g);
eq(a.denominator, 21000);
eq(a.remaining, -3000);
g.finance.income = 0;
a = P.monthlyAllocation(g);
eq(a.income, 0);
eq(a.remaining, -21000);
g.monthlyItems[0].amount = '';
eq(P.monthlyAllocation(g).incomplete, true);
const migrated = F.migrate(timing);
// แผนเก่าไม่มี basis จะได้ basis 'start' ซึ่งคงความหมายเดิม
eq(
  migrated.healthPremiums,
  timing.healthPremiums.map(x => ({ ...x, basis: x.basis ?? 'start' }))
);
eq(F.calculate(migrated), F.calculate(timing));
const old = F.migrate({
  schemaVersion: 2,
  cur: 40,
  ret: 60,
  end: 90,
  sav: 0,
  mon: 2000,
  exp: 15000
});
eq(old.healthPremiums, []);
console.log(
  JSON.stringify({
    budget_health_checks: n,
    passed: true,
    health_payment_timing: 'actual schedule, not monthly averaging'
  })
);
