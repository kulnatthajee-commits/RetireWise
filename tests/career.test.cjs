'use strict';
// สายอาชีพ: สูตรประมาณบำนาญตามแหล่งอ้างอิง และแถวที่สร้างให้ผลเท่ากับกรอกเอง
const assert = require('node:assert/strict');
const C = require('../js/core/career.js');
const Finance = require('../js/core/finance.js');

// เพดานค่าจ้าง ม.33 แบบขั้นบันได
assert.equal(C.ssoCeiling(2025), 15000);
assert.equal(C.ssoCeiling(2027), 17500);
assert.equal(C.ssoCeiling(2030), 20000);
assert.equal(C.ssoCeiling(2040), 23000);
// ตัวอย่างจากข่าว: ส่ง 20 ปี ค่าจ้าง 15,000 → 27.5% = 4,125 บาท
assert.equal(C.ssoRate(20), 0.275);
assert.equal(C.ssoPension(20, 15000, 2025).amount, 4125);
// ส่ง 25 ปี เพดาน 23,000 → 35% = 8,050 บาท
assert.equal(C.ssoPension(25, '', 2045).amount, 8050);
assert.equal(C.ssoRate(14), 0);
// ม.39 ครบ 15 ปี = 960 บาท
assert.equal(C.sso39Pension(15).amount, 960);
// ข้าราชการ กบข.: (30,000 × 25) ÷ 50 = 15,000 และไม่เกิน 70%
assert.equal(C.govGpfPension(30000, 25).amount, 15000);
assert.equal(C.govGpfPension(30000, 40).amount, 21000);
assert.equal(C.govOldPension(30000, 40).amount, 24000);

const base = () => ({ ...Finance.defaults(), name: 't', scope: 'personal', cur: 40, ret: 60, end: 90, sav: 100000, mon: 5000, exp: 20000, inf: 2, rPre: 3, rPost: 2, incomes: [], lumps: [], employer: 1000 });

// พนักงานบริษัท: บำนาญเริ่ม 60 + เบี้ยยังชีพ 3 ช่วง
{
  const p = base();
  p.career = { path: 'private', sso: { years: 25, wage: '' }, pvd: false };
  C.syncCareer(p, 2026);
  assert.equal(p.incomes[0].amount, 8050);
  assert.equal(p.incomes[0].start, 60);
  assert.equal(p.incomes.filter(x => x.career === 'elderly').length, 3);
  assert.equal(p.employer, 0, 'ไม่มี PVD ต้องไม่มีเงินนายจ้างสมทบ');
  C.syncCareer(p, 2026);
  assert.equal(p.incomes.length, 4, 'sync ซ้ำไม่เพิ่มแถวซ้ำ');
}
// มี PVD → คงเงินนายจ้างสมทบ
{
  const p = base();
  p.career = { path: 'private', sso: { years: 10 }, pvd: true };
  C.syncCareer(p, 2026);
  assert.equal(p.employer, 1000);
  assert.equal(p.incomes.filter(x => x.career === 'sso').length, 0, 'ไม่ถึง 15 ปีไม่มีบำนาญ');
}
// ข้าราชการไม่ได้รับเบี้ยยังชีพ, ต่ำกว่า 10 ปีได้บำเหน็จ
{
  const p = base();
  p.career = { path: 'gov_gpf', gov: { salary: 40000, years: 8, initial: 50000 } };
  C.syncCareer(p, 2026);
  assert.equal(p.incomes.length, 0);
  assert.deepEqual(p.lumps.map(x => x.amount), [320000, 50000]);
}
// ไม่ได้เลือกสาย → ไม่แตะแผนเดิม
{
  const p = base();
  C.syncCareer(p, 2026);
  assert.equal(p.incomes.length, 0);
  assert.equal(p.employer, 1000);
}
// แถวที่สร้าง = กรอกเอง
{
  const p = base();
  p.career = { path: 'self39', m39: { years: 20 }, elderly: false };
  const auto = C.syncCareer(JSON.parse(JSON.stringify(p)), 2026);
  const manual = JSON.parse(JSON.stringify(p));
  delete manual.career;
  manual.employer = 0; // สาย ม.39 ไม่มีนายจ้างสมทบ
  manual.incomes.push({ label: 'ม.39', amount: 1320, start: 60, end: 90, basis: 'start', index: false });
  assert.equal(Math.round(Finance.calculate(auto).projected), Math.round(Finance.calculate(manual).projected));
  assert.equal(Math.round(Finance.calculate(auto).required), Math.round(Finance.calculate(manual).required));
  assert.deepEqual(Finance.validate(auto), {});
}
// ตรวจข้อมูล
{
  const p = base();
  p.career = { path: 'gov_old', gov: { salary: '', years: 70 } };
  const e = C.careerErrors(p);
  assert.ok(e['career.gov.salary'] && e['career.gov.years']);
}
console.log('ผ่าน career');

