// ทดสอบขอบเขตการกรอกข้อมูลและความปลอดภัยของระบบ
// (อายุตามช่วงที่กำหนด, เงินห้ามติดลบ, แผนสูงสุด 10 แผน, ไฟล์นำเข้าที่เสีย, XSS)
// แต่ละกรณีมีรหัส เช่น TC-AGE-01 ตรงกับตาราง test case ในรายงาน
const vm = require('node:vm');
const F = require('../js/core/finance.js');
const P = require('../js/core/planning.js');
const C = require('../js/core/career.js');

let n = 0;
const ok = (cond, id) => {
  if (!cond) throw Error('ไม่ผ่าน ' + id);
  n++;
};
const clone = x => JSON.parse(JSON.stringify(x));

// แผนตั้งต้นที่ถูกต้อง ใช้เป็นฐานของทุกกรณี
function plan(x = {}) {
  const p = F.defaults();
  Object.assign(p, { cur: 35, ret: 60, end: 90, sav: 100000, mon: 5000, exp: 20000 }, x);
  p.finance.autoDebt = false;
  return p;
}
const errorsOf = (p, step = null) => F.validate(clone(p), step);
ok(Object.keys(errorsOf(plan())).length === 0, 'TC-BASE แผนตั้งต้นต้องผ่าน');

// ===== 1) อายุ (อายุปัจจุบัน 15–74, อายุเกษียณ 30–75, วางแผนถึงอายุ 70–90) =====
const ageCases = [
  // [รหัส, อายุปัจจุบัน, อายุเกษียณ, อายุสิ้นสุดแผน, ช่องที่ต้องผิด หรือ null = ต้องผ่าน]
  ['TC-AGE-01', 15, 30, 70, null], // ค่าต่ำสุดที่รับได้
  ['TC-AGE-02', 14, 60, 90, 'cur'], // อายุปัจจุบันต่ำกว่า 15
  ['TC-AGE-03', -5, 60, 90, 'cur'], // ติดลบ
  ['TC-AGE-04', 74, 75, 90, null], // ค่าสูงสุดที่รับได้
  ['TC-AGE-15', 1, 30, 90, 'cur'], // อายุ 1 ปีไม่ใช่ผู้วางแผนเกษียณ
  ['TC-AGE-16', 30, 76, 90, 'ret'], // อายุเกษียณเกิน 75
  ['TC-AGE-17', 30, 75, 90, null], // อายุเกษียณ 75 รับได้
  ['TC-AGE-18', 70, 70, 90, null], // เกษียณแล้ว ใส่อายุเกษียณเท่าอายุปัจจุบัน
  ['TC-AGE-19', 30, 60, 69, 'end'], // วางแผนถึงอายุต่ำกว่า 70
  ['TC-AGE-20', 75, 75, 90, 'cur'], // อายุปัจจุบันเกิน 74
  ['TC-AGE-05', 30, 60, 91, 'end'], // อายุสิ้นสุดแผนเกิน 90
  ['TC-AGE-06', 30, 29, 90, 'ret'], // อายุเกษียณต่ำกว่า 30
  ['TC-AGE-07', 30.5, 60, 90, 'cur'], // ไม่ใช่จำนวนเต็ม
  ['TC-AGE-08', 40, 35, 90, 'ret'], // เกษียณก่อนอายุปัจจุบัน
  ['TC-AGE-09', 30, 75, 75, 'end'], // สิ้นสุดแผนพร้อมเกษียณ
  ['TC-AGE-10', 60, 60, 90, null], // เกษียณทันที (ต้องไม่มีเงินออมต่อเดือน)
  ['TC-AGE-11', '', 60, 90, 'cur'], // เว้นว่าง
  ['TC-AGE-12', 'abc', 60, 90, 'cur'] // ไม่ใช่ตัวเลข
];
for (const [id, cur, ret, end, bad] of ageCases) {
  const e = errorsOf(plan({ cur, ret, end, mon: cur === ret ? 0 : 5000 }), 0);
  ok(bad ? Boolean(e[bad]) : !e.cur && !e.ret && !e.end, id);
}
// อายุว่างบอกให้กรอกอายุ
ok(errorsOf(plan({ ret: '' }), 0).ret === 'กรุณากรอกอายุ', 'TC-AGE-21 อายุเกษียณว่าง');

