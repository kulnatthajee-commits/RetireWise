// ตรวจว่าปุ่ม data-action ทุกปุ่มในหน้าเว็บมีโค้ดรองรับใน js/events.js (action === '...')
// และทุกชื่อที่ events.js รองรับมีปุ่มเรียกใช้จริง (ไม่มีโค้ดที่ไม่ได้ใช้ค้างอยู่)
// พร้อมตรวจการเปลี่ยนหน้า การลบและกู้คืนแผน จำนวนแผนและเวอร์ชันสูงสุด และแผนเบื้องต้นอายุ 60+
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const { files, scripts, index } = require('./load-app.cjs');

// ---------- 1) data-action ในหน้าเว็บ ↔ โค้ดใน events.js ----------
const sources = [index, ...files.map(read)].join('\n');
const used = new Set([...sources.matchAll(/data-action="([a-z-]+)"/g)].map(m => m[1]));
// ปุ่มย้อนกลับของฟอร์มสร้างชื่อจากเงื่อนไข: data-action="${state.step ? 'back' : 'cancel'}"
if (sources.includes("state.step ? 'back' : 'cancel'")) used.add('back');
const handled = new Set([...read('js/events.js').matchAll(/action === '([a-z-]+)'/g)].map(m => m[1]));
for (const name of used) assert.ok(handled.has(name), `ปุ่ม data-action="${name}" ไม่มีโค้ดรองรับใน events.js`);
for (const name of handled) assert.ok(used.has(name), `events.js รองรับ "${name}" แต่ไม่มีปุ่มเรียกใช้ (โค้ดไม่ได้ใช้)`);

// ---------- เตรียมรันแอปทั้งตัวด้วย node:vm ----------
const store = {};
const node = () => ({
  innerHTML: '',
  textContent: '',
  hidden: false,
  value: '',
  focus() {},
  click() {},
  scrollIntoView() {},
  setAttribute() {},
  addEventListener() {},
  closest: () => null,
  querySelector: () => null,
  querySelectorAll: () => [],
  classList: { add() {}, remove() {}, toggle() {}, contains: () => false }
});
const nodes = {};
const listeners = {};
const location = { hash: '' };
const context = vm.createContext({
  console, Date, Math, JSON, Number, String, Array, Object, Map, Set, Intl, Promise, structuredClone,
  setTimeout() {}, clearTimeout() {},
  location,
  history: {
    pushState(_, __, url) {
      location.hash = url;
    },
    replaceState(_, __, url) {
      location.hash = url;
    }
  },
  localStorage: { getItem: k => store[k] ?? null, setItem: (k, v) => (store[k] = String(v)), removeItem: k => delete store[k] },
  sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} },
  confirm: () => true,
  document: {
    querySelector: k => (nodes[k] ??= node()),
    querySelectorAll: () => [],
    getElementById: () => null,
    addEventListener: (name, fn) => (listeners[name] ??= []).push(fn),
    body: { classList: { toggle() {}, add() {}, remove() {} } },
    title: ''
  },
  window: { addEventListener: (name, fn) => (listeners['window:' + name] ??= []).push(fn), scrollTo() {} }
});
for (const s of scripts) vm.runInContext(s, context);
const run = code => vm.runInContext(code, context);
// จำลองการกดปุ่มที่มี data-* ตามที่กำหนด
const click = dataset => {
  const button = { ...node(), dataset };
  const target = { closest: sel => (sel === 'button' ? button : null) };
  listeners.click.forEach(fn => fn({ target, preventDefault() {} }));
};

// ---------- 2) การเปลี่ยนหน้า ----------
run("go('method')");
assert.equal(run('state.page'), 'method');
assert.equal(location.hash, '#method', 'เปลี่ยนหน้าแล้วลิงก์ต้องเปลี่ยนตาม');
run("go('data')");
assert.equal(run('state.page'), 'method', 'ลิงก์เก่า #data พาไปหน้าสูตรและแหล่งอ้างอิง');
run("go('not-a-page')");
assert.equal(run('state.page'), 'method', 'หน้าที่ไม่มีอยู่ไม่เปลี่ยนหน้า');
location.hash = '#compare'; // จำลองกดย้อนกลับ/แก้ลิงก์เอง
listeners['window:hashchange'].forEach(fn => fn({}));
assert.equal(run('state.page'), 'compare', 'เปลี่ยนลิงก์แล้วต้องไปหน้านั้น');

