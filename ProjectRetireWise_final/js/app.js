// ส่วนกลางของแอป: ตัวช่วยจัดรูปแบบ, สถานะแอป (state), บันทึกแผนในเบราว์เซอร์, เมนู และการสลับหน้า
'use strict';

const Finance = RWFinance,
  $ = s => document.querySelector(s),
  esc = x =>
    String(x ?? '').replace(
      /[&<>"']/g,
      c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
    );

const fmt = (x, d = 0) => {
  if (!Number.isFinite(Number(x))) return '—';
  // ปัดค่าเล็กมากให้เป็น 0 จะได้ไม่แสดง "-0"
  const n = Math.abs(Number(x)) < 0.5 / 10 ** d ? 0 : Number(x);
  return n.toLocaleString('th-TH', { maximumFractionDigits: d });
};

// ช่องจำนวนเงินแสดงจุลภาค เช่น 1,500 แต่เก็บค่าในแผนเป็นตัวเลขล้วน (1500)
const moneyText = v => {
  if (v === '' || v === null || v === undefined) return '';
  const t = String(v).trim();
  if (!/^\d*(\.\d*)?$/.test(t) || t === '') return String(v);
  const [whole, part] = t.split('.');
  return whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (part !== undefined ? '.' + part : '');
};

// อ่านค่าจากช่องกรอก: ช่องจำนวนเงินตัดจุลภาคออกก่อนเก็บ
const inputValue = el =>
  el.type === 'checkbox'
    ? el.checked
    : el.classList?.contains('money-input')
      ? el.value.replace(/,/g, '').trim()
      : el.value;

const money = x => fmt(x),
  clone = x => JSON.parse(JSON.stringify(x)),
  empty = x => x === null || x === '' || x === undefined;

const get = (obj, path) => path.split('.').reduce((o, k) => o?.[k], obj);

const set = (obj, path, value) => {
  const parts = path.split('.');
  let p = obj;
  for (const k of parts.slice(0, -1)) p = p[k];
  p[parts.at(-1)] = value;
};

const uid = () => Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);

// รายชื่อหน้าในระบบ เรียงตามเลขหน้า [id ในลิงก์ #, ชื่อหน้า, ไอคอนเมนู]
// หน้า 1 = pages/page1-plans.js, หน้า 2 = pages/page2-form.js, ... ตามลำดับ
const ROUTES = [
  ['plans', 'แผนของฉัน', '<path d="M3 10l9-7 9 7v11H3z"/>'],
  ['form', 'สร้าง / แก้ไขแผน', '<path d="M12 4v16M4 12h16"/>'],
  ['results', 'ผลและทางเลือก', '<path d="M3 3v18h18M7 15l4-6 4 3 6-7"/>'],
  ['compare', 'เปรียบเทียบแผน', '<path d="M7 3v18M17 3v18M3 8h8M13 16h8"/>'],
  [
    'method',
    'สูตรและแหล่งอ้างอิง',
    '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/>'
  ]
];

function normalizeSES(p) {
  if (!p.ses || typeof p.ses !== 'object' || Array.isArray(p.ses)) p.ses = { region: 'national' };
  if (
    !['national', 'greater_bangkok', 'central', 'north', 'northeast', 'south'].includes(
      p.ses.region
    )
  )
    p.ses.region = 'national';
  return p;
}

function asAppPlan(p) {
  delete p.costInflation;
  return normalizeSES(RWPlanning.normalizeMode(p));
}

// ชื่อแผนตั้งต้น ผู้ใช้ลบแล้วพิมพ์ชื่อเองได้
const DEFAULT_PLAN_NAME = 'แผนเพื่อการเกษียณ';

function blankPlan() {
  const p = RWPlanning.enableInvestment(Finance.defaults());
  Object.assign(p, {
    name: DEFAULT_PLAN_NAME,
    // เงินออมต่อเดือนเพิ่มขึ้นปีละ 2% เท่ากับเงินเฟ้อเริ่มต้น (ผู้ใช้เปลี่ยนได้ในขั้นที่ 4)
    step: 2,
    ses: { region: 'national' },
    assetEntryMode: 'items',
    assetAllocationMode: 'include_by_default',
    assetEntries: [
      {
        label: 'เงินออม',
        type: 'deposit',
        balance: '',
        retirementAmount: 0,
        excludeFromRetirement: false
      }
    ],
    monthlyMode: 'items',
    monthlyItems: [
      { label: 'ออมเพื่อเกษียณ', kind: 'retirement', category: 'retirement', amount: '' }
    ]
  });
  return p;
}