// ===== 1.1) สมมติฐานที่ต้องสมจริง =====
for (const [id, x, key] of [
  ['TC-RATE-01', { planMode: 'investment', rPre: 30 }, 'rPre'],
  ['TC-RATE-02', { planMode: 'investment', rPost: -50 }, 'rPost'],
  ['TC-RATE-03', { planMode: 'investment', rPre: 15, rPost: -10 }, null],
  ['TC-RATE-04', { inf: 14 }, 'inf'],
  ['TC-RATE-05', { inf: 8 }, null],
  ['TC-RATE-06', { planMode: 'investment', rPre: 3, step: 20 }, 'step'],
  ['TC-RATE-07', { planMode: 'investment', rPre: 3, step: 10 }, null],
  ['TC-RATE-08', { planMode: 'investment', rPre: 2, fee: 2.5 }, 'fee'],
  ['TC-RATE-09', { planMode: 'investment', rPre: 3, fee: 1 }, null]
]) {
  const e = errorsOf(plan(x), 3);
  ok(key ? Boolean(e[key]) : !Object.keys(e).length, id);
}

// อายุในรายการอื่น ๆ ก็ต้องไม่เกิน 100
const debt = plan();
Object.assign(debt.finance, { debtPayment: 5000, debtEndAge: 101, autoDebt: true });
ok(errorsOf(debt, 1)['finance.debtEndAge'], 'TC-AGE-13 อายุผ่อนหมดเกิน 100');
ok(errorsOf(plan({ lumps: [{ label: 'ก', amount: 1, age: 95, type: 'income', basis: 'start' }] }), 2)['lumps.0.age'], 'TC-AGE-14 อายุรับเงินก้อนเกินอายุสิ้นสุดแผน');

// ===== 2) จำนวนเงิน (ห้ามติดลบ และไม่เกินเพดาน) =====
const NEG = 'ห้ามติดลบ กรอกตั้งแต่ 0 ขึ้นไป';
ok(errorsOf(plan({ sav: -1 }), 2).sav === NEG, 'TC-MON-01 เงินออมที่มีอยู่ติดลบ');
ok(errorsOf(plan({ mon: -500 }), 2).mon === NEG, 'TC-MON-02 เงินออมต่อเดือนติดลบ');
ok(errorsOf(plan({ exp: -1 }), 2).exp === NEG, 'TC-MON-03 ค่าใช้จ่ายหลังเกษียณติดลบ');
ok(errorsOf(plan({ finance: { ...plan().finance, income: -1000 } }), 1)['finance.income'] === NEG, 'TC-MON-04 เงินเดือนติดลบ');
ok(errorsOf(plan({ finance: { ...plan().finance, income: 2e8 } }), 1)['finance.income'], 'TC-MON-05 เงินเดือนเกิน 100 ล้านบาท');
ok(!errorsOf(plan({ finance: { ...plan().finance, income: 0 } }), 1)['finance.income'], 'TC-MON-06 เงินเดือน 0 รับได้');
ok(!errorsOf(plan({ finance: { ...plan().finance, income: 25000.5 } }), 1)['finance.income'], 'TC-MON-07 ทศนิยมรับได้');
ok(errorsOf(plan({ exp: 2e8 }), 2).exp, 'TC-MON-08 ค่าใช้จ่ายต่อเดือนเกิน 100 ล้านบาท');
ok(errorsOf(plan({ sav: 2e12 }), 2).sav, 'TC-MON-09 เงินออมเกิน 1 ล้านล้านบาท');
const inc = { label: 'บำนาญ', amount: -1, start: 60, end: 90, basis: 'start', index: false };
ok(errorsOf(plan({ incomes: [inc] }), 2)['incomes.0.amount'] === NEG, 'TC-MON-10 รายได้หลังเกษียณติดลบ');
const monthly = plan({ monthlyMode: 'items', monthlyItems: [{ label: 'ข้าว', kind: 'expense', category: 'food', amount: -10 }] });
ok(P.monthlyErrors(monthly)['monthlyItems.0.amount'] === NEG, 'TC-MON-11 รายการรายเดือนติดลบ');
const asset = plan({ assetEntryMode: 'items', assetInventoryComplete: true, assetEntries: [{ label: 'ฝาก', type: 'deposit', balance: -1, retirementAmount: 0 }] });
ok(P.assetErrors(asset)['assetEntries.0.balance'] === NEG, 'TC-MON-12 ยอดเงินฝากติดลบ');
const hh = plan({ scope: 'household', household: { members: [{ type: 'child', amount: -100, mode: 'plan', years: '' }] } });
ok(errorsOf(hh, 0)['household.members.0.amount'] === NEG, 'TC-MON-13 เงินส่งให้สมาชิกติดลบ');

