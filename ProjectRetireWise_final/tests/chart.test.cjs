const assert = require('node:assert/strict'),
  F = require('../js/core/finance.js'),
  P = require('../js/core/planning.js'),
  C = require('../js/core/chart.js');
let n = 0;
const eq = (a, b) => {
    assert.deepEqual(a, b);
    n++;
  },
  near = (a, b) => {
    assert.ok(Math.abs(a - b) < 1e-7, `${a} != ${b}`);
    n++;
  },
  ok = x => {
    assert.ok(x);
    n++;
  };
const p = P.enableInflation(F.defaults());
Object.assign(p, {
  cur: 58,
  ret: 60,
  end: 64,
  sav: 100000,
  mon: 1000,
  employer: 500,
  exp: 1000,
  inf: 2
});
p.finance.autoDebt = false;
p.lumps = [{ label: 'เงินก้อนวันเกษียณ', type: 'income', amount: 50000, age: 60, basis: 'start' }];
const c = F.calculate(p),
  r = C.rows(p, c);
eq(
  r.map(x => x.age),
  [58, 59, 60, 61, 62, 63, 64]
);
eq(r[0].balance, 100000);
eq(r[1].balance, 118000);
eq(r[2].balance, 186000);
eq(r.find(x => x.retirement).balance, c.projected);
eq(r.filter(x => x.retirement).length, 1);
eq(r.at(-1).balance, c.balance);
const original = JSON.stringify({ p, c });
for (let i = 0; i < r.length; i++) {
  const d = C.rows(p, c, true)[i];
  near(d.balance, r[i].balance / 1.02 ** (r[i].age - 58));
}
eq(JSON.stringify({ p, c }), original);
const html = C.render(p, c);
eq((html.match(/class="year-point /g) || []).length, 7);
ok(html.includes('อายุ 60 ปี วันเกษียณ เงินคงเหลือ 186,000 บาท'));
ok(!html.includes('undefined'));
ok(!html.includes('NaN'));
ok(C.render(p, c, { today: true }).includes('ค่าเงินปี '));
ok(!C.render(p, c).includes('id="balance-area-1"'));
const q = P.enableInflation(F.defaults());
Object.assign(q, { cur: 60, ret: 60, end: 62, sav: 0, mon: 0, exp: 1000 });
q.finance.autoDebt = false;
const qc = F.calculate(q),
  qr = C.rows(q, qc);
eq(qr[0].retirement, true);
eq(
  qr.every(x => x.balance === 0),
  true
);
eq(qc.firstShortfall, 60);
ok(C.render(q, qc).includes('เงินคงเหลือ 0 บาท'));
ok(!C.render(q, qc).includes('NaN'));
// Income is a budget denominator; changing it cannot invent retirement contributions.
p.monthlyMode = 'items';
p.monthlyItems = [
  { label: 'ใช้จ่าย', kind: 'expense', category: 'general', amount: 15000 },
  { label: 'ออม', kind: 'retirement', category: 'retirement', amount: 5000 }
];
p.finance.income = 30000;
P.syncMonthly(p);
const before = F.calculate(p);
p.finance.income = 60000;
P.syncMonthly(p);
eq(p.mon, 5000);
eq(F.calculate(p), before);
eq(P.monthlyAllocation(p).remaining, 40000);
console.log(
  JSON.stringify({
    chart_checks: n,
    passed: true,
    retirement_lump_in_point: true,
    income_does_not_invent_savings: true
  })
);