// ข้าราชการกรอกเงินเดือนปัจจุบัน: บำนาญ/บำเหน็จเป็นค่าเงินวันนี้ สูตรปรับเงินเฟ้อถึงวันเกษียณให้
{
  const p = base();
  p.inf = 3;
  p.career = { path: 'gov_gpf', gov: { salary: 30000, years: 25, initial: '' }, elderly: false };
  C.syncCareer(p, 2026);
  const row = p.incomes.find(x => x.career === 'gov');
  assert.equal(row.amount, 15000, 'บำนาญจากเงินเดือนปัจจุบัน');
  assert.equal(row.basis, 'today', 'บำนาญเป็นค่าเงินวันนี้');
  const s = Finance.buildSchedule(p).schedule,
    first = s[(p.ret - p.cur) * 12];
  assert.ok(Math.abs(first.income - 15000 * 1.03 ** (p.ret - p.cur)) < 1e-6, 'เดือนแรกหลังเกษียณปรับเงินเฟ้อแล้ว');
  p.career.gov.years = 8;
  C.syncCareer(p, 2026);
  assert.equal(p.lumps.find(x => x.career === 'gov').basis, 'today', 'บำเหน็จเป็นค่าเงินวันนี้');
}

// ===== รอบ 20 พ.ย. 2569: เงินก้อนตามสายงาน และสายนักศึกษา =====
// ค่าชดเชยเกษียณตามอายุงาน (กฎหมายคุ้มครองแรงงาน)
assert.equal(C.severanceDays(0.5), 30);
assert.equal(C.severanceDays(2), 90);
assert.equal(C.severanceDays(5), 180);
assert.equal(C.severanceDays(8), 240);
assert.equal(C.severanceDays(15), 300);
assert.equal(C.severanceDays(25), 400);
assert.equal(C.severancePay(30000, 25).amount, 400000);
// บำเหน็จ ม.33 ส่งไม่ถึง 15 ปี: 3% ของค่าจ้าง × จำนวนเดือน × 2 (ลูกจ้าง + นายจ้าง)
assert.equal(C.ssoLump(10, 15000, 2025).amount, 108000);
assert.equal(C.ssoLump(0.5, 15000, 2025).amount, 2700, 'ไม่ถึง 12 เดือนได้เฉพาะส่วนของลูกจ้าง');
assert.equal(C.ssoLump(15, 15000, 2025).amount, 0, 'ครบ 15 ปีได้บำนาญ ไม่ใช่บำเหน็จ');
// ม.40 ทางเลือกที่ 2 = 50 บาท/เดือน · ทางเลือกที่ 3 = 150 บาท/เดือน + 10,000 เมื่อครบ 180 เดือน
assert.equal(C.m40Lump('2', 15), 9000);
assert.equal(C.m40Lump('3', 15), 37000);
assert.equal(C.m40Lump('3', 14), 25200);
assert.equal(C.m40Lump('1', 20), 0);
// กอช. รัฐสมทบ 50% / 80% / 100% ตามอายุ ไม่เกิน 1,800 บาทต่อปี
assert.equal(C.nsfMatch(1000, 25, 60), 6 * 500 + 20 * 800 + 9 * 1000);
assert.equal(C.nsfMatch(30000, 59, 60), 1800);
{
  // พนักงานบริษัท ส่ง 10 ปี: ได้บำเหน็จเป็นเงินก้อนตอน 60 + ค่าชดเชย (ราคาวันนี้)
  const p = base();
  p.career = { path: 'private', sso: { years: 10, wage: 15000 }, pvd: false, sev: { salary: 30000, years: 25 } };
  C.syncCareer(p, 2026);
  const sso = p.lumps.find(x => x.career === 'sso'),
    sev = p.lumps.find(x => x.career === 'severance');
  assert.equal(sso.amount, 108000);
  assert.equal(sso.age, 60);
  assert.equal(sev.amount, 400000);
  assert.equal(sev.basis, 'today');
  assert.deepEqual(Finance.validate(p), {});
}
{
  // ค่าชดเชยกรอกช่องเดียว = ข้อผิดพลาด
  const p = base();
  p.career = { path: 'private', sso: { years: 20 }, pvd: false, sev: { salary: 30000, years: '' } };
  assert.ok(C.careerErrors(p)['career.sev.years']);
}
{
  // อาชีพอิสระ: ม.40 ทางเลือกที่ 3 ส่ง 20 ปี + รัฐสมทบ กอช.
  const p = base();
  p.career = { path: 'freelance', m40: { option: '3', years: 20 }, nsfYearly: 3600 };
  C.syncCareer(p, 2026);
  assert.equal(p.lumps.find(x => x.career === 'm40').amount, 46000);
  assert.equal(p.lumps.find(x => x.career === 'nsf').amount, 20 * 1800);
  // ยอดจากแอป SSO+ ใช้แทนค่าประมาณ
  p.career.m40Lump = 50000;
  C.syncCareer(p, 2026);
  assert.equal(p.lumps.find(x => x.career === 'm40').amount, 50000);
}
{
  // นักศึกษา: เริ่มออมเมื่อเริ่มทำงาน
  const p = { ...base(), cur: 20, ret: 60, end: 90, sav: 0, mon: 5000 };
  p.career = { path: 'student', student: { startAge: 23, expect: 'unknown' } };
  C.syncCareer(p, 2026);
  assert.equal(p.saveStart, 23);
  assert.equal(p.incomes.filter(x => x.career === 'sso').length, 0, 'ยังไม่ทราบสายงาน ไม่นับสวัสดิการ');
  assert.equal(p.incomes.filter(x => x.career === 'elderly').length, 3);
  const b = Finance.buildSchedule(p);
  assert.equal(b.schedule[35].contribution, 0, 'ก่อนอายุ 23 ยังไม่ออม');
  assert.equal(b.schedule[36].contribution, 5000);
  const now = { ...JSON.parse(JSON.stringify(p)) };
  delete now.saveStart;
  assert.ok(Finance.calculate(p).projected < Finance.calculate(now).projected);
  assert.ok(Finance.requiredContribution(p) > Finance.requiredContribution(now));
  // คาดว่าจะทำงานบริษัท: นับบำนาญประกันสังคมจากอายุงาน 37 ปี
  p.career.student.expect = 'private';
  C.syncCareer(p, 2026);
  assert.equal(p.incomes.find(x => x.career === 'sso').amount, Math.round((0.2 + 0.015 * 22) * C.ssoAverageCeiling(2066)));
  // เปลี่ยนเป็นสายอื่น: ไม่มีอายุเริ่มออมแล้ว
  p.career.path = 'none';
  C.syncCareer(p, 2026);
  assert.equal(p.saveStart, undefined);
}
{
  // อายุเริ่มทำงานต้องอยู่ระหว่างอายุปัจจุบันถึงก่อนเกษียณ
  const p = { ...base(), cur: 20, ret: 60 };
  p.career = { path: 'student', student: { startAge: 18, expect: 'unknown' } };
  assert.ok(C.careerErrors(p)['career.student.startAge']);
  p.career.student.startAge = 60;
  assert.ok(C.careerErrors(p)['career.student.startAge']);
  p.career.student.startAge = '';
  assert.ok(C.careerErrors(p)['career.student.startAge']);
  p.career.student.startAge = 22;
  assert.equal(C.careerErrors(p)['career.student.startAge'], undefined);
}
console.log('ผ่าน career (เงินก้อนตามสายงาน และสายนักศึกษา)');