// ===== 3) รูปแบบตัวเลข (รับเฉพาะเลขฐานสิบธรรมดา) =====
for (const [id, v, good] of [
  ['TC-NUM-01', '1500', true],
  ['TC-NUM-02', '1500.75', true],
  ['TC-NUM-03', ' 1500 ', true],
  ['TC-NUM-04', '1e5', false],
  ['TC-NUM-05', '0x10', false],
  ['TC-NUM-06', 'Infinity', false],
  ['TC-NUM-07', '1,500', false],
  ['TC-NUM-08', '๑๕๐๐', false]
])
  ok(P.isNumber(v) === good, id);
ok(errorsOf(plan({ sav: '1e5' }), 2).sav, 'TC-NUM-09 1e5 ในช่องเงินถูกปฏิเสธ');

// ===== 4) ข้อมูลที่ต้องสัมพันธ์กัน =====
const gov = plan({ ret: 40, career: { ...C.emptyCareer(), path: 'gov_gpf', gov: { salary: 30000, years: 30, initial: '' } } });
ok(errorsOf(gov, 2)['career.gov.years'], 'TC-REL-01 อายุราชการ 30 ปี แต่เกษียณอายุ 40');
gov.career.gov.years = 25;
ok(!errorsOf(gov, 2)['career.gov.years'], 'TC-REL-02 อายุราชการ 25 ปี เกษียณ 40 รับได้');
ok(errorsOf(plan({ career: { ...C.emptyCareer(), path: 'hacker' } }), 2)['career.path'], 'TC-REL-03 สายอาชีพที่ไม่มีในรายการ');
const badMember = plan({ scope: 'household', household: { members: [{ type: 'pet', amount: 1000, mode: 'forever' }] } });
const be = errorsOf(badMember, 0);
ok(be['household.members.0.type'] && be['household.members.0.mode'], 'TC-REL-04 ประเภท/ระยะเวลาของสมาชิกผิด');
const longIncome = { ...inc, amount: 1000, end: 91 };
ok(errorsOf(plan({ incomes: [longIncome] }), 2)['incomes.0.end'].includes('35–90'), 'TC-REL-05 "ถึงอายุ" เกินแผน บอกช่วงตามที่ผู้ใช้เห็น');
ok(errorsOf(plan({ name: 'ก'.repeat(101) }), 0).name, 'TC-REL-06 ชื่อแผนยาวเกิน 100 ตัวอักษร');

// ===== 5) ข้อมูลเสียจากไฟล์นำเข้า: ต้องไม่ทำให้ระบบพัง =====
const dirty = F.migrate({
  schemaVersion: 2, cur: 35, ret: 60, end: 90, sav: 0, mon: 0, exp: 10000,
  incomes: [null, 'abc', 5], expenses: {}, lumps: 'x', healthPremiums: [null],
  household: 'abc', finance: 'abc', career: [], savingGuide: 7, monthlyItems: [null]
});
ok(dirty.incomes.length === 0 && dirty.expenses.length === 0 && dirty.lumps.length === 0, 'TC-IMP-01 ตัดแถวที่ไม่ใช่ object');
ok(Array.isArray(dirty.household.members) && typeof dirty.finance === 'object', 'TC-IMP-02 household/finance ผิดชนิดถูกแทนด้วยค่าเริ่มต้น');
let crashed = false;
try {
  F.validate(clone(dirty));
} catch (_) {
  crashed = true;
}
ok(!crashed, 'TC-IMP-03 ตรวจข้อมูลเสียได้โดยไม่พัง');

// ===== 6) ระดับแอป: จำนวนแผน เวอร์ชัน ไฟล์นำเข้า XSS =====
const store = {};
const node = () => ({ innerHTML: '', textContent: '', focus() {}, addEventListener() {}, classList: { add() {}, remove() {}, toggle() {} } });
const nodes = {};
const context = vm.createContext({
  console, Date, Math, JSON, Number, String, Array, Object, Map, Set, Intl, Promise, structuredClone,
  setTimeout() {}, clearTimeout() {},
  location: { hash: '' },
  history: { replaceState() {} },
  localStorage: { getItem: k => store[k] ?? null, setItem: (k, v) => (store[k] = String(v)) },
  document: {
    querySelector: k => (nodes[k] ??= node()),
    querySelectorAll: () => [],
    addEventListener() {},
    body: { classList: { toggle() {} } }
  },
  window: { addEventListener() {}, scrollTo() {} }
});
const { scripts } = require('./load-app.cjs');
for (const s of scripts) vm.runInContext(s, context);
const run = code => vm.runInContext(code, context);

