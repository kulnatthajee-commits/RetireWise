// หน้า 2 — สร้าง / แก้ไขแผน (#form)
// ฟอร์มกรอกข้อมูล 4 ขั้น ตรวจค่าที่กรอก และบันทึกแผน
'use strict';

const FIELD_LABELS = {
  healthPremiums: 'ค่าเบี้ยประกันสุขภาพ',
  monthlyItems: 'รายการรายเดือน',
  assetEntries: 'รายการเงินออมและทรัพย์สิน',
  assetInventoryComplete: 'ความครบถ้วนของรายการ'
};

// * สีแดง = ช่องที่สูตรต้องใช้ ไม่กรอกจะคำนวณไม่ได้ ช่องอื่นเว้นว่างได้
const REQUIRED_MARK = '<span class="req" aria-hidden="true">*</span>';
const REQ = { required: true };
const PLAN = RWPlanning.PLAN; // ช่วงที่สมเหตุสมผลของแผนเกษียณ

function field(path, label, unit = '', hint = '', help = '', options = {}) {
  // ชื่อช่องในสรุปข้อผิดพลาดเป็นข้อความล้วน (ตัดป้าย HTML เช่น "ไม่บังคับ" ออก)
  const plain = label.replace(/<[^>]*>[^<]*<\/span>|<[^>]*>/g, '').trim();
  FIELD_LABELS[path] = plain;
  if (options.errorKey) FIELD_LABELS[options.errorKey] = plain;
  const id = 'f_' + path.replaceAll('.', '_'),
    v = Object.prototype.hasOwnProperty.call(options, 'value')
      ? options.value
      : get(state.draft, path),
    error = state.errors[options.errorKey || path],
    type = options.type || 'number',
    required = options.required && !options.readonly,
    // ช่องจำนวนเงิน (หน่วยบาท) แสดงจุลภาคระหว่างพิมพ์ เช่น 1,500
    isMoney = type === 'number' && unit.startsWith('บาท');
  const input = options.select
    ? `<select id="${id}" data-field="${path}" aria-describedby="${id}_hint${error ? ' ' + id + '_err' : ''}" ${error ? 'aria-invalid="true"' : ''}>${options.select.map(([value, text]) => `<option value="${esc(value)}" ${String(v) === String(value) ? 'selected' : ''}>${esc(text)}</option>`).join('')}</select>`
    : `<div class="input" ${error ? 'aria-invalid="true"' : ''}><input id="${id}" data-field="${path}" ${isMoney ? 'type="text" class="money-input" inputmode="decimal" autocomplete="off" maxlength="20"' : `type="${type}"`} ${type === 'number' && !isMoney ? `inputmode="decimal" min="${options.min ?? 0}"${options.max !== undefined ? ` max="${options.max}"` : ''} step="${options.step ?? 'any'}"` : ''} ${type === 'text' ? 'maxlength="100"' : ''} ${options.readonly ? 'readonly aria-readonly="true"' : ''}${options.placeholder ? ` placeholder="${esc(options.placeholder)}"` : ''}${required ? ' aria-required="true"' : ''} value="${esc(isMoney ? moneyText(v) : v)}" aria-describedby="${id}_hint${error ? ' ' + id + '_err' : ''}" ${error ? 'aria-invalid="true"' : ''}>${unit ? `<span>${esc(unit)}</span>` : ''}</div>`;
  return (
    `<div class="field ${error ? 'has-error' : ''} ${options.full ? 'full' : ''}" data-error-for="${esc(options.errorKey || path)}">` +
    `<label for="${id}">${label}${required ? REQUIRED_MARK : ''}</label>${input}<p class="hint" id="${id}_hint">${hint || ''}</p>${help ? `<details class="field-help"><summary>อธิบายเพิ่มเติม</summary><p>${help}</p></details>` : ''}${error ? `<div class="error" id="${id}_err">${esc(error)}</div>` : ''}</div>`
  );
}

const select = (path, label, choices, hint = '', help = '', full = false) =>
  field(path, label, '', hint, help, { select: choices, full });

const bool = (path, label) => {
  FIELD_LABELS[path] = label;
  const id = 'f_' + path.replaceAll('.', '_'),
    err = state.errors[path];
  return (
    `<div class="${err ? 'has-error' : ''}"><label class="check" for="${id}">` +
    `<input id="${id}" type="checkbox" data-field="${path}" ${get(state.draft, path) ? 'checked' : ''} ${err ? 'aria-invalid="true" aria-describedby="' + id + '_err"' : ''}>${label}</label>${err ? `<p class="error" id="${id}_err">${esc(err)}</p>` : ''}</div>`
  );
};

function errorLabel(key) {
  const m = key.match(
    /^(assetEntries|monthlyItems|incomes|expenses|lumps|healthPremiums)\.(\d+)\./
  );
  return (
    (m ? 'รายการที่ ' + (Number(m[2]) + 1) + ' · ' : '') +
    (FIELD_LABELS[key] || { sav: 'ยอดเงินตั้งต้นเกษียณ', mon: 'เงินออมต่อเดือน' }[key] || key)
  );
}

// ช่องที่ผิดแสดงกรอบแดงที่ช่องเองแล้ว ไม่ต้องสรุปซ้ำ
// แสดงข้อความเฉพาะข้อผิดพลาดที่ไม่มีช่องให้เห็นในหน้านี้ (เช่น ข้อมูลของขั้นอื่น)
const ERROR_SLOT = '<!--rw-errors-->';
function errorSummary(html) {
  const orphan = Object.entries(state.errors).filter(
    ([key]) =>
      !html.includes(`id="f_${key.replaceAll('.', '_')}"`) &&
      !html.includes(`data-error-for="${esc(key)}"`)
  );
  return orphan.length
    ? `<div class="notice error error-summary" role="alert" tabindex="-1" id="error-summary"><ul>${orphan
        .map(([key, message]) => `<li>${esc(errorLabel(key))}: ${esc(message)}</li>`)
        .join('')}</ul></div>`
    : '';
}

function physicalAssetErrors(p) {
  const errors = {};
  if (p.assetEntryMode === 'items' || !Array.isArray(p.physicalAssetEntries)) return errors;
  const names = new Set();
  p.physicalAssetEntries.forEach((x, i) => {
    const k = 'physicalAssetEntries.' + i + '.';
    if (!String(x.label || '').trim() || String(x.label).length > 100)
      errors[k + 'label'] = 'ระบุชื่อทรัพย์สินไม่เกิน 100 ตัวอักษร';
    else if (names.has(x.label.trim()))
      errors[k + 'label'] = 'ชื่อซ้ำ โปรดตรวจว่าไม่ได้กรอกทรัพย์สินเดียวกันซ้ำ';
    else names.add(x.label.trim());
    if (empty(x.balance)) errors[k + 'balance'] = RWPlanning.MISSING_AMOUNT;
    else if (!Number.isFinite(Number(x.balance)) || Number(x.balance) < 0 || Number(x.balance) > 1e12)
      errors[k + 'balance'] = 'ระบุมูลค่าตั้งแต่ 0 ถึง 1 ล้านล้านบาท';
  });
  return errors;
}

function syncPhysicalRows(p) {
  if (p.assetEntryMode === 'items' || !Array.isArray(p.physicalAssetEntries)) return;
  // ถ้าไม่รู้ยอดสินทรัพย์อื่น ให้คงว่างไว้ ไม่เดาจากรายการบ้าน/ที่ดิน
  if (p.physicalAssetBase === null || Object.keys(physicalAssetErrors(p)).length) {
    p.finance.assets = null;
    return;
  }
  p.finance.assets =
    p.physicalAssetBase + p.physicalAssetEntries.reduce((sum, x) => sum + Number(x.balance), 0);
}

const RW_PROPERTY_TYPES = {
  house: { label: 'บ้าน / คอนโด', path: '<path d="m3 10 9-7 9 7v11H3z"/><path d="M9 21v-8h6v8"/>' },
  car: {
    label: 'รถยนต์',
    path: '<path d="m5 8 2-5h10l2 5M3 8h18v9H3zM5 17v4m14-4v4M6 12h2m8 0h2"/>'
  },
  land: { label: 'ที่ดิน', path: '<path d="m3 18 6-10 4 6 3-4 5 8H3ZM13 14l-4 4M3 21h18"/>' },
  other: { label: 'อื่น ๆ', path: '<path d="m4 7 8-4 8 4v10l-8 4-8-4V7Zm0 0 8 4 8-4M12 11v10"/>' }
};

function propertyType(kind) {
  return Object.prototype.hasOwnProperty.call(RW_PROPERTY_TYPES, kind)
    ? RW_PROPERTY_TYPES[kind]
    : null;
}

// เมนูเลือกประเภท (แบบ <details>) ปิดเองเมื่อคลิกนอกเมนูหรือกด Esc
document.addEventListener('click', event => {
  document.querySelectorAll('.rw-property-menu[open]').forEach(menu => {
    if (!menu.contains(event.target)) menu.open = false;
  });
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape')
    document.querySelectorAll('.rw-property-menu[open]').forEach(menu => (menu.open = false));
});

// ปุ่มเพิ่มรายการแบบเส้นประ ใช้แบบเดียวกันทุกจุดในหน้ากรอกข้อมูล
function addButton(label, attrs) {
  return `<button type="button" class="add-dashed" ${attrs}><span aria-hidden="true">＋</span><span>${esc(label)}</span></button>`;
}

function assetInventoryForm() {
  const p = state.draft,
    items = p.assetEntryMode === 'items',
    savings = (p.assetEntries || []).filter(x => !['property', 'other'].includes(x.type)),
    amount = x => (empty(x.balance) || !Number.isFinite(Number(x.balance)) ? 0 : Number(x.balance)),
    total = savings.reduce((sum, x) => sum + amount(x), 0);
  const row = (
    x,
    i
  ) => `<div class="savings-entry ${!empty(state.errors['assetEntries.' + i + '.balance']) ? 'invalid-asset' : ''}">
   <div class="savings-entry-main">
     <div class="savings-name">${field('assetEntries.' + i + '.label', 'ชื่อเงินออม / บัญชี', '', '', '', { type: 'text' })}</div>
     <div class="savings-type">${select('assetEntries.' + i + '.type', 'รูปแบบเงินออม', [
       ['cash', 'เงินสด'],
       ['deposit', 'เงินฝากธนาคาร'],
       ['investment', 'เงินออมรูปแบบอื่น'],
       ['provident', 'กองทุนสำรองเลี้ยงชีพ']
     ])}</div>
     <div class="savings-amount">${field('assetEntries.' + i + '.balance', 'จำนวนเงินออม', 'บาท', '', '', REQ)}</div>
     <button type="button" class="row-remove" aria-label="ลบ ${esc(x.label || 'บัญชีนี้')}" data-action="remove-asset" data-index="${i}">×</button>
   </div>
 </div>`;
  return (
    `<section id="asset-ledger" tabindex="-1"><div class="money-section">${items ? (p.assetEntries || []).map((x, i) => (!['property', 'other'].includes(x.type) ? row(x, i) : '')).join('') : `<div class="grid">${field('finance.cashDeposits', 'เงินออม', 'บาท', 'ยอดจากแผนเดิม')}${field('sav', 'เงินออมปัจจุบัน', 'บาท', 'ยอดจากแผนเดิม', '', REQ)}</div><button type="button" class="button small" data-action="convert-assets">แยกเป็นรายการเงินออม</button>`}<div class="compact-section-foot">${items ? addButton('เพิ่มเงินออม', 'data-action="add-asset"') : ''}<span>รวม <b>${money(total)} บาท</b></span>` +
    `</div></div>` +
    `</section>`
  );
}

const MONTH_CATEGORIES = [
  ['general', 'ค่าใช้จ่ายทั่วไป'],
  ['food', 'อาหารและเครื่องดื่ม'],
  ['home', 'ที่อยู่อาศัย / น้ำ / ไฟ'],
  ['internet', 'ค่าเน็ต / โทรศัพท์'],
  ['travel', 'เดินทาง'],
  ['health', 'สุขภาพ / ประกัน'],
  ['family', 'ส่งให้ครอบครัว'],
  ['retirement', 'ออมเพื่อเกษียณ'],
  ['debt', 'ผ่อนหนี้ / ค่างวด'],
  ['custom', 'กำหนดประเภทเอง']
];

// ไอคอนของประเภทรายการรายเดือน ใช้ในปุ่มเพิ่มรายการแบบเดียวกับปุ่มเพิ่มทรัพย์สิน
const MONTH_ICONS = {
  general: '<path d="M4 6h16v12H4zM8 10h8M8 14h5"/>',
  food: '<path d="M6 3v8a2 2 0 0 0 4 0V3M8 11v10M16 3c-2 2-2 6 0 8v10"/>',
  home: '<path d="m3 10 9-7 9 7v11H3z"/><path d="M9 21v-8h6v8"/>',
  internet: '<path d="M8 2h8v20H8zM11 18h2"/>',
  travel: '<path d="m5 8 2-5h10l2 5M3 8h18v9H3zM5 17v4m14-4v4M6 12h2m8 0h2"/>',
  health: '<path d="M12 21s-8-5-8-11a4 4 0 0 1 8-2 4 4 0 0 1 8 2c0 6-8 11-8 11Z"/>',
  family: '<path d="M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM17 11a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5ZM2 20c0-4 3-6 6-6s6 2 6 6M14 15c3-1 7 0 8 4"/>',
  retirement: '<path d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM12 7v5l3 2"/>',
  saving: '<path d="M5 11c0-3 3-5 7-5s7 2 7 5-3 6-7 6-7-3-7-6ZM12 6V3M9 21h6M12 17v4"/>',
  debt: '<path d="M3 6h18v12H3zM3 10h18M7 15h4"/>',
  custom: '<path d="M12 5v14M5 12h14"/>'
};