// ช่องเงินเดือนก่อนเกษียณ ม.33 แบบเลือก 2 ทาง (ถึงเพดาน / กรอกเอง)
{
  const plan = mode => ({ cur: 30, ret: 60, end: 85, career: { path: 'private', sso: { years: 38, wage: 12535, wageMode: mode } } });
  const ssoAmount = p => C.careerRows(p, 2026).incomes.find(x => x.career === 'sso').amount;
  const atCap = C.ssoPension(38, '', 2056).amount;
  assert.equal(ssoAmount(plan('cap')), atCap, 'เลือกถึงเพดาน: ไม่สนเงินเดือนที่ค้างในช่อง');
  assert.ok(ssoAmount(plan('own')) < atCap, 'เลือกกรอกเอง: ใช้เงินเดือนที่กรอก');
  assert.equal(C.ssoWageMode({ sso: { wage: '' } }), 'cap', 'แผนเก่าไม่ได้กรอกเงินเดือน = ถึงเพดาน');
  assert.equal(C.ssoWageMode({ sso: { wage: 15000 } }), 'own', 'แผนเก่ากรอกเงินเดือนไว้ = กรอกเอง');
  const blankOwn = { cur: 30, ret: 60, end: 85, career: { path: 'private', sso: { years: 38, wage: '', wageMode: 'own' } } };
  assert.ok(C.careerErrors(blankOwn)['career.sso.wage'], 'เลือกกรอกเองแต่ไม่กรอก ต้องเตือน');
  assert.ok(!C.careerErrors(plan('cap'))['career.sso.wage'], 'เลือกถึงเพดาน ไม่ต้องกรอก');
}

