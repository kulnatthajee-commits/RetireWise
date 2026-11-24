// ทดสอบติ๊ก "กรอกค่าใช้จ่ายแยกตามหมวด สสช."
const F = require('../js/core/finance.js');
const P = require('../js/core/planning.js');
let n = 0;
const ok = (c, m) => {
  if (!c) throw Error(m);
  n++;
};

function plan(items) {
  const p = F.migrate({
    schemaVersion: 2, name: 't', scope: 'household', cur: 35, ret: 60, end: 85,
    sav: 0, mon: 0, exp: 15000
  });
  p.monthlyMode = 'items';
  p.monthlyItems = items;
  return p;
}
const cats = p => p.monthlyItems.map(x => x.category);

// 1) แผนที่มีแค่ออมเกษียณ: เปิดแล้วได้ 6 หมวด สสช. + แถวค่าใช้จ่ายอื่น อยู่ด้านบน
let p = plan([{ label: 'ออมเพื่อเกษียณ', kind: 'retirement', category: 'retirement', amount: 5000 }]);
let r = P.applySesCategories(p, true);
ok(r.added === 7, 'เพิ่ม 7 แถว');
ok(p.sesCategories === true, 'ตั้งค่า sesCategories');
ok(
  ['food', 'home', 'travel', 'internet', 'health', 'family', 'general'].every((c, i) => cats(p)[i] === c),
  'ลำดับหมวดตามตาราง สสช.'
);
ok(p.monthlyItems.at(-1).amount === 5000, 'แถวเดิมยังอยู่ครบ');
ok(p.monthlyItems.find(x => x.category === 'family').kind === 'family', 'ส่งให้ครอบครัวเป็น kind family');
// แถวใหม่ยังว่าง ต้องกรอก (ใส่ 0 ได้) ก่อนผ่าน
ok(P.monthlyErrors(p)['monthlyItems.0.amount'], 'แถวว่างต้องแจ้งให้กรอก');
p.monthlyItems.forEach(x => {
  if (x.amount === '') x.amount = 1000;
});
ok(Object.keys(P.monthlyErrors(p)).length === 0, 'กรอกครบแล้วผ่าน');
const m = P.summarizeMonthly(p);
ok(m.expense === 6000 && m.family === 1000 && m.retirement === 5000, 'รวมยอดตามประเภทถูกต้อง');

// 2) ไม่เพิ่มหมวดที่ผู้ใช้มีอยู่แล้ว และไม่เพิ่มแถวอื่นถ้ามีค่าใช้จ่ายทั่วไปแล้ว
p = plan([
  { label: 'ข้าว', kind: 'expense', category: 'food', amount: 8000 },
  { label: 'ค่าใช้จ่ายทั่วไป', kind: 'expense', category: 'general', amount: 3000 }
]);
r = P.applySesCategories(p, true);
ok(r.added === 5, 'เพิ่มเฉพาะ 5 หมวดที่ขาด');
ok(cats(p).filter(c => c === 'food').length === 1, 'ไม่ซ้ำหมวดอาหาร');
ok(cats(p).filter(c => c === 'general').length === 1, 'ไม่เพิ่มแถวอื่นซ้ำ');

// 3) ปิด: ลบเฉพาะแถวหมวดที่เพิ่มให้และยังว่าง แถวที่กรอกแล้วอยู่ต่อ
p.monthlyItems.find(x => x.category === 'travel').amount = 2500;
P.applySesCategories(p, false);
ok(p.sesCategories === false, 'ปิด sesCategories');
ok(cats(p).includes('travel'), 'แถวเดินทางที่กรอกแล้วยังอยู่');
ok(!cats(p).includes('home') && !cats(p).includes('health'), 'แถวว่างถูกลบ');
ok(cats(p).includes('food') && cats(p).includes('general'), 'แถวของผู้ใช้เดิมยังอยู่');

// 4) แผนเก่าที่ยังไม่แจกแจงรายเดือน เปิดได้โดยแปลงเป็นรายการก่อน
const old = F.migrate({ schemaVersion: 2, name: 'o', scope: 'personal', cur: 35, ret: 60, end: 85, sav: 0, mon: 3000, exp: 10000 });
old.finance.cashExpense = 12000;
r = P.applySesCategories(old, true);
ok(old.monthlyMode === 'items' && r.added === 6, 'แผนเก่า: เพิ่ม 6 หมวด (มีค่าใช้จ่ายเดิมเป็นแถวทั่วไปแล้ว)');
ok(old.monthlyItems.some(x => x.label === 'ค่าใช้จ่ายเดิม' && x.amount === 12000), 'คงยอดค่าใช้จ่ายเดิม');

// 5) เกิน 50 รายการ: ไม่เปลี่ยนอะไร
p = plan(Array.from({ length: 48 }, (_, i) => ({ label: 'x' + i, kind: 'expense', category: 'general', amount: 1 })));
r = P.applySesCategories(p, true);
ok(r.error && p.monthlyItems.length === 48 && p.sesCategories !== true, 'เกินขอบเขตไม่เพิ่ม');

// 6) ค่า sesCategories ผิดชนิดต้องแจ้ง error
p = plan([{ label: 'a', kind: 'expense', category: 'general', amount: 1 }]);
p.sesCategories = 'yes';
ok(P.monthlyErrors(p).sesCategories, 'validate sesCategories');

console.log('ses-categories ok', n);
