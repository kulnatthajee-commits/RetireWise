// หน้า 1 — แผนของฉัน (#plans)
// รายการแผนที่บันทึกไว้ สร้างแผนใหม่ และเปิดแผนเดิมมาแก้
'use strict';

function plansPage() {
  if (!state.plans.length) return startScreen();
  return plansHeader() + state.plans.map(safePlanCard).join('');
}

// การ์ดที่วาดไม่ได้ (ข้อมูลเสีย) แสดงแบบย่อพร้อมปุ่มลบ ไม่ให้ทั้งหน้าพัง
function safePlanCard(pl) {
  try {
    return savedPlanCard(pl);
  } catch (_) {
    return (
      `<section class="card"><div class="row"><div><h2>${esc(pl.name)}</h2><p class="hint">ข้อมูลแผนนี้เสีย เปิดไม่ได้ กรุณาลบแผนนี้</p></div>` +
      `<button class="button small danger" data-delete="${esc(pl.id)}">ลบแผน</button></div></section>`
    );
  }
}

// สองวิธีสร้างแผน: แบบเบื้องต้น (ตอบ 6 ข้อ) และแบบละเอียด (กรอก 4 ขั้น)
function createChoices() {
  return (
    `<div class="create-choices">` +
    `<button class="create-choice" data-action="new-quick"><b>สร้างแผนเกษียณแบบเบื้องต้น</b><small>ตอบ 6 ข้อ ใช้เวลาประมาณ 2 นาที</small></button>` +
    `<button class="create-choice primary" data-action="new"><b>สร้างแผนเกษียณแบบละเอียด</b><small>กรอก 4 ขั้น รวมสวัสดิการตามสายงาน</small></button>` +
    `</div>`
  );
}

// หน้าแรกเมื่อยังไม่มีแผน: หัวข้อและปุ่มสร้างแผน 2 แบบ
function startScreen() {
  return (
    `<section class="start-screen">${fileActions()}` +
    `<h1>เริ่มวางแผนการเกษียณ</h1>` +
    `<p>คุณยังไม่มีแผนการเกษียณ ถ้ายังไม่เคยวางแผนมาก่อน เริ่มจากแบบเบื้องต้นได้</p>` +
    createChoices() +
    `</section>`
  );
}

// ปุ่มไฟล์แผน (แสดงเฉพาะหน้าแผนของฉัน): นำเข้าไฟล์แผน และดาวน์โหลดไฟล์สำรองแผน (เมื่อมีแผนแล้ว)
function fileActions() {
  return (
    `<div class="plans-file-actions">` +
    `<button class="button small" data-action="import">นำเข้าไฟล์แผน</button>` +
    (state.plans.length ? `<button class="button small primary" data-action="export">ดาวน์โหลดไฟล์สำรองแผน</button>` : '') +
    `</div>`
  );
}

// หัวหน้าเมื่อมีแผนแล้ว: ปุ่มไฟล์อยู่ขวาบน ปุ่มสร้างแผนอยู่ใต้ปุ่มไฟล์
function plansHeader() {
  return (
    `<div class="row plans-header"><div><h1>แผนของฉัน</h1>` +
    `<p class="sub">บันทึก เปรียบเทียบ และปรับแผนเมื่อชีวิตเปลี่ยน · มี ${state.plans.length}/${MAX_PLANS} แผน</p></div>` +
    `<div class="plans-header-side">${fileActions()}<div class="plans-actions">${
      canAddPlans()
        ? `<button class="button" data-action="new-quick">+ สร้างแผนเกษียณแบบเบื้องต้น</button><button class="button primary" data-action="new">+ สร้างแผนเกษียณแบบละเอียด</button>`
        : `<p class="hint">${esc(planLimitText())}</p>`
    }</div></div></div>`
  );
}