// บำเหน็จดำรงชีพ: 15 เท่าของบำนาญ ไม่เกิน 500,000 แบ่งรับตามอายุ 60/65/70
{
  assert.deepEqual(C.livingLump(19600, 60), [{ age: 60, amount: 200000 }, { age: 65, amount: 94000 }]);
  assert.deepEqual(C.livingLump(10000, 60), [{ age: 60, amount: 150000 }]);
  assert.deepEqual(C.livingLump(40000, 60), [{ age: 60, amount: 200000 }, { age: 65, amount: 200000 }, { age: 70, amount: 100000 }]);
  assert.deepEqual(C.livingLump(40000, 66), [{ age: 66, amount: 400000 }, { age: 70, amount: 100000 }]);
  const gov = { cur: 30, ret: 60, end: 85, inf: 0, career: { path: 'gov_gpf', gov: { salary: 28000, years: 38 } } };
  const living = C.careerRows(gov, 2026).lumps.filter(x => x.career === 'gov_living');
  assert.equal(living.reduce((s, x) => s + x.amount, 0), 15 * 19600, 'รวมเท่ากับ 15 เท่าของบำนาญ');
  const short = { ...gov, career: { path: 'gov_gpf', gov: { salary: 28000, years: 8 } } };
  assert.equal(C.careerRows(short, 2026).lumps.filter(x => x.career === 'gov_living').length, 0, 'ไม่ถึง 10 ปีได้บำเหน็จ ไม่มีบำเหน็จดำรงชีพ');
}