function monthlyIcon(category) {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"
    stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${MONTH_ICONS[category] || MONTH_ICONS.general}</svg>`;
}

function monthlyAddPicker() {
  return (
    `<details class="rw-property-menu rw-property-add rw-monthly-add">` +
    `<summary aria-label="เพิ่มรายการค่าใช้จ่าย"><span aria-hidden="true">＋</span><span>เพิ่มรายการค่าใช้จ่าย</span>` +
    `<svg class="rw-property-chevron" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="m4 6 4 4 4-4"/></svg></summary>` +
    `<div class="rw-property-options rw-monthly-options" aria-label="ประเภทรายการ">${MONTH_CATEGORIES.map(
      ([key, label]) =>
        `<button type="button" data-monthly-category="${key}">${monthlyIcon(key)}<span>${esc(label)}</span></button>`
    ).join('')}</div></details>`
  );
}

// เลือกประเภทจากปุ่มเพิ่มรายการ แล้วเพิ่มแถวใหม่ตามประเภทนั้น
document.addEventListener('click', event => {
  const button = event.target.closest('button[data-monthly-category]');
  if (!button) return;
  const category = button.dataset.monthlyCategory;
  if (!MONTH_CATEGORIES.some(c => c[0] === category)) return;
  readInputs();
  const rows = state.draft.monthlyItems || (state.draft.monthlyItems = []);
  if (rows.length >= 50) return notice('เพิ่มได้ไม่เกิน 50 รายการ', 'error');
  const named = !['general', 'custom'].includes(category);
  rows.push({
    label: named ? MONTH_CATEGORIES.find(c => c[0] === category)[1] : '',
    kind: ['family', 'retirement', 'saving', 'debt'].includes(category) ? category : 'expense',
    category,
    amount: ''
  });
  RWPlanning.syncMonthly(state.draft);
  render();
  const i = rows.length - 1;
  document.getElementById(`f_monthlyItems_${i}_${named ? 'amount' : 'label'}`)?.focus();
});

// แผนเก่าที่เคยเลือก "ออมเป้าหมายอื่น" ยังแสดงตัวเลือกนี้ให้แถวนั้น เพื่อไม่ให้ข้อมูลเดิมหาย
const LEGACY_SAVING = ['saving', 'ออมเป้าหมายอื่น'];
function categoryOptions(x) {
  return x.category === 'saving' ? [...MONTH_CATEGORIES.slice(0, -1), LEGACY_SAVING, MONTH_CATEGORIES.at(-1)] : MONTH_CATEGORIES;
}

function categoryLabel(x) {
  return x.category === 'custom'
    ? x.customCategory || 'หมวดที่กำหนดเอง'
    : x.category === 'saving'
      ? LEGACY_SAVING[1]
      : MONTH_CATEGORIES.find(c => c[0] === x.category)?.[1] || 'ค่าใช้จ่ายทั่วไป';
}

function prepareCategories(p) {
  for (const x of p.monthlyItems || [])
    if (!x.category)
      x.category = ['family', 'retirement', 'saving', 'debt'].includes(x.kind) ? x.kind : 'general';
}

// ค่าเฉลี่ย สสช. ของแต่ละหมวด ตามพื้นที่ที่เลือก (ใช้แสดงเทียบ ไม่ใช้คำนวณแผน)
function sesReference(p) {
  try {
    const a = RWSES.analyze(p, RW_SES_DATA);
    if (!a.categories) return null;
    return { area: a.group.label_th, values: Object.fromEntries(a.categories.map(c => [c.key, c.reference])) };
  } catch (_) {
    return null;
  }
}

function sesValue(p, x, ref) {
  if (!p.sesCategories || !ref) return NaN;
  const n = ref.values[x.kind === 'family' ? 'family' : x.category];
  return Number.isFinite(n) ? n : NaN;
}

function sesHint(p, x, ref) {
  if (!p.sesCategories || !ref) return '';
  const n = sesValue(p, x, ref);
  if (!Number.isFinite(n)) return x.category === 'general' ? 'หมวดที่ไม่อยู่ในรายการด้านบน เช่น เสื้อผ้า การศึกษา ของใช้ส่วนตัว' : '';
  return `สสช. เฉลี่ย ${money(n)} บาท/เดือน ต่อครัวเรือน`;
}

// ตัวช่วยกรอกค่าใช้จ่าย: แยก 6 หมวดตามตารางของ สสช. และแสดงค่าเฉลี่ยครัวเรือนไทยให้เทียบ
// เดิมเป็นช่องติ๊กเล็ก ๆ ผู้ใช้มองไม่เห็น จึงทำเป็นกล่องที่มีปุ่มชัดเจน
function sesToggle(p, ref) {
  if (!p.sesCategories)
    return (
      `<div class="ses-helper">` +
      `<div><b>ไม่แน่ใจว่าแต่ละเดือนใช้จ่ายเท่าไร?</b>` +
      `<p class="hint">ให้ระบบแยกค่าใช้จ่ายเป็นหมวด และแสดงค่าเฉลี่ยครัวเรือนไทยจากสำนักงานสถิติแห่งชาติให้ดูเทียบ</p></div>` +
      `<button type="button" class="button primary small" data-action="ses-on">ใช้ค่าเฉลี่ยครัวเรือนไทยช่วยกรอก</button>` +
      `</div>`
    );
  const blanks = (p.monthlyItems || []).filter(x => Number.isFinite(sesValue(p, x, ref)) && String(x.amount ?? '').trim() === '').length;
  const general = (p.monthlyItems || []).filter(
    x => x.kind === 'expense' && (x.category ?? 'general') === 'general' && !x.sesRow && Number(x.amount) > 0
  );
  return (
    `<div class="ses-helper is-on">` +
    `<div class="ses-helper-head"><b>เทียบค่าเฉลี่ยครัวเรือนไทย</b>` +
    `<button type="button" class="link-button" data-action="ses-off">เลิกแยกหมวด</button></div>` +
    (ref
      ? `<div class="ses-region">${select('ses.region', 'พื้นที่ที่อาศัย', RWSES.regionOptions(RW_SES_DATA), 'ภาคตะวันออกและภาคตะวันตกรวมอยู่ใน "ภาคกลาง" ตามการแบ่งของ สสช.')}</div>` +
        `<div class="ses-fill">${
          blanks
            ? `<button type="button" class="button primary small" data-action="fill-ses">ใส่ค่าเฉลี่ยในช่องที่ยังว่าง (${blanks} หมวด)</button>`
            : '<span class="hint">ทุกหมวดมียอดแล้ว</span>'
        }</div>` +
        `<p class="hint">ค่าเฉลี่ยของ${esc(ref.area)} แสดงใต้แต่ละหมวด หมวดที่ไม่มีให้ใส่ 0${
          p.scope === 'personal' ? ' · ค่าเฉลี่ยเป็นของทั้งครัวเรือน ถ้าวางแผนคนเดียวอาจต้องลดลง' : ''
        }</p>`
      : '<p class="hint">ข้อมูลค่าเฉลี่ยยังไม่พร้อม</p>') +
    (general.length
      ? `<div class="notice info">มีรายการค่าใช้จ่ายทั่วไปที่กรอกยอดไว้แล้ว (${general.map(x => esc(x.label || 'ไม่มีชื่อ')).join(', ')}) ตรวจไม่ให้ซ้ำกับหมวดที่แยกใหม่</div>`
      : '') +
    `</div>`
  );
}

function monthlyForm() {
  const p = state.draft;
  prepareCategories(p);
  const ref = sesReference(p);
  return (
    `<section class="monthly-section" id="monthly-list" tabindex="-1"><div class="section-title">` +
    `<span class="section-icon">≋</span><div><h3>จัดสรรเงินรายเดือน</h3><p class="hint">เงินที่ใช้และเงินที่ออมต่อเดือน</p>` +
    `</div></div>${sesToggle(p, ref)}<div id="monthly-budget">${monthlyBudget(p)}</div><div id="monthly-totals">${monthlyTotals()}</div>${(
      p.monthlyItems || []
    )
      .map(
        (x, i) =>
          `<div class="monthly-row compact-monthly ${x.kind === 'retirement' ? 'retirement-saving-row' : ''}"><div class="compact-name">${field('monthlyItems.' + i + '.label', 'ชื่อรายการ', '', '', '', { type: 'text' })}</div><div class="compact-category">${select('monthlyItems.' + i + '.category', 'ประเภท', categoryOptions(x))}</div><div class="compact-amount">${field('monthlyItems.' + i + '.amount', 'จำนวนเงินต่อเดือน', 'บาท', '', '', { required: true, placeholder: Number.isFinite(sesValue(p, x, ref)) ? money(sesValue(p, x, ref)) : '' })}</div><button type="button" class="row-remove" aria-label="ลบ ${esc(x.label || 'รายการรายเดือน')}" data-action="remove-monthly" data-index="${i}">×</button>${sesHint(p, x, ref) ? `<p class="ses-row-hint">${esc(sesHint(p, x, ref))}</p>` : ''}${
            x.category === 'custom'
              ? `<div class="custom-category-fields">${field('monthlyItems.' + i + '.customCategory', 'ชื่อประเภทที่กำหนดเอง', '', 'เช่น สัตว์เลี้ยง', '', { type: 'text' })}${select(
                  'monthlyItems.' + i + '.kind',
                  'ยอดนี้ใช้ทำอะไร',
                  [
                    ['expense', 'ค่าใช้จ่าย'],
                    ['family', 'ส่งให้ครอบครัว'],
                    ['retirement', 'ออมเพื่อเกษียณ'],
                    ['debt', 'ผ่อนหนี้'],
                    ...(x.kind === 'saving' ? [LEGACY_SAVING] : [])
                  ]
                )}</div>`
              : ''
          }</div>`
      )
      .join(
        ''
      )}${monthlyAddPicker()}` +
    `</section>`
  );
}

function refreshMonthlyFilter() {
}

function allocationChart(p) {
  const a = RWPlanning.monthlyAllocation(p),
    colors = ['#385888', '#c6aa68', '#a27b5c', '#8c9baf', '#aa4037', '#686868'],
    map = new Map();
  for (const x of p.monthlyItems || []) {
    const value = Number(x.amount);
    if (!Number.isFinite(value) || value <= 0) continue;
    const k = categoryLabel(x);
    map.set(k, (map.get(k) || 0) + value);
  }
  const pieces = [...map].map(([label, value], i) => ({
    label,
    value,
    color: colors[i % colors.length]
  }));
  if (a.remaining > 0)
    pieces.push({ label: 'เงินคงเหลือ', value: a.remaining, color: '#e5e4da' });
  if (!a.denominator)
    return '<div class="allocation-chart compact-allocation"><p class="hint">เริ่มกรอกรายการเพื่อเห็นสัดส่วนเงินรายเดือน</p></div>';
  return (
    `<div class="allocation-chart compact-allocation"><div class="row"><b>สัดส่วนรายการรายเดือน</b>` +
    `<span class="${a.remaining < 0 ? 'bad' : ''}">${a.remaining < 0 ? 'เทียบยอดรายการ ' + money(a.total) + ' บาท' : a.income !== null ? 'เทียบรายรับ ' + money(a.income) + ' บาท' : 'เทียบยอดที่กรอก'}${a.remaining < 0 ? (a.income > 0 ? ' · รวม ' + fmt((a.total / a.income) * 100) + '% ของรายรับ' : ' · รายรับเป็น 0 บาท') : ''}</span>` +
    `</div><div class="slim-stacked" role="img" aria-label="สัดส่วนรายการรายเดือน${a.remaining < 0 ? 'เทียบยอดรายการทั้งหมด' : ''}">${pieces.map(y => `<span style="width:${(y.value / a.denominator) * 100}%;background:${y.color}" title="${esc(y.label)} ${money(y.value)} บาท (${fmt((y.value / a.denominator) * 100, 1)}%)"></span>`).join('')}</div>` +
    `<div class="allocation-legend">${pieces.map(y => `<div><i style="background:${y.color}"></i><span>${esc(y.label)} (${fmt((y.value / a.denominator) * 100)}%)</span><b>${money(y.value)} บาท</b></div>`).join('')}</div>${a.incomplete ? '<p class="hint">มีรายการยังไม่ครบ แสดงสัดส่วนจากยอดที่กรอกแล้ว</p>' : ''}</div>`
  );
}

function incomeForm() {
  return (
    `<section class="income-panel form-section"><div class="section-title"><span class="section-icon">฿</span>` +
    `<div><h3>รายรับต่อเดือน</h3>` +
    `</div></div>${field('finance.income', 'รายรับต่อเดือน', 'บาท/เดือน', 'ไม่มีรายรับใส่ 0', '', REQ)}` +
    `</section>`
  );
}

function healthForm() {
  const p = state.draft,
    bands = p.healthPremiums || [];
  return (
    `<section class="sub-block health-panel"><div class="sub-head"><h4>ประกันสุขภาพหลังเกษียณ</h4><p class="hint">ถ้ารวมในค่าใช้จ่ายประจำแล้ว ไม่ต้องใส่ซ้ำ</p></div>${bands
      .map(
        (x, i) =>
          `<div class="repeat-item"><div class="row"><b>เบี้ยรวมช่วงอายุที่ ${i + 1}</b><button type="button" class="button small danger" data-action="remove-health" data-index="${i}">ลบช่วงนี้</button></div><div class="grid">${field('healthPremiums.' + i + '.amount', 'เบี้ยต่องวดของช่วงอายุนี้', 'บาท', 'ใช้ยอดจากตารางเบี้ยของคุณ', '', REQ)}${select(
            'healthPremiums.' + i + '.everyMonths',
            'งวดชำระ',
            [
              [12, 'รายปี'],
              [6, 'ทุก 6 เดือน'],
              [3, 'ทุก 3 เดือน'],
              [1, 'รายเดือน']
            ]
          )}${field('healthPremiums.' + i + '.start', 'อายุเริ่มจ่ายเบี้ย', 'ปี', '', '', { step: 1, required: true })}${field('healthPremiums.' + i + '.endShow', 'จ่ายถึงอายุ', 'ปี', 'นับรวมปีนี้ด้วย', '', { step: 1, required: true, errorKey: 'healthPremiums.' + i + '.end', value: x.end !== '' && Number.isFinite(Number(x.end)) ? Number(x.end) - 1 : '' })}</div>${bool('healthPremiums.' + i + '.index', 'เผื่อเบี้ยเพิ่มตามเงินเฟ้อหลังเริ่ม')}<p class="hint">เทียบงบเฉลี่ย ${empty(x.amount) ? '—' : money(Number(x.amount) / Number(x.everyMonths))} บาท/เดือน แต่สูตรคิดจ่ายตามงวดจริง เริ่มงวดแรกในเดือนที่ถึงอายุเริ่ม สูตรรวมเฉพาะงวดที่เกิดตั้งแต่เกษียณ</p></div>`
      )
      .join(
        ''
      )}${addButton(bands.length ? 'เพิ่มช่วงอายุจากตารางเบี้ย' : 'เพิ่มค่าเบี้ยประกันสุขภาพ', 'data-action="add-health"')}` +
    `<details class="info-link"><summary>ประกันสุขภาพไทยจ่ายอย่างไร</summary>` +
    `<p class="hint">กรอกเบี้ยที่บริษัทเรียกเก็บจริงต่อเดือน ถ้าเบี้ยขึ้นตามอายุ ให้แยกเป็นช่วงที่ไม่ทับกัน เช่น 60–64 และ 65–89</p>` +
    `<p class="hint">ระบบนับเฉพาะเบี้ย ไม่รวมค่ารักษาส่วนที่ต้องจ่ายเอง ถ้าต้องการเผื่อ ให้ใส่ในค่าใช้จ่ายพิเศษเฉพาะช่วงอายุ</p>` +
    `<div class="inline-links"><a target="_blank" rel="noopener" href="https://www.oic.or.th/web-upload/1xff0d34e409a13ef56eea54c52a291126/202407/m_news/3035/68709/file_download/b9b6be9578fc458581873d2c1dfb425c.pdf">คปภ.: หลักประกันสุขภาพ</a>` +
    `<a target="_blank" rel="noopener" href="https://agency.allianz.co.th/Agency_CMS/UserFiles/TheBrain/HSMHPDC_Presentation_v.22Nov2023.pdf">ตัวอย่างงวดชำระจากบริษัทประกัน (เอกสารปี 2023)</a>` +
    `</div></details>${bands.length ? `<p class="hint">ช่วงที่ใส่เบี้ย: ${bands.map(x => esc(x.start) + '–' + esc(Number(x.end) - 1)).join(', ')} ปี นอกช่วงนี้ยังไม่ได้เผื่อเบี้ยในสูตร</p>` : ''}</section>`
  );
}

const RETIREMENT_SOURCES = [
  ['rmf', 'กองทุน RMF / SSF / Thai ESG', 'lumps'],
  ['endowment', 'ประกันชีวิตสะสมทรัพย์ / ครบสัญญา', 'lumps'],
  ['annuity', 'ประกันชีวิตแบบบำนาญ', 'incomes'],
  ['rent', 'ค่าเช่า / รายได้ประจำอื่น', 'incomes']
];

function retirementSourcesForm() {
  const p = state.draft;
  return (
    `<div class="retirement-sources rw-source-picker">` +
    `<div class="source-options">${RETIREMENT_SOURCES.map(([key, label, kind]) => {
      const selected = p[kind].some(x => x.sourceKey === key);
      return `<label class="source-option"><input type="checkbox" data-retirement-source="${key}" ${selected ? 'checked' : ''}><span>${label}<small>${kind === 'lumps' ? 'เงินก้อน' : 'รายเดือน'}</small></span></label>`;
    }).join('')}</div>` +
    `<details class="rw-support-details"><summary>ระวังการนับเงินซ้ำ</summary>` +
    `<p>เงินที่สะสมอยู่แล้ว เช่น ยอด PVD / กบข. / RMF ตอนนี้ ใส่ใน "สิ่งที่มีอยู่ตอนนี้" ขั้น 2 และเงินที่ออมเพิ่มทุกเดือนใส่เป็นรายการ "ออมเพื่อเกษียณ" ขั้น 2 ระบบคิดผลตอบแทนให้แล้ว ` +
    `จึงไม่ต้องใส่ยอดคาดการณ์ทั้งก้อนซ้ำที่นี่ ใส่เฉพาะเงินที่ยังไม่ได้นับ เช่น เงินครบสัญญาประกัน</p>` +
    `</details></div>`
  );
}

// ===== สายอาชีพ: เลือกสาย แล้วระบบประมาณสวัสดิการเกษียณของสายนั้น (RWCareer) =====
function sourceLinks(key, formula = '') {
  const list = key ? RWCareer.SOURCES[key] || [] : [];
  if (!formula && !list.length) return '';
  return `<details class="rw-support-details career-sources"><summary>วิธีคิดและที่มา</summary>${formula ? `<p class="hint">${formula}</p>` : ''}${
    list.length ? `<ul>${list.map(([t, u]) => `<li><a target="_blank" rel="noopener" href="${esc(u)}">${esc(t)}</a></li>`).join('')}</ul>` : ''
  }</details>`;
}

// สำหรับคนที่เพิ่งเริ่มวางแผน: เงินหลังเกษียณมาจาก 3 ทาง
function careerBasics() {
  return (
    `<details class="rw-support-details career-basics"><summary>เพิ่งเริ่มวางแผน? เงินหลังเกษียณมาจากไหน</summary>` +
    `<ol><li><b>สวัสดิการตามสายงาน</b> เช่น ประกันสังคมหรือบำนาญข้าราชการ ได้จากเงินที่ถูกหักทุกเดือนตอนทำงาน กรอกในส่วนนี้</li>` +
    `<li><b>เงินที่นายจ้างหรือรัฐช่วยออม</b> เช่น กองทุนสำรองเลี้ยงชีพ (PVD) หรือ กบข. กรอกในขั้นเงินออม</li>` +
    `<li><b>เงินที่คุณออมเอง</b> เช่น เงินฝาก กองทุน RMF ประกันบำนาญ</li></ol>` +
    `<p class="hint">ส่วนใหญ่ข้อ 1 และ 2 รวมกันยังไม่พอใช้ ระบบจะบอกว่าต้องออมเองเพิ่มเท่าไร ยิ่งเริ่มเร็ว ยอดที่ต้องออมต่อเดือนยิ่งน้อย</p></details>`
  );
}

// หมายเหตุกฎที่กำลังจะเปลี่ยน (ยังไม่มีผลบังคับใช้ ระบบจึงยังไม่นำมาคำนวณ)
const CARE_NOTE =
  `<p class="career-pending"><b>อาจมีการเปลี่ยนแปลง:</b> ครม. เห็นชอบสูตร CARE เมื่อ 14 ก.ค. 2569 ซึ่งจะคิดบำนาญจากค่าจ้างเฉลี่ยตลอดการทำงาน (ปรับเป็นค่าเงินปัจจุบัน) แทนเฉลี่ย 5 ปีสุดท้าย ` +
  `ขณะนี้ยังไม่ประกาศในราชกิจจานุเบกษา ระบบจึงคิดตามสูตรที่ใช้อยู่จริง</p>`;

// คำอธิบายภาษาง่ายว่าสวัสดิการนี้คืออะไร (สูตรย้ายไปไว้ใน "วิธีคิดและที่มา")
const what = text => `<p class="career-what">${text}</p>`;

const filled = v => v !== '' && v !== null && v !== undefined && Number.isFinite(Number(v));

// กล่องผลลัพธ์แบบแสดงทีละขั้น ให้เห็นว่าตัวเลขสุดท้ายคือ "ผล" ไม่ใช่ค่าที่ต้องกรอก
function calcBox(title, steps, total) {
  return (
    `<div class="calc-head">${title} <span>ระบบคำนวณให้ ไม่ต้องกรอก</span></div>` +
    `<ol class="calc-steps">${steps.filter(Boolean).map(x => `<li>${x}</li>`).join('')}</ol>` +
    `<div class="calc-total">${total}</div>`
  );
}

function careerResult(text) {
  return text ? `<div class="career-result">${text}</div>` : '';
}

// optional: พับการ์ดไว้ (เปิดเองเมื่อผู้ใช้กรอกแล้ว) สำหรับสวัสดิการที่ไม่ใช่ทุกคนจะได้
function careerCard(title, tag, body, result, sources, { formula = '', optional = false, open = false } = {}) {
  const inner = `${body}${careerResult(result)}${sourceLinks(sources, formula)}`;
  if (optional)
    return (
      `<details class="career-card career-optional" ${open ? 'open' : ''}><summary><h3>${title}</h3><span class="tag neutral">${tag}</span></summary>` +
      `${inner}</details>`
    );
  return `<article class="career-card"><header><h3>${title}</h3><span class="tag neutral">${tag}</span></header>${inner}</article>`;
}

function careerName(p) {
  const c = RWCareer.careerOf(p),
    x = RWCareer.PATHS.find(y => y.key === c.path);
  if (!x) return 'ยังไม่ได้เลือก';
  if (c.path !== 'student') return x.label;
  const expect = RWCareer.STUDENT_EXPECT.find(y => y[0] === c.student.expect)?.[1] || 'ยังไม่ทราบ';
  return `${x.label} · สายงานที่คาดว่าจะทำ: ${expect}`;
}

function careerPicker(p) {
  const c = RWCareer.careerOf(p),
    error = state.errors['career.path'];
  FIELD_LABELS['career.path'] = 'สายงาน';
  return (
    `<fieldset class="career-picker ${error ? 'has-error' : ''}" data-error-for="career.path"><legend>คุณทำงานสายไหน${REQUIRED_MARK}</legend><div class="career-options">${RWCareer.PATHS.map(
      x =>
        `<label class="career-option ${c.path === x.key ? 'is-selected' : ''}"><input type="radio" name="career-path" data-field="career.path" value="${x.key}" ${c.path === x.key ? 'checked' : ''} ${error ? 'aria-invalid="true"' : ''}>` +
        `<span><b>${x.label}</b><small>${x.sub}</small></span></label>`
    ).join('')}</div>${error ? `<div class="error">${esc(error)}</div>` : ''}</fieldset>` +
    (c.path === 'student' ? studentFields() : '') +
    ''
  );
}

// นักศึกษา: อายุที่คาดว่าจะเริ่มทำงาน (เริ่มนับเงินออมต่อเดือนตั้งแต่อายุนี้) และสายงานที่คาดว่าจะทำ
function studentFields() {
  return (
    `<div class="grid student-fields">` +
    field('career.student.startAge', 'อายุที่คาดว่าจะเริ่มทำงาน', 'ปี', 'ระบบเริ่มนับเงินออมต่อเดือนตั้งแต่อายุนี้', '', { step: 1, min: 15, max: 99, required: true }) +
    field('career.student.expect', 'สายงานที่คาดว่าจะทำ', '', 'เปลี่ยนได้ภายหลังเมื่อเริ่มทำงานจริง', '', { select: RWCareer.STUDENT_EXPECT }) +
    `</div>`
  );
}

// ช่องเงินเดือนก่อนเกษียณของ ม.33 แบบเลือก 2 ทาง แทนช่องว่างที่ชวนให้กรอกยอดบำนาญผิดช่อง
function ssoWageChoice(c, cap) {
  const mode = RWCareer.ssoWageMode(c),
    opt = (value, title, sub) =>
      `<label class="wage-choice ${mode === value ? 'is-selected' : ''}"><input type="radio" name="sso-wage-mode" data-field="career.sso.wageMode" value="${value}" ${mode === value ? 'checked' : ''}>` +
      `<span><b>${title}</b><small>${sub}</small></span></label>`;
  FIELD_LABELS['career.sso.wageMode'] = 'เงินเดือนช่วงก่อนเกษียณ';
  return (
    `<fieldset class="wage-choices"><legend>คิดว่าเงินเดือนช่วง 5 ปีก่อนเกษียณจะอยู่ประมาณไหน</legend>` +
    `<p class="hint">ประกันสังคมคิดบำนาญจากเงินเดือนเฉลี่ยช่วง 5 ปีสุดท้าย แต่นับให้ไม่เกิน ${money(cap)} บาท ต่อให้เงินเดือนจริงสูงกว่านั้นก็นับแค่นี้</p>` +
    opt('cap', `${money(cap)} บาทขึ้นไป`, `ไม่ต้องกรอกเพิ่ม ระบบใช้ ${money(cap)} บาทคิดให้`) +
    opt('own', `ต่ำกว่า ${money(cap)} บาท`, 'กรอกเงินเดือนเอง ถ้ายังไม่แน่ใจ ใส่เงินเดือนตอนนี้ไปก่อนได้') +
    `</fieldset>` +
    (mode === 'own'
      ? `<div class="grid">${field('career.sso.wage', 'เงินเดือนช่วงก่อนเกษียณ', 'บาท/เดือน', 'ใส่<b>เงินเดือน</b>ก่อนหักอะไร ไม่ใช่ยอดบำนาญ', '', { required: true, placeholder: 'เช่น 15,000' })}</div>`
      : '')
  );
}

function careerForm(p) {
  const c = RWCareer.careerOf(p),
    cur = Number(p.cur),
    ret = Number(p.ret),
    year = new Date().getFullYear(),
    retireYear = year + (ret - cur),
    YEARS = { step: 1, min: 0, max: 50, required: true },
    rows = RWCareer.careerRows(p),
    rowFor = key => [...rows.incomes, ...rows.lumps].find(x => x.career === key);
  const startText = r => (r ? `ตั้งแต่อายุ ${r.start ?? r.age} ปี` : '');

  const cards = [];
  if (c.path === 'private') {
    const r = rowFor('sso'),
      est = RWCareer.ssoPension(c.sso.years, RWCareer.ssoWage(c), retireYear),
      // ผู้ใช้เอายอดบำนาญ (คิดจากเพดาน) มากรอกเป็นเงินเดือน
      atCap = RWCareer.ssoPension(c.sso.years, '', retireYear).amount,
      looksLikePension = RWCareer.ssoWageMode(c) === 'own' && filled(c.sso.wage) && atCap > 0 && Math.abs(Number(c.sso.wage) - atCap) <= 2;
    cards.push(
      careerCard(
        'เงินบำนาญชราภาพ ประกันสังคม มาตรา 33',
        'รายเดือน ตลอดชีพ',
        what('ทุกเดือนที่สลิปเงินเดือนหัก "ประกันสังคม" ส่วนหนึ่งของเงินนั้นเก็บไว้เป็นเงินเกษียณของคุณ ถ้าส่งรวมครบ 15 ปี จะได้เงินรายเดือนไปตลอดชีวิตตั้งแต่อายุ 55 ปี (ถ้ายังทำงานอยู่ จะเริ่มได้หลังออกจากงาน) ถ้าส่งไม่ถึง 15 ปีจะได้คืนเป็นเงินก้อนครั้งเดียว') +
          `<div class="grid">${field(
            'career.sso.years',
            'จะส่งประกันสังคมรวมกี่ปี จนถึงวันเกษียณ',
            'ปี',
            `นับรวมทุกบริษัท ทั้งที่ส่งมาแล้วและที่จะส่งต่อ · ค่าเริ่มต้นคิดจากเริ่มทำงานตอนอายุ ${DEFAULT_WORK_START} ปี`,
            'ตัวอย่าง: อายุ 25 ทำงานมาแล้ว 3 ปี และตั้งใจทำงานประจำถึงอายุ 60 → 3 + 35 = 38 ปี · ดูจำนวนเดือนที่ส่งมาแล้วได้ในแอป SSO+ · ยิ่งส่งนาน บำนาญยิ่งสูง (ส่ง 15 ปีได้ 20% ของเงินเดือน และเพิ่มอีก 1.5% ทุกปีที่ส่งเกิน)',
            YEARS
          )}</div>` +
          ssoWageChoice(c, est.cap) +
          CARE_NOTE,
        r
          ? r.age !== undefined
            ? `ส่งไม่ถึง 15 ปี ได้เงินบำเหน็จชราภาพประมาณ <b>${money(r.amount)} บาท</b> ตอนอายุ ${r.age} ปี (ยังไม่รวมผลประโยชน์ตอบแทนรายปี ดูยอดจริงในแอป SSO+)`
            : calcBox(
                'ผลการคำนวณบำนาญ',
                [
                  `เงินเดือนที่ใช้คำนวณ <b>${money(est.wage)} บาท</b> <small>(${est.wage >= est.cap ? 'ยอดสูงสุดที่ประกันสังคมนับให้' : 'เงินเดือนที่กรอก'})</small>`,
                  Math.floor(Number(c.sso.years)) > 15
                    ? `ส่ง ${Math.floor(Number(c.sso.years))} ปี ได้อัตรา 20% + 1.5% × ${Math.floor(Number(c.sso.years)) - 15} ปีที่เกิน 15 ปี = ${fmt(est.rate * 100, 1)}%`
                    : `ส่ง 15 ปี ได้อัตรา 20%`,
                  `${money(est.wage)} × ${fmt(est.rate * 100, 1)}% = ${money(r.amount)} บาท`
                ],
                `บำนาญที่จะได้รับ ประมาณ <b>${money(r.amount)} บาท/เดือน</b> ${startText(r)}`
              ) +
              (looksLikePension ? `<p class="career-warn">ตัวเลขที่กรอกเท่ากับยอดบำนาญพอดี ช่องนี้ให้ใส่<b>เงินเดือน</b>ของคุณ หรือถ้าเงินเดือนถึง ${money(est.cap)} บาท เลือกข้อแรกได้เลย</p>` : '')
          : '',
        'sso',
        { formula: `ส่งครบ 15 ปี ได้ 20% ของค่าจ้างเฉลี่ย 60 เดือนสุดท้าย (ไม่เกิน ${money(est.cap)} บาท) + 1.5% ต่อทุกปีที่ส่งเกิน 15 ปี · ส่งไม่ถึง 15 ปีได้บำเหน็จ = 3% ของค่าจ้าง × จำนวนเดือน × 2 (ระบบยังไม่รวมผลประโยชน์ตอบแทนรายปี ปี 2568 อยู่ที่ 2.97% ต่อปี) · เพดานค่าจ้าง: 17,500 บาท (2569–2571) · 20,000 บาท (2572–2574) · 23,000 บาท (2575 เป็นต้นไป) ระบบเฉลี่ยเพดานของ 5 ปีก่อนเกษียณให้` }
      )
    );
    const sev = rowFor('severance'),
      days = RWCareer.severanceDays(c.sev.years);
    cards.push(
      careerCard(
        'ค่าชดเชยกรณีเกษียณอายุ',
        'ไม่บังคับ',
        what('ถ้าทำงานบริษัทเดิมไปจนถึงอายุเกษียณของบริษัท กฎหมายบังคับให้บริษัทจ่ายเงินก้อนให้ ยิ่งอยู่นานยิ่งได้มาก (สูงสุด 400 วันของเงินเดือน หรือราว 13 เดือน) แต่ถ้าลาออกเองจะไม่ได้ ถ้ายังไม่รู้ว่าจะอยู่ที่นี่ถึงเกษียณไหม เว้นว่างไว้ก่อนได้ ผลจะไม่สูงเกินจริง') +
          `<div class="grid">${field('career.sev.salary', 'เงินเดือนปัจจุบัน', 'บาท/เดือน', 'เว้นว่างถ้าไม่คิดว่าจะอยู่บริษัทนี้จนเกษียณ')}` +
          `${field('career.sev.years', 'ถ้าอยู่บริษัทนี้จนเกษียณ จะทำงานที่นี่รวมกี่ปี', 'ปี', 'นับเฉพาะบริษัทปัจจุบัน รวมปีที่ทำมาแล้ว', '', { step: 1, min: 0, max: 50 })}` +
          `${field(
            'career.sev.finalSalary',
            'เงินเดือนเดือนสุดท้ายก่อนเกษียณ<span class="optional-tag">ไม่บังคับ</span>',
            'บาท/เดือน',
            'ระบุเป็นมูลค่าปัจจุบัน หากไม่ทราบ ระบบจะใช้เงินเดือนปัจจุบัน (ตัวเลขสีจางในช่อง) ในการคำนวณ',
            '',
            { placeholder: moneyText(c.sev.salary) }
          )}</div>`,
        sev ? `ค่าชดเชย ${days} วัน ประมาณ <b>${money(sev.amount)} บาท</b> ตอนอายุ ${sev.age} ปี` : '',
        'severance',
        {
          optional: true,
          open: filled(c.sev.salary) || filled(c.sev.years),
          formula: 'เงินเดือน ÷ 30 × จำนวนวันตามอายุงาน: 1–3 ปี 90 วัน · 3–6 ปี 180 วัน · 6–10 ปี 240 วัน · 10–20 ปี 300 วัน · 20 ปีขึ้นไป 400 วัน'
        }
      )
    );
  }
  if (c.path === 'gov_gpf' || c.path === 'gov_old') {
    const gpf = c.path === 'gov_gpf',
      r = rowFor('gov'),
      living = rows.lumps.filter(x => x.career === 'gov_living'),
      pensionOf = gpf ? RWCareer.govGpfPension : RWCareer.govOldPension,
      used = RWCareer.govSalary(c),
      est = pensionOf(used, c.gov.years),
      usesFinal = filled(c.gov.finalSalary) && Number(c.gov.finalSalary) > 0,
      // ผู้ใช้เอายอดบำนาญ (คิดจากเงินเดือนปัจจุบัน) มากรอกเป็นเงินเดือนก่อนเกษียณ
      fromCurrent = filled(c.gov.salary) && filled(c.gov.years) ? pensionOf(Number(c.gov.salary), c.gov.years).amount : 0,
      looksLikePension = usesFinal && fromCurrent > 0 && Math.abs(Number(c.gov.finalSalary) - fromCurrent) <= 2,
      lowerThanNow = usesFinal && !looksLikePension && filled(c.gov.salary) && Number(c.gov.finalSalary) < Number(c.gov.salary),
      raw = Math.round((used * Number(c.gov.years)) / 50),
      capText = gpf
        ? `แต่บำนาญได้สูงสุดไม่เกิน 70% ของเงินเดือน คือ ${money(used)} × 70% = ${money(Math.round(0.7 * used))} บาท`
        : `แต่บำนาญได้สูงสุดไม่เกินเงินเดือนเดือนสุดท้าย คือ ${money(used)} บาท`;
    cards.push(
      careerCard(
        'บำนาญปกติ (ข้าราชการ)',
        'รายเดือน ตลอดชีพ',
        what('รับราชการครบ 10 ปีขึ้นไป หลังเกษียณจะได้เงินรายเดือนจากรัฐไปตลอดชีวิต ยิ่งรับราชการนานและเงินเดือนช่วงท้ายสูง ยิ่งได้มาก ถ้าไม่ถึง 10 ปีจะได้เป็นเงินก้อนครั้งเดียว') +
          `<div class="grid">${field('career.gov.salary', 'เงินเดือนปัจจุบัน', 'บาท/เดือน', 'ดูในสลิปเงินเดือน (เฉพาะเงินเดือน ไม่รวมเงินประจำตำแหน่ง)', '', REQ)}` +
          `${field(
            'career.gov.years',
            'จะรับราชการรวมกี่ปี จนถึงวันเกษียณ',
            'ปี',
            `รวมปีที่รับราชการมาแล้ว · ค่าเริ่มต้นคิดจากเริ่มรับราชการตอนอายุ ${DEFAULT_WORK_START} ปี`,
            'ตัวอย่าง: บรรจุตอนอายุ 25 เกษียณ 60 → 35 ปี · ถ้าเคยทำงานในพื้นที่ที่ได้ "เวลาทวีคูณ" (นับเวลาเพิ่มให้ เช่น พื้นที่ชายแดนใต้) ให้บวกเพิ่ม ถ้าไม่มีไม่ต้องใส่',
            YEARS
          )}` +
          `${field(
            'career.gov.finalSalary',
            (gpf ? 'เงินเดือนเฉลี่ย 5 ปีสุดท้ายก่อนเกษียณ' : 'เงินเดือนเดือนสุดท้ายก่อนเกษียณ') + '<span class="optional-tag">ไม่บังคับ</span>',
            'บาท/เดือน',
            'ระบุเป็นมูลค่าปัจจุบัน หากไม่ทราบ ระบบจะใช้เงินเดือนปัจจุบัน (ตัวเลขสีจางในช่อง) ในการคำนวณ',
            '',
            { placeholder: moneyText(c.gov.salary) }
          )}</div>`,
        r
          ? r.age !== undefined
            ? `บำเหน็จประมาณ <b>${money(r.amount)} บาท</b> ตอนอายุ ${r.age} ปี`
            : calcBox(
                'ผลการคำนวณบำนาญ',
                [
                  `เงินเดือนที่ใช้คำนวณ <b>${money(used)} บาท</b> <small>(${usesFinal ? 'ตามที่กรอก' : 'เงินเดือนปัจจุบัน เพราะไม่ได้กรอกเงินเดือนก่อนเกษียณ'})</small>`,
                  `${money(used)} × ${esc(c.gov.years)} ปี ÷ 50 = ${money(raw)} บาท`,
                  est.capped ? capText : ''
                ],
                `บำนาญที่จะได้รับ ประมาณ <b>${money(r.amount)} บาท/เดือน</b> ${startText(r)}`
              ) +
              (living.length
                ? `<p class="calc-extra">และมีสิทธิรับ<b>บำเหน็จดำรงชีพ</b> (เงินก้อน 15 เท่าของบำนาญ รวมไม่เกิน 500,000 บาท ไม่ทำให้บำนาญรายเดือนลดลง): ` +
                  `${living.map(x => `อายุ ${x.age} ปี ${money(x.amount)} บาท`).join(' · ')} <small>(ยอดเงิน ณ วันที่รับ)</small></p>`
                : '') +
              (looksLikePension
                ? `<p class="career-warn">ตัวเลขในช่อง "เงินเดือนก่อนเกษียณ" เท่ากับยอดบำนาญพอดี ช่องนี้ให้ใส่<b>เงินเดือน</b>ที่คาดว่าจะได้ช่วงก่อนเกษียณ ถ้าไม่ทราบให้เว้นว่าง</p>`
                : lowerThanNow
                  ? `<p class="career-warn">เงินเดือนก่อนเกษียณที่กรอกต่ำกว่าเงินเดือนตอนนี้ ปกติเงินเดือนข้าราชการขึ้นทุกปี ลองตรวจอีกครั้ง</p>`
                  : '')
          : '',
        'gov',
        {
          formula:
            (gpf
              ? 'สมาชิก กบข.: เงินเดือนเฉลี่ย 60 เดือนสุดท้าย × อายุราชการ ÷ 50 ไม่เกิน 70% ของเงินเดือนเฉลี่ย'
              : 'ไม่เป็นสมาชิก กบข.: เงินเดือนเดือนสุดท้าย × อายุราชการ ÷ 50 ไม่เกินเงินเดือนเดือนสุดท้าย') +
            ' · รับราชการไม่ถึง 10 ปีได้บำเหน็จ = เงินเดือน × อายุราชการ' +
            ' · บำเหน็จดำรงชีพ = บำนาญ × 15 รวมไม่เกิน 500,000 บาท แบ่งรับ: อายุต่ำกว่า 65 ไม่เกิน 200,000 · อายุ 65 รวมไม่เกิน 400,000 · อายุ 70 รวมไม่เกิน 500,000' +
            ' · ผู้รับบำนาญที่ได้บำนาญรวมเงินช่วยค่าครองชีพ (ช.ค.บ.) ต่ำกว่า 10,000 บาท อาจได้เติมให้ครบ 10,000 บาทตามเงื่อนไขกรมบัญชีกลาง (ระบบยังไม่นำมาคิด)'
        }
      )
    );
    if (gpf)
      cards.push(
        careerCard(
          'เงินประเดิม กบข.',
          'ไม่บังคับ',
          what('เงินก้อนที่รัฐใส่ให้ครั้งเดียวตอนตั้ง กบข. มีเฉพาะคนที่รับราชการก่อน 27 มี.ค. 2540 แล้วสมัคร กบข. ถ้าบรรจุหลังจากนั้นไม่มีแน่นอน เว้นว่างได้') +
            field('career.gov.initial', 'เงินประเดิม', 'บาท', 'ดูในรายงานสมาชิก กบข. หรือแอป My GPF · เว้นว่างถ้าไม่มี'),
          '',
          '',
          { optional: true, open: filled(c.gov.initial) }
        )
      );
  }
  if (c.path === 'self39') {
    const r = rowFor('sso39');
    cards.push(
      careerCard(
        'เงินบำนาญชราภาพ ประกันสังคม มาตรา 39',
        'รายเดือน ตลอดชีพ',
        what('มาตรา 39 คือการส่งประกันสังคมต่อเองหลังลาออกจากงานประจำ ถ้าส่งรวมครบ 15 ปี (นับรวมช่วงที่ทำงานประจำด้วย) จะได้เงินรายเดือนตลอดชีวิต แต่คิดจากเงินเดือนสมมติ 4,800 บาทเท่ากันทุกคน ยอดจึงไม่สูง เช่น ส่ง 15 ปีได้ราว 960 บาท/เดือน') +
          `<div class="grid">${field(
            'career.m39.years',
            'จะส่งประกันสังคมรวมกี่ปี (ตอนทำงานประจำ + ตอนส่งเอง)',
            'ปี',
            'ดูจำนวนเดือนที่ส่งมาแล้วได้ในแอป SSO+ แล้วบวกปีที่ตั้งใจจะส่งต่อ',
            'ตัวอย่าง: ทำงานบริษัท 10 ปี แล้วส่งเองต่ออีก 12 ปี → 22 ปี · ถ้าขาดส่ง 3 เดือนติดกัน สิทธิมาตรา 39 จะสิ้นสุด',
            YEARS
          )}</div>` +
          CARE_NOTE.replace('</p>', ' กลุ่มที่ย้ายจากมาตรา 33 มาส่งมาตรา 39 ช่วงท้ายมักได้บำนาญสูงขึ้นมากถ้าสูตรนี้มีผล</p>'),
        r
          ? calcBox(
              'ผลการคำนวณบำนาญ',
              [
                'เงินเดือนที่ใช้คำนวณ <b>4,800 บาท</b> <small>(ฐานคงที่ของมาตรา 39)</small>',
                Math.floor(Number(c.m39.years)) > 15
                  ? `ส่ง ${Math.floor(Number(c.m39.years))} ปี ได้อัตรา 20% + 1.5% × ${Math.floor(Number(c.m39.years)) - 15} ปีที่เกิน 15 ปี = ${fmt(RWCareer.ssoRate(c.m39.years) * 100, 1)}%`
                  : 'ส่ง 15 ปี ได้อัตรา 20%',
                `4,800 × ${fmt(RWCareer.ssoRate(c.m39.years) * 100, 1)}% = ${money(r.amount)} บาท`
              ],
              `บำนาญที่จะได้รับ ประมาณ <b>${money(r.amount)} บาท/เดือน</b> ${startText(r)}`
            )
          : filled(c.m39.years) && Number(c.m39.years) < 15
            ? 'ส่งไม่ถึง 15 ปี จะได้เป็นเงินก้อนบำเหน็จแทน ใส่ยอดใน "รายได้อื่น" ด้านล่าง'
            : '',
        'sso39',
        { formula: 'ฐานค่าจ้าง 4,800 บาท × (20% + 1.5% ต่อทุกปีที่ส่งเกิน 15 ปี) เช่น ส่งครบ 15 ปีได้ 960 บาท/เดือน · ถ้า 5 ปีสุดท้ายยังเป็น มาตรา 33 ให้เลือกสายพนักงานบริษัทแทน' }
      )
    );
  }
  if (c.path === 'freelance') {
    const a = rowFor('m40'),
      b = [...rows.incomes, ...rows.lumps].filter(x => x.career === 'nsf');
    cards.push(
      careerCard(
        'เงินบำเหน็จชราภาพ ประกันสังคม มาตรา 40',
        'เงินก้อน เมื่ออายุ 60',
        what('มาตรา 40 คือประกันสังคมสำหรับคนไม่มีนายจ้าง สมัครและจ่ายเองทุกเดือน ทางเลือกที่ 2 และ 3 มีเงินเก็บคืนให้ตอนอายุ 60 เป็นเงินก้อน (ไม่ใช่รายเดือน) ถ้าไม่ได้สมัครหรือไม่ทราบ เลือก "ไม่ได้สมัคร / ไม่ทราบ"') +
          `<div class="grid">${field('career.m40.option', 'ทางเลือกที่สมัคร', '', 'ไม่แน่ใจ ดูในแอป SSO+ หรือโทร 1506', '', { select: RWCareer.M40_OPTIONS, required: true })}` +
          (['2', '3'].includes(String(c.m40.option)) ? field('career.m40.years', 'จะส่งรวมกี่ปี จนถึงอายุ 60', 'ปี', 'นับรวมปีที่ส่งมาแล้ว', '', YEARS) : '') +
          `</div><details class="rw-support-details"><summary>ทราบยอดจากแอป SSO+ แล้ว</summary>${field('career.m40Lump', 'เงินบำเหน็จชราภาพจากแอป SSO+', 'บาท', 'ถ้ากรอก ระบบใช้ยอดนี้แทนค่าประมาณ')}</details>`,
        a ? `ได้รับประมาณ <b>${money(a.amount)} บาท</b> ตอนอายุ ${a.age} ปี` : '',
        'freelance',
        { formula: 'ทางเลือกที่ 2: 50 บาท × จำนวนเดือนที่ส่ง · ทางเลือกที่ 3: 150 บาท × จำนวนเดือนที่ส่ง + 10,000 บาทเมื่อส่งครบ 180 เดือน · ทางเลือกที่ 1 ไม่มีเงินชราภาพ' }
      )
    );
    cards.push(
      careerCard(
        'กองทุนการออมแห่งชาติ (กอช.)',
        'ไม่บังคับ',
        what('กองทุนออมเงินของรัฐ สำหรับคนที่ไม่มีบำนาญจากงาน ออมเท่าไรรัฐช่วยเติมให้อีก (สูงสุด 1,800 บาทต่อปี) ฝากขั้นต่ำครั้งละ 50 บาท ถ้าไม่ได้เป็นสมาชิก เว้นว่างได้') +
          field('career.nsfYearly', 'ออมเข้า กอช. ต่อปี', 'บาท/ปี', 'เช่น ฝากเดือนละ 500 บาท = 6,000 บาท/ปี · เว้นว่างถ้าไม่ได้เป็นสมาชิก') +
          (filled(c.nsfPension) ? field('career.nsfPension', 'บำนาญ กอช. ที่กรอกไว้ในแผนเดิม', 'บาท/เดือน', 'ลบยอดนี้ได้ถ้ากรอกยอดออมต่อปีด้านบนแล้ว') : ''),
        b.length
          ? b.map(x => (x.age !== undefined ? `รัฐสมทบรวมประมาณ <b>${money(x.amount)} บาท</b> ได้รับเมื่ออายุ ${x.age} ปี` : `บำนาญ <b>${money(x.amount)} บาท/เดือน</b> ${startText(x)}`)).join('<br>')
          : '',
        '',
        {
          optional: true,
          open: filled(c.nsfYearly) || filled(c.nsfPension),
          formula: 'ออมได้ปีละไม่เกิน 30,000 บาท รัฐสมทบตามอายุ: ไม่เกิน 30 ปี 50% · 30–50 ปี 80% · เกิน 50 ปี 100% รวมไม่เกิน 1,800 บาทต่อปี · เงินที่ออมเองใส่เป็นรายการ "ออมเพื่อเกษียณ" ในขั้น 2 ระบบนับที่นี่เฉพาะส่วนที่รัฐสมทบ'
        }
      )
    );
  }
  if (c.path === 'student') {
    const y = RWCareer.studentYears(c, ret),
      start = c.student.startAge,
      r = [...rows.incomes, ...rows.lumps].find(x => ['sso', 'm40'].includes(x.career));
    const preview = () => {
      if (y === null) return '';
      const pension = RWCareer.ssoPension(Math.min(y, 50), '', retireYear),
        m40 = RWCareer.m40Lump('3', Math.max(0, Math.min(60, ret) - Number(start)));
      return (
        `<ul class="student-compare"><li>ถ้าทำงานบริษัทตั้งแต่อายุ ${start} ถึง ${ret} ปี ได้บำนาญประกันสังคมประมาณ <b>${money(pension.amount)} บาท/เดือน</b>${y < 15 ? ' (ส่งไม่ถึง 15 ปีจะได้เป็นเงินก้อน)' : ''}</li>` +
        `<li>ถ้าทำอาชีพอิสระและส่ง มาตรา 40 ทางเลือกที่ 3 ได้บำเหน็จประมาณ <b>${money(m40)} บาท</b> เมื่ออายุ 60 ปี</li>` +
        `<li>ถ้ารับราชการ เมื่อบรรจุแล้วให้เปลี่ยนสายงานในแผน ระบบจะคิดบำนาญข้าราชการให้</li></ul>`
      );
    };
    cards.push(
      careerCard(
        'สวัสดิการตามสายงานที่คาดว่าจะทำ',
        c.student.expect === 'unknown' ? 'ยังไม่นับในแผน' : 'ประมาณจากสายที่เลือก',
        `<p class="hint">ระบบเริ่มนับเงินออมต่อเดือนตั้งแต่อายุ ${filled(start) ? start : '—'} ปี (อายุที่คาดว่าจะเริ่มทำงาน)` +
          (c.student.expect === 'unknown'
            ? ' และยังไม่นับสวัสดิการของสายงานใด เพื่อให้ผลไม่สูงเกินจริง ตัวเลขด้านล่างใช้ดูเทียบเท่านั้น</p>' + preview()
            : ' และสมมติว่าทำงานต่อเนื่องจนเกษียณ โดยเงินเดือนช่วงท้ายถึงยอดสูงสุดที่ประกันสังคมนับให้</p>') +
          `<button type="button" class="link-button" data-form-step="0">เปลี่ยนสายงานที่คาดว่าจะทำ</button>`,
        r
          ? r.age !== undefined
            ? `${esc(r.label)} <b>${money(r.amount)} บาท</b> ตอนอายุ ${r.age} ปี`
            : `${esc(r.label)} <b>${money(r.amount)} บาท/เดือน</b> ${startText(r)}`
          : '',
        c.student.expect === 'freelance' ? 'freelance' : 'sso'
      )
    );
  }
  if (RWCareer.elderlyAllowed(c))
    cards.push(
      careerCard(
        'เบี้ยยังชีพผู้สูงอายุ',
        'รายเดือน ตั้งแต่ 60',
        what('เงินที่รัฐจ่ายให้ผู้สูงอายุทุกเดือน ตั้งแต่อายุ 60 ปี ไม่ต้องกรอกอะไร แค่ไปลงทะเบียนที่เขต/อบต. เมื่ออายุ 59 ปี') +
          `${bool('career.elderly', 'นับเบี้ยยังชีพผู้สูงอายุในแผน')}`,
        '',
        'elderly',
        { formula: 'อายุ 60–69 ปี 600 บาท · 70–79 ปี 700 บาท · 80–89 ปี 800 บาท · 90 ปีขึ้นไป 1,000 บาทต่อเดือน (ผู้รับบำนาญจากรัฐไม่มีสิทธิ)' }
      )
    );
  if (!c.path)
    return `<div class="notice info">ยังไม่ได้เลือกสายงาน <button type="button" class="button small" data-form-step="0">เลือกในขั้น 1</button> ระบบจะคิดบำนาญและเบี้ยยังชีพให้ตามสาย</div>`;
  const name = RWCareer.PATHS.find(x => x.key === c.path)?.label || '';
  return (
    `<p class="career-current">สายงาน: <b>${name}</b> <button type="button" class="link-button" data-form-step="0">เปลี่ยน</button></p>` +
    `<p class="career-intro">ระบบประมาณเงินจากสวัสดิการของสายงานให้ ถ้าไม่แน่ใจ ใช้ค่าที่ระบบใส่ไว้ได้เลย</p>` +
    careerBasics() +
    `<div class="career-cards">${cards.join('')}</div><p class="hint career-note">ตัวเลขเป็นค่าประมาณ ตรวจสิทธิจริงกับหน่วยงานอีกครั้ง</p>`
  );
}

function monthlyTotals() {
  const p = state.draft,
    m = RWPlanning.summarizeMonthly(p),
    value = x => (m.valid ? money(x) : 'รอข้อมูล');
  return (
    `<div class="monthly-breakdown"><div><span>ใช้จ่ายและส่งครอบครัว</span><b>${value(m.expense + m.family)} <small>บาท</small>` +
    `</b></div><div><span>ค่างวดหนี้</span><b>${value(m.debt)} <small>บาท</small>` +
    `</b></div><div class="saving-total"><span>เงินออมรวม</span><b>${value(m.retirement + m.saving)} <small>บาท</small>` +
    `</b><small>เกษียณ ${value(m.retirement)} บาท · เป้าหมายอื่น ${value(m.saving)} บาท</small>` +
    `</div></div>${allocationChart(p)}`
  );
}

function moneyTodayForm() {
  const p = state.draft;
  return (
    `<section class="merged-card">${incomeForm()}${monthlyForm()}${employerForm(p)}${debtSummaryForm()}</section>` +
    `<section class="merged-card"><div class="merged-head"><h2>เงินออมปัจจุบัน</h2>` +
    `<p class="hint">เงินฝาก เงินลงทุน PVD หรือ กบข. ที่มีอยู่แล้ว</p></div>${assetInventoryForm()}</section>${p.monthlyUnknownKeys?.length ? `<div class="notice">แผนเดิมมีข้อมูลรายเดือนบางส่วนที่ยังไม่ทราบ ${bool('monthlyConfirmed', 'ตรวจรายการรายเดือนครบแล้ว ให้ใช้ยอดรวมนี้แทนข้อมูลเดิมที่ไม่ทราบ')}</div>` : ''}`
  );
}

// แผนครัวเรือนใส่เงินที่ส่งให้สมาชิกหลังเกษียณแยกในข้อ 3 จึงไม่รวมเงินส่งให้ครอบครัวตรงนี้ (ไม่นับซ้ำ)
const familyCountedSeparately = p => p.scope === 'household';
function retirementExpenseParts(p) {
  const monthly = RWPlanning.summarizeMonthly(p);
  const current = monthly.valid
    ? Number(monthly.expense) + (familyCountedSeparately(p) ? 0 : Number(monthly.family))
    : null;
  const raw = p.retirementExpenseBase === undefined ? p.exp : p.retirementExpenseBase;
  const included = p.includeCurrentExpense === true;
  const base = !empty(raw) && Number.isFinite(Number(raw)) && Number(raw) >= 0 ? Number(raw) : null;
  return { base, current, included, total: included ? current : base };
}

function syncRetirementExpense(p) {
  if (p.retirementExpenseBase === undefined) return;
  const parts = retirementExpenseParts(p);
  p.exp = parts.total === null ? '' : parts.total;
}

function reconcileRetirementExpense(p) {
  // ถ้าในหน้าผลลัพธ์ตั้งยอดรวมเอง ให้คงยอดนั้นไว้ตอนเปิดแผนกลับมาแก้
  if (p.retirementExpenseBase === undefined) return;
  const parts = retirementExpenseParts(p);
  if (!empty(p.exp) && parts.total !== null && Math.abs(Number(p.exp) - parts.total) > 0.001) {
    p.retirementExpenseBase = p.exp;
    p.includeCurrentExpense = false;
  }
}

function retirementExpenseControl(p) {
  if (p.retirementExpenseBase === undefined) p.retirementExpenseBase = p.exp;
  // เอาช่องติ๊ก "ใช้ค่าใช้จ่ายปัจจุบัน" ออกแล้ว คงยอดเดิมไว้ให้แก้ได้
  if (p.includeCurrentExpense === true) {
    const q = retirementExpenseParts(p);
    if (q.current !== null) p.retirementExpenseBase = q.current;
    p.includeCurrentExpense = false;
  }
  syncRetirementExpense(p);
  const parts = retirementExpenseParts(p);
  return (
    `${field('retirementExpenseBase', 'ค่าใช้จ่ายหลังเกษียณต่อเดือน', 'บาท/เดือน', '', '', { errorKey: 'exp', required: true, readonly: parts.included, value: parts.included ? (parts.current === null ? '' : parts.current) : p.retirementExpenseBase })}

 <div class="rw-expense-total">` +
    `<span>ยอดใช้จ่ายหลักที่ใช้ในแผน</span><strong id="rw-retirement-total">${parts.total === null ? 'รอข้อมูล' : money(parts.total) + ' บาท/เดือน'}</strong>` +
    `</div>
 <p class="rw-section-note" id="rw-expense-breakdown">${retirementExpenseBreakdown(parts)}</p>` +
    expBasisChoice(p)
  );
}

// ค่าใช้จ่ายหลังเกษียณปรับตามเงินเฟ้อจนถึงวันเกษียณหรือไม่ พร้อมผลของทั้ง 2 แบบวางเทียบกัน
// ทั้ง 2 แบบเพิ่มตามเงินเฟ้อหลังเกษียณเหมือนกัน ต่างกันเฉพาะช่วงก่อนเกษียณ
function expBasisCase(p, basis) {
  const exp = Number(p.exp),
    years = Number(p.ret) - Number(p.cur);
  if (empty(p.exp) || !Number.isFinite(exp) || !(years >= 0) || !RWPlanning.isNumber(p.inf)) return null;
  const first = basis === 'retire' ? exp : exp * Math.pow(1 + Number(p.inf) / 100, years);
  let required = null;
  try {
    const q = clone(p);
    q.expBasis = basis;
    if (!Object.keys(Finance.validate(clone(q))).length) required = Finance.calculate(q).required;
  } catch (_) {
    required = null;
  }
  return { first, required };
}

function expBasisResult(p, basis) {
  const x = expBasisCase(p, basis);
  return x
    ? `<span>เริ่มเกษียณ (อายุ ${esc(p.ret)} ปี) ใช้เดือนละ</span><b>${money(x.first)} บาท</b>` +
        (x.required === null ? '' : `<span>เงินที่ต้องมี ณ วันเกษียณ</span><b>${money(x.required)} บาท</b>`)
    : '<span>กรอกค่าใช้จ่ายให้ครบเพื่อดูผล</span>';
}

function expBasisChoice(p) {
  const basis = p.expBasis === 'retire' ? 'retire' : 'today';
  const options = [
    ['today', 'ปรับตามเงินเฟ้อ', 'ยอดที่กรอกเป็นค่าเงินปีนี้ ระบบเพิ่มตามเงินเฟ้อจนถึงวันเกษียณ'],
    ['retire', 'ไม่ปรับตามเงินเฟ้อ', 'ใช้ยอดที่กรอกตอนเริ่มเกษียณเลย แล้วเพิ่มตามเงินเฟ้อหลังเกษียณ']
  ];
  return (
    `<fieldset class="exp-basis"><legend>ปรับค่าใช้จ่ายนี้ตามเงินเฟ้อจนถึงวันเกษียณหรือไม่</legend>` +
    `<div class="exp-basis-options">${options
      .map(
        ([v, t, d]) =>
          `<label class="rw-mode-option exp-basis-option"><input type="radio" name="exp-basis" data-field="expBasis" value="${v}" ${basis === v ? 'checked' : ''}>` +
          `<span><b>${t}</b><small>${d}</small><span class="exp-basis-result" id="exp-basis-${v}">${expBasisResult(p, v)}</span></span></label>`
      )
      .join('')}</div></fieldset>`
  );
}

// กรอกค่าใช้จ่าย/อายุแล้ว ผลของทั้ง 2 แบบอัปเดตทันที
function refreshExpBasis() {
  for (const v of ['today', 'retire']) {
    const box = $('#exp-basis-' + v);
    if (box) box.innerHTML = expBasisResult(state.draft, v);
  }
}

function retirementExpenseBreakdown(parts) {
  if (parts.total === null) return 'ตรวจจำนวนเงินและรายการรายเดือนให้ครบ';
  return parts.included
    ? `ใช้รายจ่ายปัจจุบันและเงินส่งครอบครัวรวม ${money(parts.current)} บาท แทนยอดที่กรอก`
    : 'ใช้ยอดที่คุณกำหนดเอง';
}

// เงินสมทบจากนายจ้าง/รัฐ (ขั้น 2) แสดงตามสายงานที่เลือกในขั้น 1
function employerForm(p) {
  const c = RWCareer.careerOf(p);
  if (c.path === 'private')
    return (
      `<div class="money-section employer-section"><h3>กองทุนสำรองเลี้ยงชีพ (PVD)</h3>` +
      `<p class="hint">บริษัทหักเงินเดือนคุณไปออม แล้วบริษัทใส่เงินเพิ่มให้อีกส่วน ได้คืนเป็นเงินก้อนตอนออกจากงานหรือเกษียณ ดูว่าสลิปมีรายการ "กองทุนสำรองเลี้ยงชีพ" หรือ "PVD" ไหม</p>` +
      `${bool('career.pvd', 'ที่ทำงานมีกองทุนสำรองเลี้ยงชีพ')}` +
      (c.pvd === true
        ? `<p class="hint">ช่องนี้กรอกเฉพาะส่วนที่<b>บริษัทใส่ให้</b> (มัก 2–15% ของเงินเดือน) ส่วนที่หักจากเงินเดือนคุณ ใส่เป็นรายการ "ออมเพื่อเกษียณ"</p>` +
          field('employer', 'บริษัทสมทบให้ต่อเดือน', 'บาท/เดือน', 'ดูในสลิปเงินเดือนหรือรายงาน PVD · เช่น เงินเดือน 25,000 บริษัทสมทบ 5% = 1,250 บาท', '', REQ) +
          sourceLinks('pvd')
        : '') +
      `</div>`
    );
  if (c.path === 'gov_gpf')
    return (
      `<div class="money-section employer-section"><h3>กบข.</h3>` +
      `<p class="hint">กรอกเฉพาะส่วนที่รัฐจ่ายให้ (เงินสะสมของคุณใส่เป็นรายการ "ออมเพื่อเกษียณ")</p>` +
      field('employer', 'เงินสมทบ + เงินชดเชยจากรัฐต่อเดือน', 'บาท/เดือน', 'ดูในรายงานสมาชิก กบข. หรือแอป My GPF · ถ้าไม่ทราบ ใช้ประมาณ 5% ของเงินเดือน (รัฐสมทบ 3% + ชดเชย 2%)', '', REQ) +
      `</div>`
    );
  if (!c.path && Number(p.employer) > 0)
    return `<div class="money-section employer-section">${field('employer', 'นายจ้างสมทบต่อเดือน', 'บาท/เดือน', 'เลือกสายงานในขั้น 1 เพื่อให้ระบบจัดการช่องนี้')}</div>`;
  return '';
}

function retirementGoalForm() {
  const p = state.draft;
  return (
    `<div class="rw-retirement-flow">
 ${Number(p.sav) === 0 ? '<div class="notice info">เงินออมปัจจุบันเป็น 0 บาท กลับไปเลือกบัญชีที่ต้องการนำมาใช้ได้ในขั้น 2</div>' : ''}
 ${p.futureSavingOverride ? `<div class="notice info">แผนนี้ใช้ยอดออมที่เคยทดลอง ${money(p.mon)} บาท/เดือน <button type="button" class="button small" data-action="use-monthly-saving">ใช้ยอดออมจากรายการรายเดือน</button></div>` : ''}
 <section class="merged-card exp-card">` +
    `<div class="merged-head"><h2>ค่าใช้จ่ายหลังเกษียณ</h2></div>` +
    `<div class="exp-step"><span class="exp-num">1</span><div class="exp-body"><h3>ค่าใช้จ่ายประจำต่อเดือน</h3>` +
    `<p class="hint">ค่ากิน ค่าบ้าน ค่าเดินทาง และของใช้ทั่วไปหลังหยุดทำงาน</p>` +
    `<div class="rw-retirement-goal">${retirementExpenseControl(p)}</div></div></div>` +
    `<div class="exp-step"><span class="exp-num">2</span><div class="exp-body"><h3>ค่าใช้จ่ายเพิ่มเติม</h3>` +
    `<p class="hint">ถ้ามี เช่น เบี้ยประกันสุขภาพ หรือค่าใช้จ่ายเฉพาะบางช่วงอายุ</p>` +
    `${healthForm()}${repeatSection('expenses', 'ค่าใช้จ่ายพิเศษเฉพาะช่วงอายุ', 'เช่น ค่าผู้ดูแลช่วงอายุหนึ่ง หรือค่าท่องเที่ยวช่วงแรกหลังเกษียณ')}</div></div>` +
    (p.scope === 'household' ? `<div class="exp-step"><span class="exp-num">3</span><div class="exp-body">${householdForm(p)}</div></div>` : '') +
    `</section>
 <section class="merged-card income-card">` +
    `<div class="merged-head"><h2>เงินที่จะได้รับหลังเกษียณ</h2></div>` +
    `<div class="exp-step"><span class="exp-num">1</span><div class="exp-body" id="career-block">${careerForm(p)}</div></div>` +
    `<div class="exp-step"><span class="exp-num">2</span><div class="exp-body"><h3>รายได้อื่น</h3>` +
    `<p class="hint">ถ้ามี ติ๊กแหล่งที่มี แล้วกรอกยอดและอายุที่ได้รับ</p>` +
    `${retirementSourcesForm()}${repeatSection('incomes', 'เงินเดือนหลังเกษียณ', 'กรอกยอดสุทธิที่ใช้ได้จริง และช่วงอายุที่ได้รับ')}` +
    `${repeatSection('lumps', 'เงินก้อนตอนเกษียณ (รับ / จ่าย)', 'เช่น เงินครบสัญญา ยอดขายบ้านสุทธิ หรือค่าซ่อมบ้านก้อนใหญ่')}</div></div>
 </section>
 <details class="rw-flow-card rw-support-details">` +
    `<summary>เงินที่อยากเหลือเมื่อสิ้นสุดแผน <span>ถ้ามี</span></summary>` +
    `<div class="rw-optional-fields">${field('left', 'เงินคงเหลือเป้าหมาย', 'บาท', '0 = ไม่กำหนดขั้นต่ำ')}</div>` +
    `</details>
 </div>`
  );
}

function assumptionsForm() {
  const p = state.draft;
  return (
    `<details class="rw-flow-card assumptions-box"><summary><span>สมมติฐานที่ใช้คำนวณ</span>` +
    `<b>เงินเฟ้อ ${fmt(p.inf, 1)}% · เงินออมเพิ่ม ${fmt(p.step, 1)}% ต่อปี · ${p.planMode === 'investment' ? 'ผลตอบแทนก่อนเกษียณ ' + fmt(p.rPre, 1) + '% · หลังเกษียณ ' + fmt(p.rPost, 1) + '%' : 'ไม่คิดผลตอบแทน'}</b>` +
    `<em>เปลี่ยน</em></summary><div class="rw-assumptions-flow">
 <section class="rw-flow-card">` +
    `<div class="rw-card-heading"><h2>เงินเฟ้อและเงินออม</h2><span class="tag neutral">สมมติฐานของแผน</span>` +
    `</div><p class="rw-card-description">ค่าครองชีพเพิ่มขึ้นทุกปี และเงินออมต่อเดือนเพิ่มขึ้นทุกปีตามที่กำหนด</p>
 <div class="rw-return-fields rw-inflation-pair">${field('inf', 'อัตราเงินเฟ้อที่คาดการณ์', '% ต่อปี', `0–${PLAN.INF_MAX}% · ค่าเริ่มต้น 2%`, '', { step: 0.1, max: PLAN.INF_MAX, required: true })}` +
    `${field('step', 'เงินออมเพิ่มขึ้นต่อปี', '% ต่อปี', `0–${PLAN.STEP_MAX}% · ค่าเริ่มต้น 2% ไม่ออมเพิ่มใส่ 0`, '', { step: 0.1, min: 0, max: PLAN.STEP_MAX, required: true })}</div>` +
    `<p class="rw-section-note">เงินออมต่อเดือนและเงินที่นายจ้างสมทบ เพิ่มขึ้นทุก 12 เดือนตามอัตรานี้ เช่น ออม 5,000 บาท เพิ่มปีละ 2% ปีถัดไปเป็น 5,100 บาท</p>
 <details class="rw-support-details"><summary>ที่มาและวิธีใช้เงินเฟ้อ</summary>` +
    `<p>เลือก 2% จากกึ่งกลางกรอบเป้าหมายระยะปานกลาง 1–3% ของ <a href="https://www.bot.or.th/th/our-roles/monetary-policy/monetary-policy-target.html" target="_blank" rel="noopener">ธปท.</a> เป็นสมมติฐานของโครงการ ไม่ใช่ค่าพยากรณ์ตลอดแผน</p>` +
    `<p>หน้าผลลัพธ์เปรียบเทียบเงินเฟ้อต่ำ/ฐาน/สูง โดยเปลี่ยน ±1 จุดเปอร์เซ็นต์และไม่ต่ำกว่า 0% คงผลตอบแทนและเงินรับตามแผนฐาน ไม่ใช่ช่วงความเชื่อมั่น</p>` +
    `</details></section>
 <section class="rw-flow-card"><div class="rw-card-heading">` +
    `<h2>ผลตอบแทนของเงินในแผน</h2></div><p class="rw-card-description">เลือกวิธีคิดให้ตรงกับสมมติฐานของคุณ</p>
 <fieldset class="rw-mode-options">` +
    `<legend class="rw-visually-hidden">วิธีคิดการเติบโตของเงิน</legend>${[
      ['investment', 'กำหนดผลตอบแทน', 'เริ่มที่ 3% ก่อนเกษียณ และ 2% หลังเกษียณ ปรับได้'],
      ['inflation_only', 'ไม่คิดผลตอบแทน', 'ใช้ 0% เงินเพิ่มจากยอดออมและเงินรับ']
    ]
      .map(
        ([value, title, description]) =>
          `<label class="rw-mode-option"><input type="radio" name="plan-return-mode" data-field="planMode" value="${value}" ${p.planMode === value ? 'checked' : ''}><span><b>${title}</b><small>${description}</small></span></label>`
      )
      .join('')}</fieldset>
 ${p.planMode === 'investment' ? `<div class="rw-return-fields">${field('rPre', 'อัตราผลตอบแทนที่คาดการณ์ ก่อนเกษียณ', '% ต่อปี', `${PLAN.RETURN_MIN}% ถึง ${PLAN.RETURN_MAX}%`, '', { min: PLAN.RETURN_MIN, max: PLAN.RETURN_MAX, step: 0.1, required: true })}${field('rPost', 'อัตราผลตอบแทนที่คาดการณ์ หลังเกษียณ', '% ต่อปี', `${PLAN.RETURN_MIN}% ถึง ${PLAN.RETURN_MAX}%`, '', { min: PLAN.RETURN_MIN, max: PLAN.RETURN_MAX, step: 0.1, required: true })}</div><p class="rw-section-note">ใส่ผลตอบแทนหลังหักค่าธรรมเนียมกองทุนแล้ว และยังไม่หักเงินเฟ้อ</p>${Number(p.fee) > 0 ? field('fee', 'ค่าธรรมเนียมต่อปี (จากแผนเดิม)', '% ต่อปี', 'ใส่ 0 เพราะผลตอบแทนที่กรอกหักค่าธรรมเนียมแล้ว', '', { min: 0, max: PLAN.FEE_MAX, step: 0.1 }) : ''}` : '<p class="rw-mode-status">แผนนี้ใช้ผลตอบแทน 0%</p>'}</section>
 </div>` +
    `</details>`
  );
}

function refreshAssetPreview() {
  syncPhysicalRows(state.draft);
  RWPlanning.syncAssets(state.draft);
  RWPlanning.syncMonthly(state.draft);
  syncRetirementExpense(state.draft);
  if ($('#rw-retirement-total')) {
    const parts = retirementExpenseParts(state.draft);
    $('#rw-retirement-total').textContent =
      parts.total === null ? 'รอข้อมูล' : money(parts.total) + ' บาท/เดือน';
    if ($('#rw-expense-breakdown'))
      $('#rw-expense-breakdown').textContent = retirementExpenseBreakdown(parts);
  }
  refreshExpBasis();
  if ($('#monthly-budget')) $('#monthly-budget').innerHTML = monthlyBudget(state.draft);
  if ($('#monthly-totals')) $('#monthly-totals').innerHTML = monthlyTotals();
  if (state.draft.assetEntryMode !== 'items') return;
  const a = RWPlanning.summarizeAssets(state.draft);
  if ($('#asset-total')) $('#asset-total').textContent = a.valid ? money(a.assets) : 'รอข้อมูลครบ';
  if ($('#asset-retirement'))
    $('#asset-retirement').textContent = a.valid ? money(a.retirementSavings) : 'รอข้อมูลครบ';
}

function refreshConditionalFields() {
  if ($('#debt-preview')) $('#debt-preview').innerHTML = debtSnapshot(state.draft.finance);
}

// สรุประหว่างกรอก: ขั้น 1–2 แสดงเงินตอนนี้ ขั้น 3–4 แสดงช่วงหลังเกษียณ
function formSummary() {
  if (state.step >= 2) return afterRetirementSummary(state.draft);
  const p = state.draft,
    b = Finance.budget(p);
  return (
    `<div class="panel-title"><span>● สรุประหว่างกรอก</span></div><div class="summary-inner">` +
    `<div class="summary-money"><span>เงินออมปัจจุบัน</span><strong>${empty(p.sav) ? '—' : money(p.sav)} <small>บาท</small>` +
    `</strong></div><div class="summary-money soft"><span>เงินออมต่อเดือน</span>` +
    `<strong>${empty(p.mon) ? '—' : money(p.mon)} <small>บาท/เดือน</small></strong>` +
    `<p class="hint">จากรายการรายเดือนที่ระบุไว้${Number(p.finance.income) > 0 ? ' · ' + fmt((Number(p.mon) / Number(p.finance.income)) * 100, 1) + '% ของรายรับ' : ''}</p>` +
    `</div><h3>งบประมาณรายเดือนปัจจุบัน</h3><div class="summary-line"><span>รายรับที่ระบุ</span>` +
    `<b>${empty(p.finance.income) ? 'ยังไม่ระบุ' : money(p.finance.income) + ' บาท'}</b>` +
    `</div><div class="summary-line"><span>ค่าใช้จ่าย ค่างวด และเงินออม</span><b>${b.known ? money(Number(p.finance.income) - b.remaining) + ' บาท' : 'รอข้อมูลครบ'}</b>` +
    `</div><div class="budget-balance ${b.known && b.remaining < 0 ? 'bad' : ''}">${b.known ? 'เงินคงเหลือ ' + money(b.remaining) + ' บาท/เดือน' : 'กรอกรายรับเพื่อดูเงินคงเหลือ'}</div>` +
    `</div>`
  );
}

function afterRetirementSummary(p) {
  const exp = retirementExpenseParts(p).total,
    years = Number(p.end) - Number(p.ret),
    ok = x => x && Number.isFinite(Number(x.amount)) && Number(x.amount) > 0,
    incomes = (p.incomes || []).filter(ok),
    lumps = (p.lumps || []).filter(x => ok(x) && x.type === 'income'),
    extra = (p.expenses || []).filter(ok).length + (p.healthPremiums || []).filter(ok).length;
  const lines = (rows, unit) =>
    rows.length
      ? rows
          .slice(0, 6)
          .map(x => `<div class="summary-line"><span>${esc(x.label)}</span><b>${money(x.amount)} ${unit}</b></div>`)
          .join('') + (rows.length > 6 ? `<p class="hint">และอีก ${rows.length - 6} รายการ</p>` : '')
      : '<p class="hint">ยังไม่มีรายการ</p>';
  return (
    `<div class="panel-title"><span>● สรุปช่วงหลังเกษียณ</span></div><div class="summary-inner">` +
    `<div class="summary-money"><span>ค่าใช้จ่ายหลังเกษียณต่อเดือน</span><strong>${exp === null ? '—' : money(exp)} <small>บาท/เดือน</small></strong></div>` +
    `<div class="summary-money soft"><span>ช่วงใช้เงินหลังเกษียณ</span><strong>${Number.isFinite(years) && years > 0 ? years : '—'} <small>ปี</small></strong>` +
    `<p class="hint">เกษียณอายุ ${esc(p.ret)} ปี · ใช้เงินถึงอายุ ${esc(p.end)} ปี</p></div>` +
    `<h3>รายได้หลังเกษียณ</h3>${lines(incomes, 'บาท/เดือน')}` +
    `<h3>เงินก้อนที่จะได้รับ</h3>${lines(lumps, 'บาท')}` +
    (extra ? `<p class="hint">ค่าใช้จ่ายเพิ่มเติม ${extra} รายการ</p>` : '') +
    `</div>`
  );
}

function repeatSection(kind, title, description) {
  const p = state.draft,
    isLump = kind === 'lumps',
    fromHome = p[kind].filter(x => x?.household || x?.career);
  // แถวที่สร้างจาก "สมาชิกในบ้าน" แสดงแบบอ่านอย่างเดียว แก้ได้ที่ขั้น 1
  const homeRows = fromHome.length
    ? `<p class="member-generated hint">รวม${isLump ? 'เงินก้อน' : 'รายได้'}จากสายงานหรือสมาชิกในครอบครัวแล้ว ${fromHome.length} รายการ (แก้ที่หัวข้อนั้น)</p>`
    : '';
  return (
    `<section class="sub-block rw-repeat-section"><div class="sub-head"><h4>${title}</h4><p class="hint">${description}</p></div>${homeRows}${p[kind]
      .map((x, i) => {
        if (x?.household || x?.career) return '';
        const root = kind + '.' + i;
        return `<div class="repeat-item rw-repeat-item"><div class="rw-item-heading"><b>รายการที่ ${i + 1}</b><button class="row-remove" type="button" aria-label="ลบรายการที่ ${i + 1}" data-action="remove-item" data-kind="${kind}" data-index="${i}">×</button></div>
   ${field(root + '.label', 'ชื่อรายการ', '', '', '', { type: 'text' })}
   <div class="rw-field-pair">${field(root + '.amount', 'จำนวนเงิน', isLump ? 'บาท' : 'บาท/เดือน', '', '', REQ)}${
     isLump
       ? select(root + '.type', 'ประเภทรายการ', [
           ['income', 'เงินก้อนรับเข้า'],
           ['expense', 'รายจ่ายพิเศษ']
         ])
       : ''
   }</div>
   <div class="rw-field-pair">${isLump ? field(root + '.age', 'อายุที่รับ / จ่าย', 'ปี', '', '', { step: 1, min: Number(p.cur) || 18, required: true }) : field(root + '.start', 'อายุเริ่ม', 'ปี', '', '', { step: 1, min: Number(p.cur) || 18, required: true })}${
     isLump
       ? ''
       : field(root + '.endShow', 'ถึงอายุ', 'ปี', 'นับรวมปีนี้ด้วย', '', {
           step: 1,
           min: Number(p.cur) || 18,
           required: true,
           errorKey: root + '.end',
           value: Number.isFinite(Number(x.end)) && x.end !== '' ? Number(x.end) - 1 : ''
         })
   }</div>
  </div>`;
      })
      .join('')}${addButton('เพิ่ม' + title, `data-action="add-item" data-kind="${kind}"`)}` +
    `${state.errors[kind] ? `<p class="error">${esc(state.errors[kind])}</p>` : ''}</section>`
  );
}

// ===== สมาชิกในครอบครัว (แสดงเมื่อเลือก "ทั้งครัวเรือน") =====
// ระบบแปลงเป็นรายการในขั้น 3 ให้อัตโนมัติ (RWPlanning.syncHousehold)
function householdForm(p) {
  if (p.scope !== 'household') return '';
  p.household = p.household || RWPlanning.emptyHousehold();
  const members = p.household.members,
    ret = Number(p.ret),
    end = Number(p.end),
    agesOk = Number(p.cur) > 0 && ret >= Number(p.cur) && end > ret;
  const note = m => {
    if (!agesOk || !(Number(m.amount) > 0)) return '';
    const years = m.mode === 'years' ? Number(m.years) : NaN,
      stop = m.mode === 'years' ? Math.min(end, ret + years) : end;
    if (m.mode === 'years' && !(years >= 1)) return '';
    return `<p class="member-note"><b>นับเป็นรายจ่ายหลังเกษียณ</b> ตั้งแต่คุณอายุ ${ret} ปี ${
      stop >= end ? 'จนสิ้นสุดแผน' : `ถึงอายุ ${stop - 1} ปี (${stop - ret} ปี)`
    }</p>`;
  };
  const rows = members
    .map((m, i) => {
      const k = `household.members.${i}.`;
      return (
        `<div class="repeat-item member-row"><div class="rw-item-heading"><b>สมาชิกคนที่ ${i + 1}</b>` +
        `<button type="button" class="button small danger" data-action="remove-member" data-index="${i}">ลบ</button></div>` +
        `<div class="member-grid">${field(k + 'type', 'เป็นใครของคุณ', '', '', '', { select: RWPlanning.MEMBER_TYPES })}` +
        `${field(k + 'amount', 'ส่งเงินให้ต่อเดือน', 'บาท/เดือน', '', '', REQ)}` +
        `${field(k + 'mode', 'ส่งนานเท่าไร', '', '', '', { select: [['plan', 'จนสิ้นสุดแผน'], ['years', 'ระบุจำนวนปี']] })}` +
        (m.mode === 'years'
          ? field(k + 'years', 'จำนวนปีที่ส่งเงินให้', 'ปี', 'นับตั้งแต่ปีที่เกษียณ', '', { step: 1, min: 1, required: true })
          : '') +
        `</div>${note(m)}</div>`
      );
    })
    .join('');
  return (
    `<div class="household-members"><h3>ส่งเงินให้สมาชิกในครอบครัว</h3>` +
    `<p class="hint">ถ้ามี เงินที่จะส่งให้คนในครอบครัวหลังเกษียณ เช่น ลูก หรือพ่อแม่</p>` +
    `<div class="member-block">${rows}` +
    (members.length < RWPlanning.MAX_MEMBERS
      ? `${addButton('เพิ่มสมาชิกในครอบครัว', 'data-action="add-member"')}`
      : '') +
    `</div></div>`
  );
}

function wizardProgress(labels) {
  return (
    `<nav class="plan-progress" aria-label="ความคืบหน้าการสร้างแผน"><p class="wizard-caption">ขั้นตอนที่ <b>${state.step + 1}</b> จาก ${labels.length}` +
    `</p><ol class="wizard-steps">${labels.map((label, i) => `<li class="wizard-item ${i < state.step ? 'completed' : ''}"><button type="button" class="wizard-step ${i === state.step ? 'current' : ''}" data-form-step="${i}" ${i === state.step ? 'aria-current="step"' : ''}><span class="wizard-dot" aria-hidden="true">${i < state.step ? '✓' : i + 1}</span><span class="wizard-name">${label}</span><span class="wizard-status">${i < state.step ? 'ผ่านขั้นตอนแล้ว' : i === state.step ? 'กำลังกรอก' : 'ขั้นตอนถัดไป'}</span></button></li>`).join('')}</ol>` +
    `</nav>`
  );
}

function scopeChoice(p) {
  return `<fieldset class="scope-choice full"><legend>แผนนี้วางให้ใคร</legend>${[
    ['personal', 'เฉพาะตัวฉัน', 'ใช้รายรับ ค่าใช้จ่าย และเงินออมของคุณคนเดียว'],
    ['household', 'ทั้งครัวเรือน', 'รวมสมาชิกที่ใช้รายรับและรายจ่ายร่วมกัน']
  ]
    .map(
      ([v, t, d]) =>
        `<label class="rw-mode-option"><input type="radio" name="plan-scope" data-field="scope" value="${v}" ${p.scope === v ? 'checked' : ''}><span><b>${t}</b><small>${d}</small></span></label>`
    )
    .join('')}</fieldset>`;
}

function ageTimeline(p) {
  const c = Number(p.cur),
    r = Number(p.ret),
    e = Number(p.end);
  if (!(c > 0 && r >= c && e > r))
    return '<p class="age-timeline hint">กรอกอายุทั้ง 3 ช่องเพื่อดูช่วงเวลาของแผน</p>';
  const w = r - c,
    s = e - r,
    t = e - c;
  return (
    `<div class="age-timeline"><div class="age-bar"><i class="work" style="width:${((w / t) * 100).toFixed(1)}%">` +
    `</i><i class="retire" style="width:${((s / t) * 100).toFixed(1)}%"></i></div>` +
    `<p>เก็บเงินอีก <b>${w} ปี</b> · ใช้เงินหลังเกษียณ <b>${s} ปี</b></p></div>`
  );
}

// ระบบนับเงินออมทุกรายการที่ผู้ใช้กรอกในแผน (ไม่มีตัวเลือกกันเงินออกแล้ว)
function includeAllSavings(p) {
  let changed = false;
  for (const x of p.assetEntries || [])
    if (!['property', 'other'].includes(x.type) && x.excludeFromRetirement) {
      x.excludeFromRetirement = false;
      x.retirementAmount = Number(x.balance) || 0;
      changed = true;
    }
  if (changed) RWPlanning.syncAssets(p);
}

function formPage() {
  RWPlanning.normalizeMode(state.draft);
  RWPlanning.enableSimpleSavings(state.draft);
  includeAllSavings(state.draft);
  RWPlanning.enableMonthly(state.draft);
  if (state.quick) return quickFormPage();
  const p = normalizeSES(state.draft),
    labels = ['เกี่ยวกับคุณ', 'เงินตอนนี้', 'หลังเกษียณ', 'สมมติฐานและตรวจ'];
  let body = '';
  if (state.step === 0)
    body =
      `<div class="grid">${field('name', 'ชื่อแผน', '', '', '', { type: 'text', full: true })}${scopeChoice(p)}<div class="age-row">${field('cur', 'อายุปัจจุบัน', 'ปี', `${PLAN.CUR_MIN}–${PLAN.CUR_MAX} ปี`, '', { step: 1, min: PLAN.CUR_MIN, max: PLAN.CUR_MAX, required: true })}${field('ret', 'อายุที่ต้องการเกษียณ', 'ปี', `${PLAN.RET_MIN}–${PLAN.RET_MAX} ปี · เกษียณแล้วใส่เท่าอายุปัจจุบัน`, '', { step: 1, min: PLAN.RET_MIN, max: PLAN.RET_MAX, required: true })}${field('end', 'อายุที่คาดว่าจะใช้เงินหลังเกษียณถึง', 'ปี', `${PLAN.END_MIN}–${PLAN.END_MAX} ปี`, '', { step: 1, min: PLAN.END_MIN, max: PLAN.END_MAX, required: true })}</div>` +
      `<div id="age-timeline-wrap">${ageTimeline(p)}</div></div>` +
      `<section class="rw-flow-card career-step1">${careerPicker(p)}</section>`;
  if (state.step === 1) body = moneyTodayForm();
  if (state.step === 2) body = retirementGoalForm();
  if (state.step === 3) body = assumptionsForm();
  body = body.replace(/^<h2>[^<]*<\/h2>/, '');
  if (state.step === 3)
    body =
      `<section class="rw-flow-card rw-review-before-save"><div class="review-head">` +
      `<h2>ตรวจข้อมูลทั้งแผน</h2><div class="review-edit"><button type="button" class="button small" data-form-step="0">แก้ขั้น 1</button>` +
      `<button type="button" class="button small" data-form-step="1">แก้ขั้น 2</button>` +
      `<button type="button" class="button small" data-form-step="2">แก้ขั้น 3</button>` +
      `</div></div><div class="table-wrap"><table>${[
        ['อายุปัจจุบัน → เกษียณ → เงินพอใช้ถึง', `${p.cur} → ${p.ret} → ${p.end} ปี`],
        ['สายงาน', careerName(p)],
        ...(RWPlanning.isNumber(p.saveStart) ? [['เริ่มออมเมื่ออายุ', p.saveStart + ' ปี']] : []),
        ...(p.scope === 'household'
          ? [
              [
                'สมาชิกในครอบครัว',
                p.household?.members?.length
                  ? `${p.household.members.length} คน (ส่งเงินให้หลังเกษียณ)`
                  : 'ไม่ได้ระบุ (ใช้ยอดรวมทั้งบ้าน)'
              ]
            ]
          : []),
        ['เงินออมปัจจุบัน', money(p.sav) + ' บาท'],
        ['เงินออม / นายจ้างสมทบต่อเดือน', money(p.mon) + ' / ' + money(p.employer) + ' บาท'],
        ['ค่าใช้จ่ายหลังเกษียณต่อเดือน', money(p.exp) + ' บาท/เดือน' + (p.expBasis === 'retire' ? ' (ไม่ปรับตามเงินเฟ้อถึงวันเกษียณ)' : ' (ปรับตามเงินเฟ้อถึงวันเกษียณ)')],
        ['เงินออมเพิ่มขึ้นต่อปี', fmt(p.step, 1) + '%'],
        ['เงินเดือนหลังเกษียณ', p.incomes.length + ' รายการ'],
        ['ค่าใช้จ่ายพิเศษเฉพาะช่วงอายุ', p.expenses.length + ' รายการ'],
        ['เงินก้อนตอนเกษียณ (รับ / จ่าย)', p.lumps.length + ' รายการ']
      ]
        .map(([a, b]) => `<tr><td>${a}</td><td>${esc(b)}</td></tr>`)
        .join('')}</table>` +
      `</div><p class="hint">คำนวณจากเงินออมปัจจุบัน เงินออมต่อเดือน เงินเดือนหลังเกษียณ และค่าใช้จ่ายที่ปรับตามเงินเฟ้อ</p>` +
      `</section>` +
      body;
  const html =
    (state.edit
      ? ''
      : `<div class="sample-toolbar"><button type="button" class="button small" data-action="sample">กรอกข้อมูลตัวอย่างสมมติ</button>${state.sampleBackup ? '<button type="button" class="button small" data-action="undo-sample">คืนค่าก่อนกรอกตัวอย่าง</button>' : ''}</div>`) +
    `${wizardProgress(labels)}<div class="form-layout"><form class="form-card" id="plan-form" novalidate>${ERROR_SLOT}<div class="form-intro ${state.step >= 2 ? 'rw-compact-intro' : ''}">` +
    `<h1>${['เกี่ยวกับคุณ', 'เงินของคุณตอนนี้', 'หลังเกษียณ', 'สมมติฐานและตรวจแผน'][state.step]}</h1>` +
    `<p class="hint">${['อายุ สายงาน และช่วงเวลาที่ต้องการวางแผน', 'เงินเข้า-ออกต่อเดือน และสิ่งที่มีอยู่ตอนนี้', 'ค่าใช้จ่ายที่ต้องใช้ และเงินที่จะได้รับหลังเกษียณ', 'ทบทวนข้อมูลทั้งแผน แล้วกดคำนวณ'][state.step]}</p>` +
    (state.step < 3
      ? `<p class="req-legend">${REQUIRED_MARK} ช่องที่ต้องกรอก</p>`
      : '') +
    `</div><div class="form-body ${state.step >= 2 ? 'rw-guided-form' : ''}">${body}</div>` +
    `<div class="actions"><button class="button" type="button" data-action="${state.step ? 'back' : 'cancel'}">${state.step ? 'ย้อนกลับ' : 'กลับไปแผนของฉัน'}</button>` +
    `<button class="button primary" type="submit">${state.step === 3 ? 'คำนวณและบันทึกแผน' : 'ถัดไป'}</button>` +
    `</div></form><aside class="form-summary" id="form-summary" aria-label="สรุปข้อมูลแผน">${formSummary()}</aside>` +
    `</div>`;
  return html.replace(ERROR_SLOT, errorSummary(html));
}

function autoDebtRule(p) {
  const f = p.finance || {};
  f.autoDebt = !empty(f.debtEndAge) && Number(f.debtPayment) > 0;
}

// ทุกยอดที่ผู้ใช้กรอกเป็นราคาวันนี้ และปรับตามอัตราเงินเฟ้อของแผน (ขั้น 4) ทุกปี
// ไม่มีตัวเลือกฐานเงินให้เลือกแล้ว รายการที่ระบบสร้างจากสายงาน/สมาชิกครอบครัวคงตามกฎของรายการนั้น
function normalizeUserRows(p) {
  for (const kind of ['incomes', 'expenses', 'lumps', 'healthPremiums'])
    for (const x of p[kind] || []) {
      if (!x || x.career || x.household) continue;
      x.basis = 'today';
      if (kind !== 'lumps') x.index = true;
    }
  p.leftToday = true;
  return p;
}

// ช่องจำนวนปีของสายงานที่ยังว่าง: ใส่ค่าประมาณให้ โดยสมมติว่าเริ่มทำงานอายุ 22 ปีและส่งต่อเนื่องจนเกษียณ
// ผู้ใช้ที่ยังไม่แน่ใจจึงไม่ต้องเดาเอง (เดิมผู้ใช้มักกรอก 0 เพราะไม่รู้จะใส่อะไร)
const DEFAULT_WORK_START = 22;
function careerDefaults(p) {
  const c = RWCareer.careerOf(p),
    ret = Number(p.ret);
  if (!Number.isInteger(ret)) return p;
  const years = Math.min(50, Math.max(0, ret - DEFAULT_WORK_START));
  const blankYears = v => v === '' || v === null || v === undefined;
  if (c.path === 'private' && blankYears(c.sso.years)) c.sso.years = years;
  if ((c.path === 'gov_gpf' || c.path === 'gov_old') && blankYears(c.gov.years)) c.gov.years = years;
  return p;
}

function readInputs() {
  document.querySelectorAll('[data-field]').forEach(el => {
    if (el.type === 'radio' && !el.checked) return;
    if (el.readOnly && el.dataset.field === 'retirementExpenseBase') return;
    let value = inputValue(el);
    if (
      (el.type === 'number' || el.classList.contains('money-input')) &&
      el.dataset.field.startsWith('finance.') &&
      value === ''
    )
      value = null;
    set(state.draft, el.dataset.field, value);
  });
  syncPhysicalRows(state.draft);
  RWPlanning.syncAssets(state.draft);
  RWPlanning.syncMonthly(state.draft);
  syncRetirementExpense(state.draft);
  autoDebtRule(state.draft);
  syncEndShow(state.draft);
  RWPlanning.syncHousehold(state.draft);
  careerDefaults(state.draft);
  RWCareer.syncCareer(state.draft);
  normalizeUserRows(state.draft);
}

// ช่อง "ถึงอายุ" นับรวม แต่สูตรเก็บอายุสิ้นสุดแบบไม่นับรวม จึงบวก 1 ตอนอ่านค่า
function syncEndShow(p) {
  for (const kind of ['incomes', 'expenses', 'healthPremiums'])
    for (const x of p[kind] || []) {
      if (!x || !('endShow' in x)) continue;
      const v = x.endShow;
      // พิมพ์ "ถึงอายุ" เท่ากับอายุสิ้นสุดแผน = จ่ายจนสิ้นสุดแผน
      x.end =
        v === '' || v === null || !RWPlanning.isNumber(v)
          ? v
          : Number(v) === Number(p.end)
            ? Number(p.end)
            : Number(v) + 1;
      delete x.endShow;
    }
}

// ช่องที่ไม่กระทบสูตร (ชื่อรายการ, นายจ้างสมทบ, เงินคงเหลือเป้าหมาย, ค่าธรรมเนียม, มูลค่าบ้าน/รถ)
// ถ้าเว้นว่าง ให้ใช้ค่าเริ่มต้นแทน จึงไม่ต้องบังคับกรอก
function fillOptionalBlanks(p) {
  const blank = v => v === '' || v === null || v === undefined || String(v).trim() === '';
  for (const k of ['employer', 'left', 'fee', 'step']) if (k in p && blank(p[k])) p[k] = 0;
  if (blank(p.name)) p.name = Number(p.ret) > 0 ? `แผนเกษียณอายุ ${p.ret} ปี` : 'แผนเกษียณ';
  const named = (list, nameOf) => {
    if (!Array.isArray(list)) return;
    const used = new Set(list.map(x => String(x?.label || '').trim()).filter(Boolean));
    list.forEach((x, i) => {
      if (!x || typeof x !== 'object' || !blank(x.label)) return;
      let name = nameOf(x, i),
        n = 2;
      while (used.has(name)) name = `${nameOf(x, i)} (${n++})`;
      x.label = name;
      used.add(name);
    });
  };
  const assetType = { cash: 'เงินสด', deposit: 'เงินฝากธนาคาร', investment: 'เงินออมอื่น', provident: 'กองทุนสำรองเลี้ยงชีพ' };
  named(p.assetEntries, x =>
    ['property', 'other'].includes(x.type) ? propertyType(x.propertyKind)?.label || 'ทรัพย์สิน' : assetType[x.type] || 'เงินออม'
  );
  named(p.physicalAssetEntries, x => propertyType(x.propertyKind)?.label || 'ทรัพย์สิน');
  named(p.monthlyItems, x => categoryLabel(x));
  named(p.incomes, (x, i) => `รายได้หลังเกษียณ ${i + 1}`);
  named(p.expenses, (x, i) => `รายจ่ายเพิ่ม ${i + 1}`);
  named(p.lumps, (x, i) => `เงินก้อน ${i + 1}`);
  for (const x of [...(p.assetEntries || []), ...(p.physicalAssetEntries || [])])
    if (x && (x.type === 'property' || x.type === 'other' || x.propertyKind) && blank(x.balance)) x.balance = 0;
  for (const x of p.monthlyItems || [])
    if (x?.category === 'custom' && blank(x.customCategory)) x.customCategory = 'อื่น ๆ';
  return p;
}

// รายรับต่อเดือนเป็นช่องบังคับ (ไม่มีรายรับใส่ 0) ใช้เทียบว่าค่าใช้จ่ายและเงินออมเกินรายรับหรือไม่
function incomeError(p) {
  const v = p.finance?.income;
  if (v === '' || v === null || v === undefined || String(v).trim() === '')
    return { 'finance.income': 'กรุณากรอกรายรับต่อเดือน (ไม่มีรายรับใส่ 0)' };
  return {};
}

// เงินสมทบจากนายจ้าง/รัฐ: บังคับเมื่อมี PVD หรือเป็นสมาชิก กบข. (ไม่มีใส่ 0)
function employerError(p) {
  const c = RWCareer.careerOf(p),
    need = (c.path === 'private' && c.pvd === true) || c.path === 'gov_gpf',
    v = p.employer;
  if (need && (v === '' || v === null || v === undefined || String(v).trim() === ''))
    return { employer: 'กรุณากรอกเงินสมทบต่อเดือน (ไม่มีใส่ 0)' };
  return {};
}

function checkStep(step) {
  fillOptionalBlanks(state.draft);
  RWPlanning.syncHousehold(state.draft);
  RWCareer.syncCareer(state.draft);
  // สายงานต้องเลือกในขั้น 1 (ช่องของนักศึกษาตรวจในขั้น 1 ด้วย) ช่องอื่นของสายงานตรวจในขั้น 3
  const career = RWCareer.careerErrors(state.draft),
    pick = keep => Object.fromEntries(Object.entries(career).filter(([k]) => keep(k.startsWith('career.student.'))));
  if (step === 0 && !RWCareer.careerOf(state.draft).path)
    career['career.path'] = 'กรุณาเลือกสายงาน ถ้ายังเรียนอยู่หรือไม่มีสวัสดิการเกษียณ มีตัวเลือกให้เลือก';
  state.errors = {
    ...(step === 0 ? RWPlanning.householdErrors(state.draft) : {}),
    ...(step === 0 ? pick(student => student) : {}),
    ...(step === 0 && career['career.path'] ? { 'career.path': career['career.path'] } : {}),
    ...(step === 2 ? pick(student => !student) : {}),
    ...(step === 1 ? incomeError(state.draft) : {}),
    ...(step === 1 ? employerError(state.draft) : {}),
    ...Finance.validate(state.draft, step),
    // มูลค่าบ้าน รถ ที่ดิน ไม่เข้าสูตรแล้ว จึงไม่ตรวจ
  };
  return !Object.keys(state.errors).length;
}

function focusError(key = Object.keys(state.errors)[0]) {
  if (key === 'exp' && document.querySelector('[data-field="retirementExpenseBase"]'))
    key = 'retirementExpenseBase';
  let el = key ? document.getElementById('f_' + key.replaceAll('.', '_')) : null;
  if (!el && state.draft.assetEntryMode === 'items' && (key === 'sav' || key === 'assetEntries'))
    el = $('#asset-ledger');
  if (!el && key === 'monthlyItems') el = $('#monthly-list');
  if (!el && key) el = document.querySelector(`[data-error-for="${key}"] input, [data-error-for="${key}"] select`);
  if (!el) el = document.querySelector('input[aria-invalid="true"], select[aria-invalid="true"]');
  if (!el) el = $('#error-summary');
  if (el) {
    let parent = el.parentElement;
    while (parent) {
      if (parent.tagName === 'DETAILS') parent.open = true;
      parent = parent.parentElement;
    }
    el.focus();
    el.scrollIntoView({ block: 'center', behavior: 'auto' });
  }
}

function saveDraft() {
  readInputs();
  fillOptionalBlanks(state.draft);
  for (let i = 0; i < 4; i++) {
    if (!checkStep(i)) {
      state.step = i;
      render();
      focusError();
      return;
    }
  }
  storePlan();
}

// บันทึกแผนจากฟอร์ม: แก้แผนเดิม = เพิ่มเวอร์ชัน · แผนใหม่ = เพิ่มในรายการ (ไม่เกิน 10 แผน)
function storePlan() {
  state.draft.name = state.draft.name.trim() || 'แผนของฉัน';
  const inp = Finance.migrate(state.draft);
  let pl = state.plans.find(x => x.id === state.edit);
  if (pl) {
    pl.name = inp.name;
    addVersion(pl, inp);
  } else {
    if (!canAddPlans()) return notice(planLimitText(), 'error');
    pl = { id: uid(), name: inp.name, versions: [{ v: 1, at: Date.now(), inp }] };
    state.plans.push(pl);
  }
  state.active = pl.id;
  state.version = null;
  state.lever = null;
  persist();
  go('results');
}

function samplePlan() {
  if (!canAddPlans()) return notice(planLimitText(), 'error');
  if (!state.sampleBackup)
    state.sampleBackup = { draft: clone(state.draft), edit: state.edit, step: state.step };
  const p = Finance.defaults();
  p.step = 2; // เหมือนแผนใหม่: เงินออมเพิ่มขึ้นปีละ 2%
  Object.assign(p, {
    name: 'ตัวอย่างสมมติ · แผนครัวเรือน',
    cur: 35,
    ret: 60,
    end: 90,
    sav: 500000,
    mon: 7000,
    employer: 1500,
    exp: 23000
  });
  Object.assign(p.finance, {
    bankDeposits: 210000,
    cashDeposits: 220000,
    cashExpense: 27000,
    assets: 3500000,
    debts: 900000,
    income: 55000,
    debtPayment: 8000,
    debtEndAge: 55,
    obligations: 2000,
    actualSaving: 7000,
    saved: 'yes',
    borrowed: 'yes',
    savingMonths: 10,
    incomeIrregular: 'no'
  });
  // ตัวอย่างเป็นพนักงานบริษัท: บำนาญประกันสังคม ค่าชดเชยเกษียณ และ PVD ระบบคิดให้จากสายงาน
  p.career = {
    ...RWCareer.emptyCareer(),
    path: 'private',
    sso: { years: 25, wage: '' },
    pvd: true,
    sev: { salary: 40000, years: 20 }
  };
  p.incomes = [];
  p.expenses = [
    {
      label: 'ค่าผู้ดูแลเพิ่มเติม (สมมติ)',
      amount: 8000,
      start: 80,
      end: 90,
      basis: 'today',
      index: true
    }
  ];
  p.assetEntryMode = 'items';
  p.assetInventoryComplete = true;
  p.assetEntries = [
    { label: 'เงินฝากตัวอย่าง', type: 'deposit', balance: 220000, retirementAmount: 100000 },
    {
      label: 'เงินออมเพิ่มเติมตัวอย่าง',
      type: 'investment',
      balance: 400000,
      retirementAmount: 400000
    },
    { label: 'บ้านตัวอย่าง', type: 'property', balance: 2800000, retirementAmount: 0 }
  ];
  RWPlanning.syncAssets(p);
  RWPlanning.enableInvestment(p);
  RWPlanning.enableSimpleSavings(p);
  RWPlanning.enableMonthly(p);
  p.monthlyItems[0].label = 'ค่าใช้จ่ายประจำ';
  p.monthlyItems[1].label = 'ส่งให้ครอบครัว';
  p.monthlyItems[2].label = 'ผ่อนบ้าน';
  RWCareer.syncCareer(p);
  state.quick = false;
  state.draft = p;
  state.edit = null;
  state.step = 0;
  state.errors = {};
  go('form');
  notice('ข้อมูลตัวอย่างสำหรับทดลอง แก้ให้ตรงกับตนเองก่อนใช้ (ยังไม่บันทึกจนกว่าจะกดคำนวณ)');
}

function monthlyBudget(p) {
  const b = Finance.budget(p);
  return b.known && b.remaining < 0
    ? `<div class="notice error"><b>รายการรวมเกินรายรับ ${money(-b.remaining)} บาท</b>` +
        `<p>รายรับ ${money(p.finance.income)} บาท / รายการรวม ${money(Number(p.finance.income) - b.remaining)} บาท รวมเงินออมและค่างวดแล้ว</p>` +
        `</div>`
    : '';
}

// แสดงช่องหนี้เมื่อผู้ใช้กดเพิ่ม มีค่างวดในรายการรายเดือน หรือเคยกรอกไว้แล้ว
function hasDebt(f) {
  return state.debtOpen || Number(f.debtPayment) > 0 || !empty(f.debts) || !empty(f.debtEndAge) ||
    !!(state.errors['finance.debts'] || state.errors['finance.debtEndAge']);
}

function debtSummaryForm() {
  const f = state.draft.finance;
  const head = `<div class="section-title"><div><h3>หนี้ที่ยังผ่อนอยู่</h3><p class="hint">ถ้ามี</p></div></div>`;
  if (!hasDebt(f))
    return `<section class="debt-card form-section">${head}${addButton('เพิ่มหนี้ที่ยังผ่อนอยู่', 'data-action="add-debt"')}</section>`;
  return (
    `<section class="debt-card form-section">${head}` +
    `<div class="debt-entry"><div class="grid">${field('finance.debts', 'หนี้สินคงเหลือทั้งหมด', 'บาท', 'ยอดหนี้ที่ยังเหลือ ไม่ใช่ค่างวด')}<div id="debt-end-field">${field('finance.debtEndAge', 'คาดว่าจะผ่อนหมดเมื่ออายุ', 'ปี', '', '', { step: 1, min: Number(state.draft.cur) || 18 })}</div></div>` +
    `<button type="button" class="row-remove" aria-label="ลบข้อมูลหนี้" data-action="remove-debt">×</button></div>` +
    `<p class="hint" id="debt-preview">${debtSnapshot(f)}</p>` +
    `</section>`
  );
}

function debtSnapshot(f) {
  return Number(f.debtPayment) > 0
    ? `ค่างวดรวม ${money(f.debtPayment)} บาท/เดือน (จากรายการผ่อนหนี้ในจัดสรรเงินรายเดือน)`
    : 'ใส่ค่างวดต่อเดือนเป็นรายการ "ผ่อนหนี้ / ค่างวด" ในจัดสรรเงินรายเดือน';
}

// เปลี่ยนขั้นแล้วเลื่อนไปที่แถบขั้นตอน ไม่ต้องเลื่อนผ่านส่วนหัวของเว็บทุกครั้ง
function scrollToForm() {
  const target = document.querySelector('.plan-progress') || document.querySelector('.quick-form');
  if (!target) return window.scrollTo(0, 0);
  const bar = document.querySelector('.sidebar'),
    sticky = bar && getComputedStyle(bar).position === 'sticky' ? bar.offsetHeight : 0;
  window.scrollTo(0, Math.max(0, target.getBoundingClientRect().top + window.scrollY - sticky - 12));
}

// ===== สร้างแผนเกษียณแบบเบื้องต้น: ตอบ 6 ข้อ ค่าอื่นระบบกำหนดให้ =====
const QUICK_NAME = 'แผนเกษียณแบบเบื้องต้น';
const QUICK_RETIRE_AGE = 60;
const QUICK_END_AGE = 90;

function quickPlan() {
  const p = blankPlan();
  Object.assign(p, { quick: true, scope: 'personal', name: QUICK_NAME, ret: QUICK_RETIRE_AGE, end: QUICK_END_AGE, quickRetireExpense: '' });
  // สวัสดิการ: นับเฉพาะเบี้ยยังชีพผู้สูงอายุ เพื่อให้ผลไม่สูงเกินจริง
  p.career = { ...RWCareer.emptyCareer(), path: 'none' };
  p.assetEntries = [
    { label: 'เงินออม', type: 'deposit', balance: '', retirementAmount: 0, excludeFromRetirement: false }
  ];
  p.monthlyItems = [
    { label: 'ค่าใช้จ่ายประจำ', kind: 'expense', category: 'general', amount: '' },
    { label: 'ออมเพื่อเกษียณ', kind: 'retirement', category: 'retirement', amount: '' }
  ];
  return p;
}

function newQuickPlan() {
  if (!canAddPlans()) return notice(planLimitText(), 'error');
  state.draft = quickPlan();
  state.quick = true;
  state.sampleBackup = null;
  state.edit = null;
  state.step = 0;
  state.errors = {};
  go('form');
}

// อายุเกินอายุเกษียณที่กำหนด ถือว่าเกษียณแล้ว · ค่าใช้จ่ายหลังเกษียณเท่าค่าใช้จ่ายตอนนี้ (ราคาวันนี้)
function applyQuickDefaults(p) {
  const cur = Number(p.cur),
    okAge = RWPlanning.isNumber(p.cur) && Number.isInteger(cur) && cur >= 1 && cur <= 99;
  p.ret = okAge ? Math.max(QUICK_RETIRE_AGE, cur) : QUICK_RETIRE_AGE;
  p.end = okAge ? Math.min(100, Math.max(QUICK_END_AGE, p.ret + 1)) : QUICK_END_AGE;
  // ค่าใช้จ่ายหลังเกษียณต่อเดือน: ผู้ใช้กรอกเอง (ราคาวันนี้) ระบบปรับตามเงินเฟ้อถึงวันเกษียณ
  const v = p.quickRetireExpense;
  p.exp = RWPlanning.isNumber(v) && String(v).trim() !== '' ? Number(v) : v === undefined ? (RWPlanning.summarizeMonthly(p).valid ? RWPlanning.summarizeMonthly(p).expense : '') : v;
  p.retirementExpenseBase = p.exp;
  p.includeCurrentExpense = false;
  return p;
}

function quickDefaultsList(p) {
  const investment = p.planMode !== 'inflation_only';
  return (
    `<ul class="quick-defaults-list">` +
    `<li>อายุเกษียณ ${esc(p.ret || QUICK_RETIRE_AGE)} ปี${Number(p.cur) > QUICK_RETIRE_AGE ? ' (อายุเกิน 60 ปี จึงนับว่าเกษียณแล้ว)' : ''}</li>` +
    `<li>อายุที่คาดว่าจะใช้เงินหลังเกษียณถึง ${esc(p.end || QUICK_END_AGE)} ปี</li>` +
    `<li>ค่าใช้จ่ายหลังเกษียณที่กรอก ปรับตามอัตราเงินเฟ้อถึงวันเกษียณ</li>` +
    `<li>อัตราเงินเฟ้อ ${fmt(p.inf, 1)}% ต่อปี</li>` +
    `<li>เงินออมต่อเดือนเพิ่มขึ้นปีละ ${fmt(p.step, 1)}%</li>` +
    `<li>${investment ? `ผลตอบแทนก่อนเกษียณ ${fmt(p.rPre, 1)}% · หลังเกษียณ ${fmt(p.rPost, 1)}% ต่อปี` : 'ไม่คิดผลตอบแทน'}</li>` +
    `<li>สวัสดิการเกษียณ: นับเฉพาะเบี้ยยังชีพผู้สูงอายุ</li>` +
    `<li>แผนส่วนบุคคล ไม่รวมสมาชิกในครอบครัว</li>` +
    `</ul>`
  );
}

function quickFormPage() {
  const p = state.draft;
  const fields =
    field('cur', 'อายุปัจจุบัน', 'ปี', `${PLAN.CUR_MIN}–${PLAN.CUR_MAX} ปี`, '', { step: 1, min: PLAN.CUR_MIN, max: PLAN.CUR_MAX, required: true }) +
    field('finance.income', 'รายรับต่อเดือน', 'บาท/เดือน', 'ไม่มีรายรับใส่ 0', '', REQ) +
    field('monthlyItems.0.amount', 'ค่าใช้จ่ายต่อเดือนตอนนี้', 'บาท/เดือน', 'ค่ากิน ค่าบ้าน ค่าเดินทาง และของใช้ทั่วไป', '', REQ) +
    field('quickRetireExpense', 'ค่าใช้จ่ายหลังเกษียณต่อเดือน', 'บาท/เดือน', '', '', REQ) +
    field('assetEntries.0.balance', 'เงินออมปัจจุบัน', 'บาท', 'เงินฝากและเงินลงทุนที่จะใช้หลังเกษียณ ไม่มีใส่ 0', '', REQ) +
    field('monthlyItems.1.amount', 'เงินออมต่อเดือน', 'บาท/เดือน', 'ยอดที่ออมเพื่อเกษียณทุกเดือน ไม่มีใส่ 0', '', REQ);
  const html =
    `<section class="quick-form"><div class="form-intro">` +
    `<h1>ตอบ 6 ข้อ ดูระดับความพร้อมได้ทันที</h1>` +
    `<p class="hint">ค่าอื่นระบบกำหนดให้ เมื่อดูผลแล้ว สร้างแผนเกษียณแบบละเอียดต่อจากข้อมูลนี้ได้</p>` +
    `<p class="req-legend">${REQUIRED_MARK} ช่องที่ต้องกรอก</p></div>` +
    `<form class="form-card" id="quick-form" novalidate>${ERROR_SLOT}<div class="grid quick-grid">${fields}</div>` +
    `<details class="rw-support-details quick-defaults"><summary>ค่าที่ระบบกำหนดให้ในการประเมินเบื้องต้น</summary>${quickDefaultsList(applyQuickDefaults(clone(p)))}</details>` +
    `<div class="actions"><button class="button" type="button" data-action="cancel">กลับไปแผนของฉัน</button>` +
    `<button class="button primary" type="submit">คำนวณและบันทึกแผน</button></div></form></section>`;
  return html.replace(ERROR_SLOT, errorSummary(html));
}

function saveQuick() {
  readInputs();
  const p = applyQuickDefaults(state.draft);
  fillOptionalBlanks(p);
  RWCareer.syncCareer(p);
  const errors = Finance.validate(p);
  // ช่องที่ผู้ใช้ไม่เห็นในแบบเบื้องต้น แปลงข้อความไปไว้ที่ช่องที่เกี่ยวข้อง
  if (errors.mon) {
    if (Number(p.ret) === Number(p.cur) && !errors['monthlyItems.1.amount'])
      errors['monthlyItems.1.amount'] = 'อายุตั้งแต่ 60 ปีขึ้นไป ระบบนับว่าเกษียณแล้ว จึงไม่มีงวดออม กรุณาใส่ 0';
    else errors['monthlyItems.1.amount'] ||= errors.mon;
    delete errors.mon;
  }
  Object.assign(errors, incomeError(p));
  if (errors.exp) {
    errors.quickRetireExpense ||= errors.exp;
    delete errors.exp;
  }
  if (errors.sav && errors['assetEntries.0.balance']) delete errors.sav;
  state.errors = errors;
  if (Object.keys(errors).length) {
    render();
    focusError();
    return;
  }
  storePlan();
}
