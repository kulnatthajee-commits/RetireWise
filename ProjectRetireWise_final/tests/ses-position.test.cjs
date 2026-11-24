'use strict';
const assert = require('node:assert/strict');
const SES = require('../js/insights/ses.js'),
  F = require('../js/core/finance.js');
const data = require('../data/reference/ses_reference.js');
let checks = 0;
const eq = (a, b) => {
    assert.deepEqual(a, b);
    checks++;
  },
  ok = x => {
    assert.ok(x);
    checks++;
  };
const clone = x => JSON.parse(JSON.stringify(x));
const p = {
  ...F.defaults(),
  name: 'reference lens test',
  scope: 'household',
  ses: { region: 'national' },
  cur: 35,
  ret: 60,
  end: 90,
  sav: 500000,
  mon: 7000,
  exp: 23000,
  rPre: 0,
  rPost: 0,
  inf: 2,
  fee: 0,
};
const before = JSON.stringify(p),
  calculated = JSON.stringify(F.calculate(p));
let position = SES.expensePosition(p, data);
eq(position.status, 'contextual_interval');
eq(position.band.id, '15001_30000');
ok(Math.abs(position.band.cumulativeLower - 38.4) < 1e-9);
ok(Math.abs(position.band.cumulativeUpper - 78.6) < 1e-9);
// Test every edge in every published regional distribution, including the open upper band.
for (const region of ['national', 'greater_bangkok', 'central', 'north', 'northeast', 'south']) {
  const percentages = data.expense_bands_by_region.groups[region].percentages;
  let cumulative = 0;
  for (const [i, band] of data.expense_bands_by_region.bands.entries()) {
    const lower = band.lower_inclusive ?? band.lower_exclusive + 1;
    for (const exp of [lower, band.upper_inclusive ?? 100000000]) {
      const r = SES.expensePosition({ ...p, exp, ses: { region } }, data);
      eq(r.band.id, band.id);
      ok(Math.abs(r.band.rawLower - cumulative) < 1e-9);
      ok(Math.abs(r.band.rawUpper - (cumulative + percentages[i])) < 1e-9);
      ok(r.band.cumulativeLower >= 0 && r.band.cumulativeUpper <= 100);
      if (percentages[i] === 0) eq(r.status, 'rounded_zero_band');
    }
    cumulative += percentages[i];
  }
}
eq(SES.expensePosition({ ...p, exp: 3000.49 }, data).band.id, 'under_3001');
eq(SES.expensePosition({ ...p, exp: 3000.5 }, data).band.id, '3001_5000');
eq(SES.expensePosition({ ...p, exp: 100000.5 }, data).band.id, 'over_100000');
for (const exp of ['', null, -1, Infinity, 'abc'])
  eq(SES.expensePosition({ ...p, exp }, data).status, 'missing_amount');
eq(SES.expensePosition(null, data).status, 'no_plan');
eq(SES.expensePosition({ ...p, scope: 'personal' }, data).status, 'personal');
eq(SES.expensePosition({ ...p, ses: { region: 'unpublished' } }, data).region, 'national');
const corrupt = clone(data);
corrupt.expense_bands_by_region.groups.national.percentages[4] = 90;
eq(SES.expensePosition(p, corrupt).status, 'unavailable');
eq(JSON.stringify(p), before);
eq(JSON.stringify(F.calculate(p)), calculated);
const { html } = require('./load-app.cjs');
ok(!html.includes('/*__'));
console.log(
  JSON.stringify({
    ses_position_checks: checks,
    passed: true,
    interval_not_interpolated: true,
    personal_plan_not_ranked: true,
    plan_unchanged: true
  })
);
