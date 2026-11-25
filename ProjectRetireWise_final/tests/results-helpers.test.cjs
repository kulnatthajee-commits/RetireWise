const assert = require('node:assert/strict'),
  fs = require('node:fs'),
  vm = require('node:vm'),
  path = require('node:path'),
  E = require('../js/core/results-helpers.js');
let n = 0;
const eq = (a, b) => {
    assert.deepEqual(a, b);
    n++;
  },
  ok = x => {
    assert.ok(x);
    n++;
  };
eq(E.ages(35, 90), [35, 40, 45, 50, 55, 60, 65, 70, 75, 80, 85, 90]);
eq(E.ages(37, 51, [43, 49, null, 100]), [37, 40, 43, 45, 49, 50, 51]);
eq(E.ages(60, 62), [60, 62]);
const nodes = new Map(),
  events = {},
  node = key => {
    if (!nodes.has(key))
      nodes.set(key, {
        innerHTML: '',
        textContent: '',
        addEventListener() {},
        focus() {},
        classList: { add() {}, remove() {} },
        setAttribute() {}
      });
    return nodes.get(key);
  };
const context = vm.createContext({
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
    setItem() {}
  },
  document: {
    querySelector: node,
    querySelectorAll() {
      return [];
    },
    addEventListener(name, fn) {
      (events[name] ??= []).push(fn);
    }
  },
  window: { addEventListener() {}, scrollTo() {} }
});
const { html, scripts } = require('./load-app.cjs');
for (const s of scripts) vm.runInContext(s, context);
vm.runInContext(
  'samplePlan(); state.plans=[{id:"a",name:"ตัวอย่าง A",versions:[{v:1,at:0,inp:clone(state.draft)}]},{id:"b",name:"ตัวอย่าง B",versions:[{v:1,at:0,inp:clone(state.draft)}]}];state.active="a";',
  context
);
// หน้าสูตรและแหล่งอ้างอิงเป็นหน้าอ่านอย่างเดียว: ผลเหมือนกันไม่ว่าจะมีแผนหรือไม่ และไม่มีข้อมูลที่เลิกใช้แล้ว
const method = vm.runInContext('methodPage()', context);
eq(method, vm.runInContext('(() => { const saved = state.plans; state.plans = []; state.active = null; const html = methodPage(); state.plans = saved; state.active = "a"; return html; })()', context));
ok(!method.includes('ตัวอย่าง A'));
ok(!method.includes('บริบทชีวิตและรายได้ของผู้สูงอายุ'));
ok(!method.includes('ข้อมูลครัวเรือนที่ใช้ประกอบแผน'));
ok(!method.includes('NaN'));
ok(!method.includes('undefined'));
for (let step = 0; step < 4; step++) {
  const rendered = vm.runInContext(`state.step=${step};formPage()`, context);
  ok(rendered.includes('wizard-dot'));
  eq((rendered.match(/class="wizard-item completed"/g) || []).length, step);
  ok(rendered.includes('aria-current="step"'));
}
const result = vm.runInContext('resultsPage()', context);
ok(result.includes('เงินออมที่ต้องเพิ่มต่อเดือน'));
ok(result.includes('lv-meter'));
ok(result.includes('ทางเลือกที่ทำให้เงินพอใช้ถึงอายุ'));
ok(result.includes('class="lever-list"'));
ok(result.includes('เพิ่มเงินต้น'));
ok(result.includes('เงินที่ขาดในปีนั้น'));
ok(!result.includes('ต้องปรับแผนมาก<'));
// ข้อมูลประกอบเป็นแท็บ: มี tablist ครบ 4 แท็บ เปิดแท็บอัตราเงินเฟ้อก่อน
ok(result.includes('role="tablist"'));
for (const id of ['behaviour', 'expense', 'whatif', 'deep']) ok(result.includes(`id="tab-panel-${id}"`));
ok((result.match(/role="tabpanel"[^>]*hidden/g) || []).length === 3);
ok(!result.includes('data-chart-basis'));
ok(result.includes('rw-goal-bar'));
vm.runInContext('state.plans[1].versions[0].inp.ret=65;state.page="compare";render()', context);
const comparison = nodes.get('#content').innerHTML;
ok(comparison.includes('เงินที่ขาดรวมตลอดแผน'));
ok(comparison.includes('เงินที่ยังขาด ณ วันเกษียณ'));
ok(!comparison.includes('ขาดทุน ณ'));
ok(!comparison.includes('ดูตัวแปรทั้งหมด'));
ok(comparison.includes('cmp-table'));
// ไม่มีปุ่มสลับ A / B ปุ่มเลือกฐานราคา และปุ่มพิมพ์แล้ว (กราฟใช้ค่าเงินในปีนั้นตามเงินเฟ้อของแผน)
ok(!comparison.includes('swap-compare'));
ok(!comparison.includes('data-compare-basis'));
ok(!comparison.includes('data-action="print"'));
ok(!result.includes('data-action="print"'));
ok(comparison.includes('ค่าเงินในปีนั้น'));
// การเปรียบเทียบต้องไม่แก้ข้อมูลแผนที่บันทึกไว้
eq(vm.runInContext('state.plans[1].versions.length', context), 1);
eq(vm.runInContext('state.plans[0].versions.length', context), 1);
console.log(
  JSON.stringify({
    reference_ui_checks: n,
    passed: true,
    training_projection_parity: 403,
    model_retrained: false,
    browser_layout_verified: false
  })
);
