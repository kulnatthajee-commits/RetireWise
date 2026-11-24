'use strict';
const assert = require('node:assert/strict'),
  path = require('node:path');
const B = require('../js/insights/behaviour-kmeans.js');
const dir = path.join(__dirname, '../colab/behaviour_kmeans');
const model = require('../data/trained/behaviour_model.js'),
  fx = require(path.join(dir, 'parity_fixtures.json'));
let n = 0;
for (const f of fx) {
  const r = B.predict(model, f.raw);
  assert.equal(r.cluster, f.cluster);
  assert.ok(Math.abs(r.distance - f.distance) < 1e-6);
  assert.equal(r.status === 'outside_reference', f.ood);
  n++;
}
assert.equal(
  B.predict(model, { surplus_ratio: 0.3, buffer_months: NaN, debt_income: 0 }).status,
  'needs_more_information'
);
n++;
const keys = model.profiles.map(p => p.key).sort();
assert.deepEqual(keys, ['high_buffer', 'high_debt', 'spending_over_income', 'thin_buffer']);
n++;
const P = (s, b, d) => B.predict(model, { surplus_ratio: s, buffer_months: b, debt_income: d }).key;
assert.equal(P(0.35, 24, 0), 'high_buffer');
assert.equal(P(0.25, 2, 4), 'high_debt');
assert.equal(P(-0.3, 0.5, 0.5), 'spending_over_income');
assert.equal(P(0.3, 0.5, 0.3), 'thin_buffer');
n += 4;
console.log(JSON.stringify({ test: 'behaviour_groups', checks: n, ok: true }));
// Deposit rows entered in the asset list count even when the inventory-complete flag is off.
{
  const F = require('../js/core/finance.js'),
    P = require('../js/core/planning.js'),
    L = require('../js/insights/behaviour.js');
  const p = F.defaults();
  Object.assign(p, {
    cur: 30,
    ret: 60,
    end: 90,
    exp: 20000,
    assetEntryMode: 'items',
    assetInventoryComplete: false,
    assetEntries: [{ label: 'เงินเก็บ', type: 'deposit', balance: 25000, retirementAmount: 25000 }]
  });
  p.finance.income = 30000;
  p.finance.cashExpense = 15000;
  p.finance.debtPayment = 0;
  const x = L.features(p);
  assert.equal(x.missing.length, 0);
  assert.equal(x.deposits, 25000);
  assert.ok(Math.abs(x.raw.buffer_months - 25000 / 15000) < 1e-9);
}

// คำแนะนำจากแผนของผู้ใช้ในการ์ดกลุ่มพฤติกรรม (20 พ.ย. 2569)
{
  const F = require('../js/core/finance.js'),
    P = require('../js/core/planning.js'),
    L = require('../js/insights/behaviour.js');
  const plan = ({ income, expense, saving, deposit }) => {
    const p = F.defaults();
    Object.assign(p, {
      scope: 'personal', cur: 50, ret: 60, end: 90, exp: expense,
      assetEntryMode: 'items', assetAllocationMode: 'include_by_default',
      assetEntries: [{ label: 'เงินออม', type: 'deposit', balance: deposit, retirementAmount: deposit, excludeFromRetirement: false }],
      monthlyMode: 'items',
      monthlyItems: [
        { label: 'ค่าใช้จ่าย', kind: 'expense', category: 'general', amount: expense },
        { label: 'ออมเพื่อเกษียณ', kind: 'retirement', category: 'retirement', amount: saving }
      ]
    });
    p.finance.income = income;
    P.syncAssets(p);
    P.syncMonthly(p);
    return p;
  };
  // คำแนะนำย้ายไปอยู่ส่วน "ลองปรับแผน" (nextSteps) ข้อเรื่องเงินออมต่อเดือนอยู่ในทางเลือกปรับแผนแล้ว จึงไม่ซ้ำที่นี่
  const steps = (p, needed) => L.nextSteps(p, model, { needed }).map(a => a.text).join(' | ');
  const p1 = plan({ income: 35000, expense: 20000, saving: 1000, deposit: 200000 });
  assert.ok(!L.groupSection(p1, model, {}, 'ระดับ 1', { needed: 9000 }).includes('สิ่งที่ควรทำต่อ'), 'การ์ดกลุ่มไม่มีรายการสิ่งที่ควรทำต่อแล้ว');
  let s = steps(p1, 9000);
  assert.ok(!s.includes('ออมเพิ่มอีก'), 'ไม่ซ้ำกับทางเลือกเพิ่มเงินออม');
  assert.ok(s.includes('นับเป็นทั้งเงินสำรองฉุกเฉินและเงินออมเพื่อเกษียณ'));
  assert.ok(L.nextSteps(p1, model, { needed: 9000 }).length <= 3);
  // เรื่องเงินสำรอง 3–6 เดือนต้องไม่ขึ้นซ้ำ
  assert.ok((s.match(/3–6 เดือน/g) || []).length <= 1);
  // ค่าใช้จ่ายเกินรายรับ
  s = steps(plan({ income: 30000, expense: 32000, saving: 0, deposit: 300000 }), 50000);
  assert.ok(s.includes('เท่ากับหรือเกินรายรับ'));
  console.log('ผ่าน คำแนะนำจากแผนในการ์ดกลุ่มพฤติกรรม');
}