// การ์ดของแผนที่บันทึกไว้ 1 แผน
function savedPlanCard(pl) {
  const v = last(pl),
    p = v.inp,
    id = esc(pl.id);

  const c = Finance.calculate(p),
    [label] = stateLabel(c),
    level = RWPlanning.sufficiency(c).level,
    percent = c.required > 0 ? Math.min(100, Math.max(0, (c.projected / c.required) * 100)) : null,
    barWidth = percent ?? 100,
    scope = p.scope === 'household' ? 'แผนครัวเรือน' : 'แผนส่วนบุคคล';

  const title =
    `<div class="row"><div><h2 style="margin-bottom:5px">${esc(pl.name)}${p.quick ? ' <span class="tag neutral quick-tag">เบื้องต้น</span>' : ''}</h2>` +
    `<p class="hint">เวอร์ชัน ${v.v} · ${scope} · หยุดงาน ${p.ret} ปี · รองรับถึง ${p.end} ปี</p></div>` +
    `<span class="tag lv${level}">${label}</span></div>`;

  const numbers =
    `<div class="grid three" style="margin:20px 0">` +
    `<div><small class="muted">คาดว่าจะมีวันหยุดงาน</small><h3>${money(c.projected)} บาท</h3></div>` +
    `<div><small class="muted">${c.gap < 0 ? 'เงินที่ยังขาด ณ วันเกษียณ' : 'มีเกินเงินที่ต้องมี'}</small><h3>${money(Math.abs(c.gap))} บาท</h3></div>` +
    `<div><small class="muted">เงินออมตามแผน</small><h3>${money(p.mon)} บาท/เดือน</h3></div></div>`;

  const progress =
    `<div class="plan-progress"><div class="row"><span>เงินทุนเกษียณเทียบเป้าหมาย</span>` +
    `<strong>${percent === null ? 'ไม่มีทุนเป้าหมายที่ต้องสะสม' : fmt(percent, 1) + '%'}</strong></div>` +
    `<div class="progress" role="meter" aria-label="สัดส่วนเงินทุนเกษียณเทียบเป้าหมาย" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${barWidth}">` +
    `<span style="width:${barWidth}%"></span></div>` +
    `<p class="hint">สัดส่วนเงินที่คาดว่าจะสะสมได้ต่อเงินที่ต้องมีตามสูตร ไม่ใช่โอกาสสำเร็จของแผน</p></div>`;

  const buttons =
    `<div class="row"><div>` +
    `<button class="button primary small" data-open="${id}">ดูผลและทางเลือก</button> ` +
    `<button class="button small" data-edit="${id}">แก้ไข</button> ` +
    `<button class="button small" data-copy="${id}" ${canAddPlans() ? '' : 'disabled title="ครบจำนวนแผนสูงสุดแล้ว"'}>ทำสำเนา</button></div>` +
    `<button class="button small danger" data-delete="${id}">ลบแผน</button></div>`;

  return `<section class="card saved-plan">${title}${numbers}${progress}${buttons}</section>`;
}

function newPlan() {
  if (!canAddPlans()) return notice(planLimitText(), 'error');
  state.draft = blankPlan();
  state.quick = false;
  state.sampleBackup = null;
  state.edit = null;
  state.step = 0;
  state.errors = {};
  state.debtOpen = false;
  go('form');
}

// แผนแบบเบื้องต้นเปิดในฟอร์ม 6 ข้อ · detailed = เปิดในฟอร์ม 4 ขั้น (สร้างแผนแบบละเอียดจากข้อมูลนี้)
function editPlan(id, step = 0, detailed = false) {
  const pl = state.plans.find(x => x.id === id);
  if (!pl) return;
  state.draft = clone((state.active === id ? selectedVersion(pl) : last(pl)).inp);
  state.quick = !!state.draft.quick && !detailed;
  if (state.draft.quick && detailed) {
    delete state.draft.quick;
    if (state.draft.name === QUICK_NAME) state.draft.name = DEFAULT_PLAN_NAME;
  }
  reconcileRetirementExpense(state.draft);
  // แผนเบื้องต้นรุ่นก่อนไม่มีช่องค่าใช้จ่ายหลังเกษียณ: ใช้ค่าที่เคยคำนวณไว้
  if (state.quick && state.draft.quickRetireExpense === undefined) state.draft.quickRetireExpense = state.draft.exp;
  state.edit = id;
  state.step = step;
  state.errors = {};
  state.debtOpen = false;
  go('form');
}