// ---------- 3) ลบแผนแล้วกู้คืนได้ ----------
run(`samplePlan(); state.plans = [{ id: 'a', name: 'แผน A', versions: [{ v: 1, at: 0, inp: clone(state.draft) }] }];`);
click({ delete: 'a' });
assert.equal(run('state.plans.length'), 0, 'กดลบแล้วแผนต้องหายจากรายการ');
assert.equal(JSON.parse(store['rw.plans.budget.v1']).length ?? JSON.parse(store['rw.plans.budget.v1']).plans.length, 0, 'ลบแล้วต้องบันทึกลง localStorage');
click({ action: 'undo-delete' });
assert.equal(run('state.plans.length'), 1, 'กดกู้คืนแล้วแผนต้องกลับมา');

// ---------- 4) เก็บได้สูงสุด 10 เวอร์ชัน ลบเวอร์ชันเก่าสุดให้เอง ----------
run('var pl = state.plans[0]; for (let i = 0; i < 10; i++) addVersion(pl, clone(last(pl).inp));');
assert.equal(run('pl.versions.length'), run('MAX_VERSIONS'), 'เก็บไม่เกินจำนวนเวอร์ชันสูงสุด');
assert.equal(run('pl.versions[0].v'), 2, 'เวอร์ชันที่ 1 ซึ่งเก่าที่สุดถูกลบ');
assert.equal(run('last(pl).v'), 11);

// ---------- 5) สร้างแผนได้ไม่เกิน 10 แผน ----------
run(`state.plans = Array.from({ length: MAX_PLANS }, (_, i) => ({ id: 'p' + i, name: 'แผน ' + i, versions: [{ v: 1, at: 0, inp: clone(last(pl).inp) }] }));`);
assert.equal(run('canAddPlans()'), false, 'มีครบ 10 แผนแล้วสร้างเพิ่มไม่ได้');
click({ copy: 'p0' });
assert.equal(run('state.plans.length'), run('MAX_PLANS'), 'ทำสำเนาเกินจำนวนสูงสุดไม่ได้');

// ---------- 6) แผนเบื้องต้นอายุ 60+ ไม่มีงวดออม ต้องใส่เงินออมต่อเดือนเป็น 0 ----------
run(
  "state.plans = []; newQuickPlan(); state.draft.cur = 65; state.draft.finance.income = 20000;" +
    ' state.draft.monthlyItems[0].amount = 15000; state.draft.quickRetireExpense = 15000;' +
    ' state.draft.assetEntries[0].balance = 800000;'
);
run('saveQuick()');
assert.ok(run("state.errors['monthlyItems.1.amount']"), 'ช่องเงินออมว่าง ต้องแจ้งให้กรอก');
run('state.draft.monthlyItems[1].amount = 3000; saveQuick()');
assert.ok(run("state.errors['monthlyItems.1.amount']").includes('กรุณาใส่ 0'), 'อายุ 65 ใส่เงินออม > 0 ต้องแจ้งให้ใส่ 0');
assert.equal(run('state.plans.length'), 0, 'ข้อมูลไม่ครบยังไม่บันทึก');
run('state.draft.monthlyItems[1].amount = 0; saveQuick()');
assert.deepEqual(run('JSON.stringify(state.errors)'), '{}');
assert.equal(run('state.plans.length'), 1);
assert.equal(run('last(state.plans[0]).inp.mon'), 0);

console.log('actions ok', used.size, 'actions');

