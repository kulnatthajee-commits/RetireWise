'use strict';
const assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path'),
  crypto = require('node:crypto');
const SES = require('../js/insights/ses.js'),
  data = require('../data/reference/ses_reference.js');
let checks = 0;
const eq = (x, y) => {
    assert.deepEqual(x, y);
    checks++;
  },
  ok = x => {
    assert.ok(x);
    checks++;
  };
const clone = x => JSON.parse(JSON.stringify(x));
SES.validateData(data);
const sourceExamples = require('./fixtures/ses_examples.json');
for (const [i, key] of [
  'national',
  'greater_bangkok',
  'central',
  'north',
  'northeast',
  'south',
  'municipal',
  'nonmunicipal'
].entries()) {
  const published = sourceExamples.rows[i],
    g = data.groups[key];
  for (const metric of ['total_expenditure', 'food_non_alcoholic_beverages', 'imputed_rent'])
    eq(g.metrics[metric], published[metric]);
}
const pdf = fs.readFileSync(path.join(__dirname, '../docs/references/SES_2568_report.pdf'));
eq(crypto.createHash('sha256').update(pdf).digest('hex'), data.source.sha256);
const p = {
  scope: 'household',
  ses: { region: 'north' },
  monthlyMode: 'items',
  exp: 16000,
  finance: {},
  monthlyItems: [
    { label: 'อาหาร', kind: 'expense', category: 'food', amount: 6000 },
    { label: 'ค่าโทรศัพท์', kind: 'expense', category: 'internet', amount: 0 },
    { label: 'ส่งเงิน', kind: 'family', category: 'family', amount: 1000 },
    { label: 'หมวดทั่วไป', kind: 'expense', category: 'general', amount: 3000 },
    { label: 'ค่างวด', kind: 'debt', category: 'debt', amount: 2000 },
    { label: 'ออม', kind: 'retirement', category: 'retirement', amount: 8000 },
    { label: 'ออมอื่น', kind: 'saving', category: 'saving', amount: 1000 }
  ]
};
const before = JSON.stringify(p),
  a = SES.analyze(p, data);
eq(a.currentCashLiving, 10000);
eq(a.expense, 9000);
eq(a.family, 1000);
eq(a.categories.find(x => x.key === 'food').own, 6000);
eq(a.categories.find(x => x.key === 'food').reference, 6749);
eq(a.categories.find(x => x.key === 'internet').own, 0);
eq(a.categories.find(x => x.key === 'home').own, null);
eq(a.unmapped, 3000);
eq(a.region, 'north');
eq(a.comparability, 'cash_vs_economic_partial');
eq(JSON.stringify(p), before);
const incomplete = clone(p);
incomplete.monthlyItems.push({
  label: 'อาหารเพิ่ม',
  kind: 'expense',
  category: 'food',
  amount: ''
});
eq(SES.analyze(incomplete, data).currentCashLiving, null);
eq(SES.analyze(incomplete, data).categories.find(x => x.key === 'food').own, null);
for (const n of [-1, Infinity, 'bad', null]) {
  const q = clone(p);
  q.monthlyItems[0].amount = n;
  eq(SES.analyze(q, data).currentCashLiving, null);
}
eq(SES.analyze({ ...p, scope: 'personal' }, data).status, 'personal');
eq(SES.analyze(null, data).status, 'no_plan');
eq(SES.analyze({ ...p, ses: { region: 'unpublished-joint-cell' } }, data).region, 'national');
const corrupt = clone(data);
corrupt.groups.north.metrics.imputed_rent = Infinity;
eq(SES.analyze(p, corrupt).status, 'unavailable');
eq(JSON.stringify(p), before);
const code = fs.readFileSync(path.join(__dirname, '../js/insights/ses.js'), 'utf8');
ok(!/fetch\s*\(|XMLHttpRequest|sendBeacon\s*\(|localStorage/.test(code));
console.log(
  JSON.stringify({
    ses_checks: checks,
    passed: true,
    source_pdf_hash_verified: true,
    published_reference_values_verified: true,
    missing_not_zero: true
  })
);