const state = {
  page: 'plans',
  plans: [],
  active: null,
  version: null,
  draft: blankPlan(),
  step: 0,
  edit: null,
  errors: {},
  lever: null,
  compare: [],
  trash: null,
  resultTab: 'behaviour'
};

let startupNotice = '',
  startupNoticeType = '';

// ขอบเขตของระบบ (ค่าอยู่ใน js/core/planning.js)
const { MAX_PLANS, MAX_VERSIONS } = RWPlanning.LIMITS;
const STORAGE_KEY = 'rw.plans.budget.v1',
  BACKUP_KEY = 'rw.plans.backup';

// ถ้าอ่านข้อมูลเดิมไม่ได้ จะเก็บสำเนาดิบไว้ก่อนเสมอ ไม่ให้การบันทึกครั้งถัดไปเขียนทับจนข้อมูลหาย
let rawBackup = null,
  storageLocked = false;

function keepRawBackup(raw) {
  rawBackup = raw;
  try {
    localStorage.setItem(BACKUP_KEY, raw);
  } catch (_) {
    // เก็บสำรองในเบราว์เซอร์ไม่ได้ (พื้นที่เต็ม) จึงห้ามบันทึกทับข้อมูลเดิมจนกว่าผู้ใช้จะดาวน์โหลดสำเนา
    storageLocked = true;
  }
}

function persist() {
  if (storageLocked) {
    notice(
      'ยังไม่ได้บันทึก เพื่อไม่ให้เขียนทับข้อมูลเดิมที่อ่านไม่ได้ กรุณาดาวน์โหลดสำเนาข้อมูลเดิมก่อน',
      'error',
      '<button class="button small" data-action="download-raw-backup">ดาวน์โหลดสำเนาข้อมูลเดิม</button>'
    );
    return false;
  }
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.plans));
    return true;
  } catch (_) {
    notice('เบราว์เซอร์บันทึกไม่สำเร็จ กรุณาสำรอง JSON ก่อนปิดหน้านี้', 'error');
    return false;
  }
}

const isObject = x => x && typeof x === 'object' && !Array.isArray(x);

// แปลงข้อมูลแผนจาก localStorage หรือไฟล์นำเข้า
// แผนที่ข้อมูลเสียจะถูกข้าม (นับใน skipped) ไม่ทำให้แผนอื่นหายไปด้วย
function parsePlans(input) {
  const list = Array.isArray(input) ? input : input?.plans;
  if (!Array.isArray(list)) throw Error('ไฟล์ต้องเป็นรายการแผน');
  if (list.length > 100) throw Error('ไฟล์มีแผนมากเกินไป');
  const plans = [];
  let skipped = 0;
  for (const x of list) {
    try {
      if (!isObject(x) || !Array.isArray(x.versions)) throw Error('bad plan');
      const versions = [];
      for (const v of x.versions.filter(isObject).slice(-MAX_VERSIONS)) {
        try {
          versions.push({
            v: Number.isInteger(v.v) && v.v > (versions.at(-1)?.v ?? 0) ? v.v : versions.length + 1,
            at: Number.isFinite(Number(v.at)) ? Number(v.at) : Date.now(),
            inp: asAppPlan(Finance.migrate(v.inp))
          });
        } catch (_) {
          // ข้ามเฉพาะเวอร์ชันที่เสีย
        }
      }
      if (!versions.length) throw Error('no version');
      // ตรวจและคำนวณเวอร์ชันล่าสุดก่อนรับ แผนรุ่นเก่าที่ไม่ผ่านเงื่อนไขของระบบรุ่นนี้ หรือสูตรคำนวณไม่ได้ จะถูกข้าม
      const inp = clone(versions.at(-1).inp);
      if (Object.keys(Finance.validate(inp)).length) throw Error('invalid plan');
      Finance.calculate(inp);
      plans.push({
        id: typeof x.id === 'string' && /^[\w-]{1,40}$/.test(x.id) ? x.id : uid(),
        name: String(x.name || 'แผนของฉัน').slice(0, 100),
        versions
      });
    } catch (_) {
      skipped++;
    }
  }
  return { plans, skipped };
}

