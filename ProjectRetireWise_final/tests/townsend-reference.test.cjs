'use strict';
const assert = require('node:assert/strict'),
  vm = require('node:vm');
const ref = require('../data/trained/townsend_reference.js');
let checks = 0;
const eq = (a, b) => {
    assert.deepEqual(a, b);
    checks++;
  },
  ok = x => {
    assert.ok(x);
    checks++;
  },
  near = (a, b) => {
    assert.ok(Math.abs(a - b) < 1e-10);
    checks++;
  };
// ข้อมูลอ้างอิง Townsend: หน้าเว็บใช้ค่ากลางเงินสำรองฉุกเฉิน (deposit_reserve.median) ในแท็บพฤติกรรมการเงิน
eq(ref.deposit_reserve.n, 676);
near(ref.deposit_reserve.median, 2.7312700748443604);
eq(ref.window.anchor_month, 160);
eq(ref.window.past_months, [149, 160]);
eq(ref.source.cash_in_hand_used_as_reserve, false);

// โหลดแอปทั้งตัว แล้วตรวจว่าหน้าผลแสดงค่ากลางได้ และไม่เปลี่ยนแผนหรือผลคำนวณ
const nodes = new Map(),
  writes = [],
  events = {};
const node = k => {
  if (!nodes.has(k))
    nodes.set(k, {
      innerHTML: '',
      textContent: '',
      focus() {},
      addEventListener() {},
      classList: { add() {}, remove() {} },
      setAttribute() {}
    });
  return nodes.get(k);
};
const ctx = vm.createContext({
  console,
  structuredClone,
  Date,
  Math,
  JSON,
  Number,
  String,
  Array,
  Object,
  Map,
  Set,
  Intl,
  Promise,
  setTimeout() {},
  clearTimeout() {},
  location: { hash: '' },
  history: { replaceState() {} },
  localStorage: {
    getItem() {
      return null;
    },
    setItem(...args) {
      writes.push(args);
    }
  },
  document: {
    querySelector: node,
    getElementById: node,
    querySelectorAll() {
      return [];
    },
    addEventListener(k, fn) {
      (events[k] ??= []).push(fn);
    }
  },
  window: { addEventListener() {}, scrollTo() {} }
});
const { html, scripts } = require('./load-app.cjs');
for (const s of scripts) vm.runInContext(s, ctx);
const run = s => vm.runInContext(s, ctx);
run(
  'samplePlan();state.plans=[{id:"v6",name:"V6 test",versions:[{v:1,at:0,inp:clone(state.draft)}]}];state.active="v6";'
);
const plans = run('JSON.stringify(state.plans)'),
  finance = run('JSON.stringify(Finance.calculate(currentPlan()))'),
  writeCount = writes.length;
const rendered = run('resultsPage()');
ok(rendered.includes('เงินสำรองฉุกเฉิน'));
ok(!rendered.includes('townsend-position'));
ok(!/NaN|undefined/.test(rendered));
// หน้าสูตรอ้างอิง Townsend เฉพาะที่ใช้จริง (K-Means) ไม่แสดงรายละเอียดทางเทคนิคชุดเก่าแล้ว
ok(run('methodPage()').includes('Townsend Thai Monthly Survey'));
ok(!run('methodPage()').includes('Townsend: เงินฝาก รายจ่าย และความผันผวนรายได้'));
ok(!run('methodPage()').includes('position-track'));
ok(!run('methodPage()').includes('data-action="refresh-profile"'));
ok(!run('methodPage()').includes('data-action="export-profile"'));
eq(run('JSON.stringify(state.plans)'), plans);
eq(run('JSON.stringify(Finance.calculate(currentPlan()))'), finance);
eq(writes.length, writeCount);
run(
  'var v6bands=RW_TOWNSEND_V6_DATA.deposit_reserve.bands;RW_TOWNSEND_V6_DATA.deposit_reserve.bands=[]'
);
ok(run('resultsPage()').includes('เงินที่คาดว่าจะสะสมได้ ณ วันเกษียณ'));
run('RW_TOWNSEND_V6_DATA.deposit_reserve.bands=v6bands');

ok(!html.includes('/*__'));
console.log(
  JSON.stringify({
    townsend_reference_checks: checks,
    passed: true,
    financial_engine_and_plans_unchanged: true
  })
);
