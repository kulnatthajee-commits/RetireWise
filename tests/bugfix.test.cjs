// ทดสอบบั๊กที่แก้: (1) ส่วนขาดก่อนเกษียณต้องหักออกจากทุน ณ เกษียณ (2) ฐานราคาเบี้ยประกันสุขภาพ
const F = require('../js/core/finance.js');
const P = require('../js/core/planning.js');
const L = require('../js/core/ledger.js');
let n = 0;
const ok = (c, m) => {
  if (!c) throw Error(m);
  n++;
};
const near = (a, b, m, tol = 1e-6) => ok(Math.abs(a - b) <= tol * Math.max(1, Math.abs(b)), `${m}: ${a} ≠ ${b}`);

function plan(x = {}) {
  const p = F.migrate({
    schemaVersion: 2, name: 't', scope: 'personal', planMode: 'investment',
    cur: 35, ret: 55, end: 85, sav: 10000, mon: 22000, exp: 10000,
    rPre: 3, rPost: 3, inf: 3, step: 0, fee: 0, left: 0, leftToday: true, ...x
  });
  p.finance.autoDebt = false;
  return p;
}

// 1) ส่วนขาดก่อนเกษียณ: รายจ่ายก้อน 500,000 ตอนอายุ 36 ที่เงินไม่พอ
const car = { label: 'ซื้อรถ', type: 'expense', amount: 500000, age: 36, basis: 'today' };
const withCar = F.calculate(plan({ lumps: [car] }));
ok(withCar.prefixShortage > 0, 'ต้องมีส่วนขาดก่อนเกษียณ');
near(withCar.projected, withCar.cash - withCar.prefixShortage, 'projected = cash − prefixShortage');
near(withCar.gap, withCar.projected - withCar.required, 'gap ใช้ทุนสุทธิ');
ok(withCar.coverage < 100, 'ความครอบคลุมต้องไม่เกินจริง (เดิม 102.8%)');
ok(withCar.success === false, 'มีเดือนเงินขาด ต้องไม่ผ่าน');
// ไม่มีส่วนขาด: projected เท่าเงินสดเหมือนเดิม
const clean = F.calculate(plan());
ok(clean.prefixShortage === 0, 'แผนปกติไม่มีส่วนขาดก่อนเกษียณ');
near(clean.projected, clean.cash, 'แผนปกติ projected = cash');
// สมการแยกส่วนในหน้าผลลัพธ์ต้องรวมได้เท่า projected
for (const p of [plan({ lumps: [car] }), plan()]) {
  const c = F.calculate(p),
    d = L.metrics(p, c, F.requiredContribution(p), F.buildSchedule(p));
  near(d.start + d.saving + d.employer + d.lumps - d.expenses + d.growth, c.projected, 'P = S+C+E+L−X+G');
}
// ข้อความระดับเมื่อเงินถึงเป้าหมายแต่บางช่วงอายุไม่เพียงพอ
ok(P.sufficiency({ coverage: 120, success: false }).label.includes('บางช่วงอายุไม่เพียงพอ'), 'label coverage≥100');
ok(P.sufficiency({ coverage: 90, success: false }).label.includes('ใกล้ถึงเป้าหมาย') && !P.sufficiency({ coverage: 90, success: false }).label.includes('บางช่วงอายุ'), 'label coverage 80–99');

// 2) เบี้ยประกันสุขภาพ: ราคาวันนี้ต้องปรับเงินเฟ้อถึงอายุเริ่มช่วง
function health(basis, index = false) {
  const p = plan({ mon: 0, exp: 0, sav: 1e6, rPre: 0, rPost: 0, inf: 3 });
  p.healthPremiums = [{ amount: 12000, everyMonths: 12, start: 60, end: 62, basis, index }];
  ok(Object.keys(P.healthErrors(p)).length === 0, 'health band ถูกต้อง');
  return F.buildSchedule(p).schedule;
}
const today = health('today'),
  start = health('start'),
  m60 = (60 - 35) * 12;
near(today[m60].expense, 12000 * 1.03 ** 25, 'ราคาวันนี้ ปรับเงินเฟ้อ 25 ปี');
near(start[m60].expense, 12000, 'ยอดจริง ณ อายุเริ่ม ไม่ปรับ');
near(health('today', true)[m60 + 12].expense, 12000 * 1.03 ** 26, 'ราคาวันนี้ + เพิ่มหลังเริ่ม');
// แผนเก่าที่ไม่มี basis ต้องคงความหมายเดิม (ยอดจริง ณ อายุเริ่ม)
const old = F.migrate({
  schemaVersion: 2, name: 'old', scope: 'personal', cur: 35, ret: 55, end: 85, sav: 0, mon: 0, exp: 0,
  healthPremiums: [{ amount: 12000, everyMonths: 12, start: 60, end: 62, index: false }]
});
ok(old.healthPremiums[0].basis === 'start', 'migrate ใส่ basis start ให้แผนเก่า');
const bad = plan();
bad.healthPremiums = [{ amount: 1, everyMonths: 12, start: 60, end: 62, basis: 'x', index: false }];
ok(P.healthErrors(bad)['healthPremiums.0.basis'], 'basis ผิดต้องแจ้ง error');

console.log('bugfix ok', n);