try {
  const current = localStorage.getItem(STORAGE_KEY),
    old =
      localStorage.getItem('rw.plans.inflation.v1') ||
      localStorage.getItem('rw.plans.v2') ||
      localStorage.getItem('rw.plans');
  const raw = current || old;
  if (raw) {
    let result;
    try {
      result = parsePlans(JSON.parse(raw));
    } catch (_) {
      keepRawBackup(raw);
      throw Error('unreadable');
    }
    state.plans = result.plans;
    if (result.skipped) {
      // นำแผนที่ใช้ไม่ได้ออกจากรายการและบันทึกทันที จะได้ไม่ค้างในหน้าแผนของฉัน (สำเนาข้อมูลเดิมเก็บไว้ดาวน์โหลดได้)
      keepRawBackup(raw);
      persist();
      startupNotice = `นำแผนรุ่นเก่า ${result.skipped} แผนที่ใช้กับระบบรุ่นนี้ไม่ได้ออกจากรายการแล้ว`;
      startupNoticeType = 'info';
    } else if (!current) {
      persist();
      startupNotice =
        'นำสำเนาแผนเดิมมาแล้ว โดยคงสมมติฐานผลตอบแทนของแผนไว้ กรุณาตรวจเงินออมปัจจุบัน รายรับ ค่าใช้จ่าย และสมมติฐานก่อนใช้';
    }
  }
} catch (_) {
  startupNotice =
    'อ่านข้อมูลแผนที่บันทึกไว้ไม่สำเร็จ ระบบเก็บสำเนาข้อมูลเดิมไว้แล้ว ดาวน์โหลดสำเนาได้ หรือนำเข้าไฟล์ JSON ที่สำรองไว้';
}

const canAddPlans = (n = 1) => state.plans.length + n <= MAX_PLANS;
const planLimitText = () =>
  `สร้างแผนได้สูงสุด ${MAX_PLANS} แผน (ตอนนี้มี ${state.plans.length} แผน) กรุณาลบแผนที่ไม่ใช้ก่อน`;

// เพิ่มเวอร์ชันใหม่ของแผน เก็บไม่เกิน MAX_VERSIONS (เกินจะลบเวอร์ชันเก่าที่สุด)
function addVersion(pl, inp) {
  pl.versions.push({ v: last(pl).v + 1, at: Date.now(), inp });
  if (pl.versions.length > MAX_VERSIONS) pl.versions.splice(0, pl.versions.length - MAX_VERSIONS);
}

// เปิดเว็บหลายแท็บ: เมื่ออีกแท็บบันทึกแผน ให้แท็บนี้อ่านรายการใหม่ ไม่บันทึกทับของอีกแท็บ
window.addEventListener('storage', e => {
  if (e.key !== STORAGE_KEY || e.newValue == null) return;
  try {
    state.plans = parsePlans(JSON.parse(e.newValue)).plans;
  } catch (_) {
    return;
  }
  if (state.active && !active()) state.active = null;
  state.compare = [];
  if (state.page !== 'form') render();
  notice('มีการบันทึกแผนจากแท็บอื่น ระบบอัปเดตรายการแผนให้แล้ว');
});

const last = p => p.versions.at(-1),
  active = () => state.plans.find(x => x.id === state.active),
  selectedVersion = p => p.versions.find(v => v.v === state.version) || last(p);

function notice(text, type = 'info', extra = '') {
  if ($('#notice'))
    $('#notice').innerHTML = text
      ? `<div class="notice ${esc(type)}">${esc(text)} ${extra}</div>`
      : '';
}

function nav() {
  $('#nav').innerHTML = ROUTES.map(
    ([id, label, icon]) =>
      `<a class="nav-link ${state.page === id ? 'active' : ''}" href="#${id}" ${state.page === id ? 'aria-current="page"' : ''}>` +
      `<svg viewBox="0 0 24 24" aria-hidden="true">${icon}</svg>${label}</a>`
  ).join('');
  // ชื่อแท็บเบราว์เซอร์ตามหน้า (ไม่แสดงชื่อหน้าบนหัวเว็บ)
  const route = ROUTES.find(x => x[0] === state.page);
  document.title = route ? `${route[1]} — RetireWise` : 'RetireWise';
}

function go(page) {
  if (page === 'data') page = 'method';
  if (!ROUTES.some(x => x[0] === page)) return;
  state.page = page;
  // ข้อความแจ้งเตือนของหน้าก่อนไม่ตามไปหน้าถัดไป
  notice('');
  history.replaceState(null, '', '#' + page);
  render();
  window.scrollTo(0, 0);
}

function stateLabel(c) {
  const level = RWPlanning.sufficiency(c);
  return [level.label, level.style];
}

function download(text, name, type) {
  const url = URL.createObjectURL(new Blob([text], { type })),
    a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

function render() {
  nav();
  // ยังไม่มีแผน = หน้าเริ่มต้น (สไตล์อยู่ที่ styles/start.css)
  document.body?.classList.toggle('is-start', state.page === 'plans' && !state.plans.length);
  $('#content').innerHTML = {
    plans: plansPage,
    form: formPage,
    results: resultsPage,
    compare: comparePage,
    method: methodPage
  }[state.page]();
}