// ===== ขอบเขตการกรอก: ค่าเกินจริงต้องถูกปฏิเสธ และต้องไม่สร้างแถวรายรับ =====
// cur 40 / ret 60 → ส่งสมทบได้สูงสุด 45 ปี (ret − 15) ไม่ใช่ 50
{
  const mk = career => ({ ...base(), career: { elderly: false, pvd: false, ...career } });
  const rowsOf = p => {
    const r = C.careerRows(p, 2026);
    return r.incomes.length + r.lumps.filter(x => x.career !== 'elderly').length;
  };
  const sso = (years, extra = {}) => mk({ path: 'private', sso: { years, wage: '', wageMode: 'cap', ...extra } });
  const gov = (salary, years, extra = {}) => mk({ path: 'gov_gpf', gov: { salary, years, initial: '', ...extra } });
  // [ชื่อช่อง, แผนที่กรอกค่าผิด, คีย์ที่ต้องมี error]
  const bad = [
    ['ม.33 ปีส่ง 288888', sso(288888), 'career.sso.years'],
    ['ม.33 ปีส่งเกินช่วงทำงาน (46 ปี)', sso(46), 'career.sso.years'],
    ['ม.33 ปีส่งติดลบ', sso(-5), 'career.sso.years'],
    ['ม.33 ปีส่งเป็นตัวอักษร', sso('abc'), 'career.sso.years'],
    ['ม.33 เงินเดือนเกินช่วง', sso(25, { wageMode: 'own', wage: 99999999 }), 'career.sso.wage'],
    ['ม.39 ปี 288888', mk({ path: 'self39', m39: { years: 288888 } }), 'career.m39.years'],
    ['ม.39 ปีเกินช่วงทำงาน', mk({ path: 'self39', m39: { years: 46 } }), 'career.m39.years'],
    ['ม.39 ปีติดลบ', mk({ path: 'self39', m39: { years: -1 } }), 'career.m39.years'],
    ['ข้าราชการ เงินเดือนเกินช่วง', gov(99999999, 25), 'career.gov.salary'],
    ['ข้าราชการ เงินเดือน 0', gov(0, 25), 'career.gov.salary'],
    ['ข้าราชการ อายุราชการ 288888', gov(30000, 288888), 'career.gov.years'],
    ['ข้าราชการ อายุราชการเกินช่วง', gov(30000, 46), 'career.gov.years'],
    ['ข้าราชการ เงินประเดิมเกินช่วง', gov(30000, 25, { initial: 99999999999 }), 'career.gov.initial'],
    ['ข้าราชการ เงินเดือนก่อนเกษียณเกินช่วง', gov(30000, 25, { finalSalary: 99999999 }), 'career.gov.finalSalary'],
    ['ชดเชย อายุงาน 288888', mk({ path: 'private', sso: { years: 25, wage: '', wageMode: 'cap' }, sev: { salary: 30000, years: 288888 } }), 'career.sev.years'],
    ['ชดเชย เงินเดือนเกินช่วง', mk({ path: 'private', sso: { years: 25, wage: '', wageMode: 'cap' }, sev: { salary: 99999999, years: 10 } }), 'career.sev.salary'],
    ['ม.40 ปี 288888', mk({ path: 'freelance', m40: { option: '3', years: 288888 } }), 'career.m40.years'],
    ['ม.40 ยอดจากแอปเกินช่วง', mk({ path: 'freelance', m40: { option: '3', years: 10 }, m40Lump: 99999999 }), 'career.m40Lump'],
    ['กอช. ออมต่อปีเกิน 30,000', mk({ path: 'freelance', m40: { option: '1', years: '' }, nsfYearly: 300000 }), 'career.nsfYearly'],
    ['กอช. บำนาญเกินช่วง', mk({ path: 'freelance', m40: { option: '1', years: '' }, nsfPension: 99999999 }), 'career.nsfPension']
  ];
  for (const [name, plan, key] of bad) {
    assert.ok(C.careerErrors(plan)[key], `${name}: ต้องมี error ที่ ${key}`);
    // ค่าเกินจริงต้องไม่เข้าไปคำนวณ ไม่งั้นสรุปจะโชว์บำนาญเป็นล้านบาท
    const r = C.careerRows(plan, 2026);
    const total = [...r.incomes, ...r.lumps].filter(x => x.career !== 'elderly').reduce((s, x) => s + x.amount, 0);
    assert.ok(total < 5e6, `${name}: ยอดที่สร้างต้องไม่เกินจริง (ได้ ${total})`);
  }
  // ค่าที่ผิดต้องไม่สร้างแถวของรายการนั้นเลย
  assert.equal(rowsOf(sso(288888)), 0, 'ม.33 ปีผิด ไม่สร้างแถว');
  assert.equal(rowsOf(mk({ path: 'self39', m39: { years: 288888 } })), 0, 'ม.39 ปีผิด ไม่สร้างแถว');
  assert.equal(rowsOf(gov(30000, 288888)), 0, 'ข้าราชการปีผิด ไม่สร้างแถว');

  // ค่าสูงสุดที่ยังเป็นไปได้ต้องผ่าน
  const ok = [
    ['ม.33 ส่ง 45 ปี (เต็มช่วงทำงาน)', sso(45), 'career.sso.years'],
    ['ม.33 ส่ง 0 ปี', sso(0), 'career.sso.years'],
    ['ม.39 ส่ง 45 ปี', mk({ path: 'self39', m39: { years: 45 } }), 'career.m39.years'],
    ['ข้าราชการ 45 ปี เงินเดือน 1,000,000', gov(1000000, 45), 'career.gov.salary'],
    ['ข้าราชการ 45 ปี', gov(30000, 45), 'career.gov.years'],
    ['กอช. 30,000 บาท/ปี', mk({ path: 'freelance', m40: { option: '1', years: '' }, nsfYearly: 30000 }), 'career.nsfYearly']
  ];
  for (const [name, plan, key] of ok) assert.equal(C.careerErrors(plan)[key], undefined, `${name}: ต้องผ่าน`);
  // ส่งเต็ม 45 ปี → อัตรา 20% + 1.5% × 30 = 65% ของเพดาน ไม่เกิน 70%
  assert.ok(C.ssoRate(45) <= 0.7 + 1e-9, 'อัตราบำนาญ ม.33 ต้องไม่เกิน 70%');
  assert.ok(rowsOf(sso(45)) > 0, 'ค่าสูงสุดที่ถูกต้องยังต้องคำนวณได้');

  // อายุเกษียณน้อย จำนวนปีต้องเล็กลงตาม (ret 40 → สูงสุด 25 ปี)
  const young = { ...sso(26), cur: 30, ret: 40 };
  assert.ok(C.careerErrors(young)['career.sso.years'], 'ret 40 ส่งได้ไม่เกิน 25 ปี');
  assert.equal(C.careerErrors({ ...sso(25), cur: 30, ret: 40 })['career.sso.years'], undefined);
}
console.log('ผ่าน career (ขอบเขตการกรอก)');
// ข้อความเตือนของช่อง "ปี" ต้องบอกเพดานจริง (อายุเกษียณ − 15) ไม่ใช่ช่วงกว้างๆ
{
  const p = { ...base(), career: { path: 'self39', m39: { years: 288888 }, elderly: false, pvd: false } };
  assert.match(C.careerErrors(p)['career.m39.years'], /ไม่เกิน 45 ปี/);
  p.career.m39.years = -3;
  assert.match(C.careerErrors(p)['career.m39.years'], /0 ขึ้นไป/);
}