ok(run('MAX_PLANS') === 10, 'TC-PLAN-01 สูงสุด 10 แผน');
run(`samplePlan(); state.plans = Array.from({ length: 9 }, (_, i) => ({ id: 'p' + i, name: 'แผน ' + i, versions: [{ v: 1, at: 0, inp: clone(state.draft) }] }));`);
ok(run('canAddPlans()') === true, 'TC-PLAN-02 มี 9 แผน ยังเพิ่มได้');
run(`state.plans.push({ id: 'p9', name: 'แผน 9', versions: [{ v: 1, at: 0, inp: clone(state.draft) }] })`);
ok(run('canAddPlans()') === false, 'TC-PLAN-03 ครบ 10 แผน เพิ่มไม่ได้');
run("state.page = 'plans'; newPlan()");
ok(run('state.page') !== 'form' && nodes['#notice'].innerHTML.includes('สูงสุด 10 แผน'), 'TC-PLAN-04 กดสร้างแผนเมื่อครบแล้วแจ้งเตือน');
ok(run('plansPage()').includes('10/10'), 'TC-PLAN-05 หน้าแผนของฉันแสดงจำนวนแผน');

run(`const pl = state.plans[0]; for (let i = 0; i < 60; i++) addVersion(pl, clone(last(pl).inp));`);
ok(run('state.plans[0].versions.length') === 10, 'TC-PLAN-06 เก็บไม่เกิน 10 เวอร์ชันต่อแผน');
ok(run('last(state.plans[0]).v') === 61, 'TC-PLAN-07 เลขเวอร์ชันล่าสุดยังนับต่อ');
ok(run('state.plans[0].versions[0].v') === 52, 'TC-PLAN-08 เวอร์ชันที่เก็บคือ 10 เวอร์ชันล่าสุด (52–61)');

// ไฟล์นำเข้า: แผนดี 1 + แผนเสีย 3 → รับเฉพาะแผนดี
run(`var good = { id: 'g', name: 'ดี', versions: [{ v: 1, at: 0, inp: clone(state.draft) }] };
var bad1 = { id: 'b1', name: 'เสีย', versions: [{ v: 1, at: 0, inp: 'garbage' }] };
var bad2 = null;
var bad3 = { id: 'b3', versions: 'x' };
var r = parsePlans({ plans: [good, bad1, bad2, bad3] });`);
ok(run('r.plans.length') === 1 && run('r.skipped') === 3, 'TC-IMP-04 ข้ามเฉพาะแผนที่เสีย');
ok(run(`(() => { try { parsePlans({ nope: 1 }); return false } catch (e) { return true } })()`), 'TC-IMP-05 ไฟล์ที่ไม่ใช่รายการแผนถูกปฏิเสธ');
run(`var many = { plans: [{ ...good, versions: Array.from({ length: 120 }, (_, i) => ({ v: i + 1, at: 0, inp: clone(state.draft) })) }] };`);
ok(run('parsePlans(many).plans[0].versions.length') === 10, 'TC-IMP-06 ไฟล์ที่มีเวอร์ชันเกินถูกตัดเหลือ 10');

// prototype pollution จากไฟล์นำเข้า
run(`parsePlans(JSON.parse('{"plans":[{"__proto__":{"polluted":1},"id":"x","name":"x","versions":[{"v":1,"at":0,"inp":{"__proto__":{"polluted":1},"constructor":{"prototype":{"polluted":1}},"cur":35,"ret":60,"end":90}}]}]}'))`);
ok(run('({}).polluted') === undefined, 'TC-SEC-01 คีย์ __proto__ ในไฟล์ไม่แก้ Object.prototype');

// XSS: ข้อความที่มี HTML ต้องถูกแปลงเป็นตัวอักษร ไม่กลายเป็นแท็ก
const payload = '<img src=x onerror=alert(1)>';
run(`state.plans = [{ id: 'x', name: ${JSON.stringify(payload)}, versions: [{ v: 1, at: 0, inp: clone(state.draft) }] }]`);
ok(!run('plansPage()').includes(payload), 'TC-SEC-02 ชื่อแผนที่มี HTML ถูก escape');
run(`state.draft.finance.debtEndAge = ${JSON.stringify(payload)}; state.draft.finance.debtPayment = 1000; state.step = 1;`);
ok(!run('formPage()').includes(payload), 'TC-SEC-03 อายุผ่อนหมดที่มี HTML ถูก escape');
const index = require('./load-app.cjs').index;
ok(/Content-Security-Policy/.test(index) && /script-src 'self'/.test(index) && /connect-src 'none'/.test(index), 'TC-SEC-04 มี CSP กันสคริปต์แทรกและการส่งข้อมูลออก');

console.log('limits ok', n);