// ---------- แผนรุ่นเก่าที่ไม่ผ่านเงื่อนไขของระบบรุ่นนี้ ถูกข้าม ไม่ค้างในหน้าแผนของฉัน ----------
run(`samplePlan(); var okPlan = clone(state.draft), oldPlan = clone(state.draft); oldPlan.cur = 99; oldPlan.ret = 99;`);
const parsed = JSON.parse(
  run(`JSON.stringify(parsePlans([{ id: 'ok', name: 'ใช้ได้', versions: [{ v: 1, at: 0, inp: okPlan }] }, { id: 'old', name: 'แผนเกษียณอายุ 60 ปี', versions: [{ v: 1, at: 0, inp: oldPlan }] }]))`)
);
assert.equal(parsed.plans.length, 1, 'เหลือเฉพาะแผนที่ใช้ได้');
assert.equal(parsed.plans[0].name, 'ใช้ได้');
assert.equal(parsed.skipped, 1, 'นับแผนรุ่นเก่าที่ข้าม');
run(`state.plans = parsePlans([{ id: 'ok', name: 'ใช้ได้', versions: [{ v: 1, at: 0, inp: okPlan }] }]).plans; state.page = 'plans';`);
const plansHtml = run('plansPage()');
assert.ok(!plansHtml.includes('แผนเดิมต้องตรวจข้อมูล'), 'ไม่มีการ์ดแผนเดิมต้องตรวจข้อมูลแล้ว');
assert.ok(plansHtml.includes('นำเข้าไฟล์แผน') && plansHtml.includes('ดาวน์โหลดไฟล์สำรองแผน'), 'มีปุ่มไฟล์แผนในหน้าแผนของฉัน');
assert.ok(!plansHtml.includes('storage-banner'), 'ไม่มีแถบคำอธิบายการเก็บข้อมูลแล้ว');
run('state.plans = []');
assert.ok(!run('plansPage()').includes('ดาวน์โหลดไฟล์สำรองแผน'), 'ยังไม่มีแผน ไม่ต้องแสดงปุ่มดาวน์โหลด');
for (const page of ['resultsPage', 'comparePage', 'methodPage'])
  assert.ok(!run(page + '()').includes('data-action="export"'), page + ' ต้องไม่มีปุ่มดาวน์โหลดไฟล์สำรองแผน');

// ---------- เงินออมเพิ่มขึ้นต่อปี ค่าเริ่มต้น 2% ----------
assert.equal(run('blankPlan().step'), 2, 'แผนใหม่ตั้งเงินออมเพิ่มขึ้นปีละ 2%');
assert.ok(run('(state.draft = blankPlan(), state.quick = false, state.step = 3, formPage())').includes('data-field="step"'), 'ขั้นที่ 4 มีช่องเงินออมเพิ่มขึ้นต่อปี');
assert.ok(!run('formPage()').includes('อ่านก่อนกำหนดผลตอบแทน'), 'ไม่มีหัวข้ออ่านก่อนกำหนดผลตอบแทนแล้ว');

// ---------- ค่าใช้จ่ายหลังเกษียณ: ปรับ / ไม่ปรับตามเงินเฟ้อถึงวันเกษียณ ----------
// กรณีเดียวกับเครื่องคำนวณ SET แบบ "ไม่ปรับค่าด้วยอัตราเงินเฟ้อ": 25,000 บาท เงินเฟ้อ 3% ผลตอบแทนหลังเกษียณ 1.15% ใช้ 25 ปี
// SET ได้ 9,402,000 บาท (คิดรายปี) ระบบคิดรายเดือนจึงต่างเล็กน้อย
run(`samplePlan(); var sp = clone(state.draft); Object.assign(sp, { cur: 43, ret: 60, end: 85, exp: 25000, inf: 3, rPost: 1.15, incomes: [], lumps: [], expenses: [], healthPremiums: [], left: 0 });
  sp.career = { ...RWCareer.emptyCareer(), path: 'none', elderly: false }; RWCareer.syncCareer(sp); sp.incomes = sp.incomes.filter(x => !x.career);`);
const reqRetire = run(`Finance.calculate(Object.assign(clone(sp), { expBasis: 'retire' })).required`);
const reqToday = run(`Finance.calculate(Object.assign(clone(sp), { expBasis: 'today' })).required`);
assert.ok(Math.abs(reqRetire / 9402000 - 1) < 0.02, 'ไม่ปรับตามเงินเฟ้อ ใกล้เคียง SET ภายใน 2%: ' + reqRetire);
assert.ok(reqToday > reqRetire * 1.6, 'ปรับตามเงินเฟ้อ 17 ปี ต้องมากกว่าประมาณ 1.03^17 เท่า');
assert.equal(run(`Finance.calculate(clone(sp)).required`), reqToday, 'ค่าเริ่มต้นคือปรับตามเงินเฟ้อ');
assert.ok(run(`Object.keys(Finance.validate(Object.assign(clone(sp), { expBasis: 'x' }))).includes('expBasis')`), 'ค่าที่ไม่รู้จักไม่ผ่านการตรวจ');
