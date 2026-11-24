// คำนวณกระแสเงินสดรายเดือนของแผนเกษียณ (เงินออมสะสม เงินที่ต้องใช้ ระดับความพร้อม)
(function () {
  'use strict';
  const clone = x => JSON.parse(JSON.stringify(x));
  const Planning = typeof module !== 'undefined' ? require('./planning.js') : RWPlanning;
  const Career = typeof module !== 'undefined' ? require('./career.js') : RWCareer;
  const { AGE_MIN, AGE_MAX } = Planning.LIMITS;
  const PLAN = Planning.PLAN;
  const isObject = x => x && typeof x === 'object' && !Array.isArray(x);
  // รายการจากไฟล์นำเข้าอาจมี null หรือค่าผิดชนิดปนมา: เก็บเฉพาะแถวที่เป็น object
  const rowsOf = x => (Array.isArray(x) ? clone(x).filter(isObject) : []);
  const marketDefaults = { rPre: 0, rPost: 0 };
  const defaults = () => ({
    schemaVersion: 2,
    name: '',
    scope: 'household',
    assetEntryMode: 'manual',
    assetEntries: [],
    assetInventoryComplete: false,
    cur: '',
    ret: '',
    end: 90,
    sav: '',
    mon: '',
    employer: 0,
    exp: '',
    ...marketDefaults,
    marketCalibration: null,
    inf: 2,
    fee: 0,
    step: 0,
    left: 0,
    leftToday: true,
    household: Planning.emptyHousehold(),
    finance: {
      bankDeposits: null,
      asOf: new Date().toISOString().slice(0, 10),
      cashDeposits: null,
      cashExpense: null,
      assets: null,
      debts: null,
      income: null,
      debtPayment: null,
      debtEndAge: null,
      autoDebt: true,
      obligations: null,
      actualSaving: null,
      saved: 'unknown',
      borrowed: 'unknown',
      savingMonths: null,
      incomeIrregular: 'unknown'
    },
    incomes: [],
    expenses: [],
    lumps: [],
    healthPremiums: [],
    savingGuide: { mode: '20', amount: '' }
  });
  const optionalKeys = [
    'bankDeposits',
    'cashDeposits',
    'cashExpense',
    'assets',
    'debts',
    'income',
    'debtPayment',
    'debtEndAge',
    'obligations',
    'actualSaving',
    'savingMonths'
  ];
  // ช่องเงินรายเดือน จำกัดไม่เกิน 100 ล้านบาท (ยอดสะสมจำกัด 1 ล้านล้านบาท)
  const monthlyKeys = ['cashExpense', 'income', 'debtPayment', 'obligations', 'actualSaving'];
  function migrate(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw Error('ข้อมูลแผนไม่ถูกต้อง');
    const p = {
      ...defaults(),
      ...raw,
      finance: { ...defaults().finance, ...(isObject(raw.finance) ? raw.finance : {}) }
    };
    for (const k of ['incomes', 'expenses', 'lumps', 'healthPremiums', 'physicalAssetEntries'])
      p[k] = rowsOf(raw[k]);
    if (raw.monthlyItems !== undefined) p.monthlyItems = rowsOf(raw.monthlyItems);
    for (const k of ['household', 'career', 'ses']) if (!isObject(p[k])) delete p[k];
    if (!p.household) p.household = Planning.emptyHousehold();
    // แผนเก่าไม่มี basis และเดิมคิดเป็นยอดจริง ณ อายุเริ่ม จึงคงความหมายเดิม
    for (const x of p.healthPremiums)
      if (x && typeof x === 'object' && x.basis === undefined) x.basis = 'start';
    p.savingGuide = { mode: '20', amount: '', ...(isObject(raw.savingGuide) ? raw.savingGuide : {}) };
    if (raw.schemaVersion !== 2) {
      p.scope = 'personal';
      p.fee = 0;
      p.leftToday = false;
      if (Number(raw.pen) > 0)
        p.incomes.push({
          label: 'บำนาญจากแผนเดิม',
          amount: Number(raw.pen),
          start: Number(raw.penS) || Number(raw.ret),
          end: Number(raw.penE) || Number(raw.end),
          basis: raw.penIdx ? 'today' : 'start',
          index: !!raw.penIdx
        });
      if (Number(raw.lump) > 0)
        p.lumps.push({
          label: 'เงินก้อนจากแผนเดิม',
          type: 'income',
          amount: Number(raw.lump),
          age: Number(raw.ret),
          basis: 'start'
        });
      if (Number(raw.xAmt) > 0)
        p.lumps.push({
          label: 'รายจ่ายพิเศษจากแผนเดิม',
          type: 'expense',
          amount: Number(raw.xAmt),
          age: Number(raw.xAge),
          basis: raw.xToday ? 'today' : 'start'
        });
    }
    for (const k of ['employer', 'step', 'left']) if (p[k] === '' || p[k] == null) p[k] = 0;
    for (const k of optionalKeys) if (p.finance[k] === '') p.finance[k] = null;
    if (!raw.marketCalibration) p.marketCalibration = null;
    p.assetEntries = rowsOf(raw.assetEntries);
    if (raw.assetEntryMode !== 'items') p.assetEntryMode = 'manual';
    p.schemaVersion = 2;
    return Planning.normalizeMode(Planning.syncMonthly(Planning.syncAssets(p)));
  }
  // strict (ค่าเริ่มต้น): ใช้ช่วงที่สมเหตุสมผลของแผนเกษียณ (Planning.PLAN) ตรวจข้อมูลที่ผู้ใช้กรอก
  // basic: ช่วงกว้างทางเทคนิค ใช้ตอนคำนวณภายใน (assertPlan) เพื่อให้สูตรรองรับแผนสั้น ๆ ในเทสต์ได้
  function validate(p, step = null, { basic = false } = {}) {
    const L = basic
      ? { CUR_MIN: AGE_MIN, CUR_MAX: AGE_MAX - 1, RET_MIN: AGE_MIN, RET_MAX: AGE_MAX - 1, END_MIN: AGE_MIN + 1, END_MAX: AGE_MAX, RETURN_MIN: -50, RETURN_MAX: 30, INF_MAX: 14, FEE_MAX: 5, STEP_MAX: 20 }
      : PLAN;
    if (p.planMode === 'inflation_only') Planning.enableInflation(p);
    Planning.syncAssets(p);
    Planning.syncMonthly(p);
    const errors = {};
    const active = s => step === null || step === s;
    if (p.planMode !== undefined && !['inflation_only', 'investment'].includes(p.planMode))
      errors.planMode = 'เลือกรูปแบบผลตอบแทนที่มีให้';
    const num = (key, v, min, max, integer = false, optional = false) => {
      if (optional && (v === '' || v === null || v === undefined)) return;
      const n = Number(v);
      // ช่องจำนวนเงินที่ยังว่าง เตือนแค่ "กรุณากรอกจำนวนเงิน"
      const money = /(^|\.)(amount|sav|mon|employer|exp|left)$/.test(key) ||
        (key.startsWith('finance.') && !['finance.debtEndAge', 'finance.savingMonths'].includes(key));
      if ((v === '' || v === null || v === undefined || String(v).trim() === '') && money)
        errors[key] = Planning.MISSING_AMOUNT;
      else if (!Planning.isNumber(v)) errors[key] = 'กรุณากรอกตัวเลขที่ถูกต้อง';
      else if (money && n < 0 && min === 0) errors[key] = 'ห้ามติดลบ กรอกตั้งแต่ 0 ขึ้นไป';
      else if (n < min || n > max || (integer && !Number.isInteger(n)))
        errors[key] =
          `${integer ? 'ใช้จำนวนเต็ม ' : ''}ระหว่าง ${min.toLocaleString('th-TH')}–${max.toLocaleString('th-TH')}`;
    };
    if (active(0)) {
      if (typeof p.name !== 'string' || p.name.trim().length > 100)
        errors.name = 'ชื่อแผนยาวได้ไม่เกิน 100 ตัวอักษร';
      if (!['personal', 'household'].includes(p.scope)) errors.scope = 'เลือกขอบเขตข้อมูล';
      // อายุทุกช่องอยู่ในช่วง 1–100 ปี และต้องเรียง อายุปัจจุบัน ≤ อายุเกษียณ < อายุสิ้นสุดแผน
      const missingAge = (k, v) => {
        if (v === '' || v === null || v === undefined || String(v).trim() === '') errors[k] = 'กรุณากรอกอายุ';
      };
      missingAge('cur', p.cur);
      missingAge('ret', p.ret);
      missingAge('end', p.end);
      // ช่วงที่กรอกได้: อายุปัจจุบัน 15–74 · อายุเกษียณ 30–75 · วางแผนถึงอายุ 70–90 (ระบบภายในรับกว้างกว่า)
      const ageRange = (k, v, lo, hi, text) => {
        if (errors[k]) return;
        if (!Planning.isNumber(v) || !Number.isInteger(Number(v))) errors[k] = 'กรุณากรอกอายุเป็นจำนวนเต็ม';
        else if (Number(v) < lo || Number(v) > hi) errors[k] = `${text}กรอกได้ ${lo}–${hi} ปี`;
      };
      ageRange('cur', p.cur, L.CUR_MIN, L.CUR_MAX, 'อายุปัจจุบัน');
      ageRange('ret', p.ret, L.RET_MIN, L.RET_MAX, 'อายุที่ต้องการเกษียณ');
      ageRange('end', p.end, L.END_MIN, L.END_MAX, 'อายุสิ้นสุดแผน');
      if (!errors.ret && !errors.cur && Number(p.ret) < Number(p.cur))
        errors.ret = 'อายุเกษียณต้องไม่น้อยกว่าอายุปัจจุบัน';
      if (!errors.end && !errors.ret && Number(p.end) <= Number(p.ret))
        errors.end = 'อายุสิ้นสุดแผนต้องมากกว่าอายุเกษียณ';
      // อายุที่เริ่มออม (มีเฉพาะแผนนักศึกษา) อยู่ระหว่างอายุปัจจุบันถึงอายุเกษียณ
      if (p.saveStart !== undefined && !errors.cur && !errors.ret)
        num('saveStart', p.saveStart, Number(p.cur), Number(p.ret), true);
      // ตรวจจากสำเนา เพื่อไม่ให้การตรวจไปแก้ข้อมูลแผน
      Object.assign(errors, Planning.householdErrors({ scope: p.scope, household: clone(p.household ?? null) }));
    }
    if (active(1)) {
      Object.assign(errors, Planning.assetErrors(p), Planning.monthlyErrors(p));
      const f = p.finance || {};
      if (
        typeof f.asOf !== 'string' ||
        !/^\d{4}-\d{2}-\d{2}$/.test(f.asOf) ||
        Number.isNaN(Date.parse(f.asOf)) ||
        new Date(f.asOf).toISOString().slice(0, 10) !== f.asOf
      )
        errors['finance.asOf'] = 'เลือกวันที่อ้างอิงให้ถูกต้อง';
      for (const k of optionalKeys)
        if (
          (k !== 'bankDeposits' || p.scope === 'household') &&
          (k !== 'debtEndAge' || (f.autoDebt && Number(f.debtPayment) > 0))
        )
          num(
            'finance.' + k,
            f[k],
            k === 'debtEndAge' ? Number(p.cur) : 0,
            k === 'savingMonths' ? 12 : k === 'debtEndAge' ? AGE_MAX : monthlyKeys.includes(k) ? 1e8 : 1e12,
            ['savingMonths', 'debtEndAge'].includes(k),
            true
          );
      if (
        p.scope === 'household' &&
        f.bankDeposits != null &&
        f.cashDeposits != null &&
        Number(f.bankDeposits) > Number(f.cashDeposits)
      )
        errors['finance.bankDeposits'] = 'เงินฝากต้องรวมอยู่ในยอดเงินสดและเงินฝากด้านบน';
      for (const k of ['saved', 'borrowed', 'incomeIrregular'])
        if (!['yes', 'no', 'unknown'].includes(f[k])) errors['finance.' + k] = 'เลือกคำตอบที่มีให้';
      if (typeof f.autoDebt !== 'boolean')
        errors['finance.autoDebt'] = 'เลือกรูปแบบรวมค่างวดหลังเกษียณ';
      if (f.autoDebt && Number(f.debtPayment) > 0 && f.debtEndAge == null)
        errors['finance.debtEndAge'] = 'ระบุอายุที่คาดว่าผ่อนหมด เพื่อไม่ตกหล่นรายจ่ายหลังเกษียณ';
      if (f.cashDeposits !== null && f.assets !== null && Number(f.cashDeposits) > Number(f.assets))
        errors['finance.assets'] = 'สินทรัพย์รวมต้องรวมเงินสดและเงินฝากที่กรอกไว้แล้ว';
    }
    if (active(2)) {
      Object.assign(errors, Planning.healthErrors(p));
      if (p.career !== undefined)
        Object.assign(errors, Career.careerErrors({ cur: p.cur, ret: p.ret, career: clone(p.career) }));
      for (const k of ['sav', 'mon', 'employer', 'exp', 'left'])
        num(k, p[k], 0, k === 'mon' || k === 'employer' || k === 'exp' ? 1e8 : 1e12);
      if (Number(p.ret) === Number(p.cur)) {
        if (Number(p.mon) > 0)
          errors.mon =
            'แผนเริ่มเกษียณทันที จึงไม่มีงวดออมก่อนหยุดงาน กรุณาใส่ 0 และเพิ่มเงินรับในรายได้หลังเกษียณ';
        if (Number(p.employer) > 0)
          errors.employer =
            'ไม่มีงวดสมทบก่อนหยุดงาน กรุณาใส่ 0 หรือเพิ่มเงินรับที่ยังได้รับเป็นรายการ';
      }
      for (const kind of ['incomes', 'expenses', 'lumps']) {
        const list = p[kind];
        if (!Array.isArray(list) || list.length > 20) {
          errors[kind] = 'เพิ่มได้ไม่เกิน 20 รายการ';
          continue;
        }
        list.forEach((x, i) => {
          const base = `${kind}.${i}.`;
          num(base + 'amount', x.amount, 0, 1e10);
          if (typeof x.label !== 'string' || !x.label.trim() || x.label.length > 100)
            errors[base + 'label'] = 'ตั้งชื่อรายการไม่เกิน 100 ตัวอักษร';
          if (!['today', 'start'].includes(x.basis)) errors[base + 'basis'] = 'เลือกฐานมูลค่าเงิน';
          if (kind === 'lumps') {
            num(base + 'age', x.age, Number(p.cur), Number(p.end) - 1, true);
            if (!['income', 'expense'].includes(x.type)) errors[base + 'type'] = 'เลือกรับหรือจ่าย';
          } else {
            num(base + 'start', x.start, Number(p.cur), Number(p.end) - 1, true);
            num(base + 'end', x.end, Number(p.cur) + 1, Number(p.end), true);
            // ช่อง "ถึงอายุ" ในฟอร์มนับรวมปีนั้น (เก็บเป็น end − 1) จึงบอกช่วงตามที่ผู้ใช้เห็น
            if (errors[base + 'end'] && Planning.isNumber(x.end))
              errors[base + 'end'] = `"ถึงอายุ" ต้องอยู่ระหว่าง ${p.cur}–${p.end} ปี`;
            if (Number(x.end) <= Number(x.start))
              errors[base + 'end'] = 'อายุสิ้นสุดต้องมากกว่าอายุเริ่ม';
            if (typeof x.index !== 'boolean') errors[base + 'index'] = 'เลือกวิธีปรับเงินเฟ้อ';
          }
        });
      }
    }
    if (p.costInflation !== undefined) num('costInflation', p.costInflation, 0, 15);
    // ค่าใช้จ่ายหลังเกษียณ: today = ยอดค่าเงินปีนี้ ปรับตามเงินเฟ้อถึงวันเกษียณ · retire = ใช้ยอดนี้ตอนเริ่มเกษียณ
    if (p.expBasis !== undefined && !['today', 'retire'].includes(p.expBasis))
      errors.expBasis = 'เลือกว่าจะปรับค่าใช้จ่ายหลังเกษียณตามเงินเฟ้อหรือไม่';
    if (active(3)) {
      for (const k of ['rPre', 'rPost']) num(k, p[k], L.RETURN_MIN, L.RETURN_MAX);
      num('inf', p.inf, 0, L.INF_MAX);
      num('fee', p.fee, 0, L.FEE_MAX);
      num('step', p.step, 0, L.STEP_MAX);
      // ค่าธรรมเนียมสูงกว่าผลตอบแทน ทำให้เงินลดลงทุกปี
      if (!basic && !errors.fee && !errors.rPre && Number(p.fee) > 0 && Number(p.fee) > Number(p.rPre))
        errors.fee = 'ค่าธรรมเนียมสูงกว่าผลตอบแทนก่อนเกษียณ เงินจะลดลงทุกปี ตรวจตัวเลขอีกครั้ง';
      if (typeof p.leftToday !== 'boolean') errors.leftToday = 'ระบุฐานมูลค่าเงินเป้าหมาย';
    }
    return errors;
  }
  function assertPlan(p) {
    const e = validate(p, null, { basic: true });
    if (Object.keys(e).length) throw Error(Object.values(e)[0]);
  }
  const monthlyGross = (annual, fee = 0) =>
    Math.pow((1 + Number(annual) / 100) * (1 - Number(fee) / 100), 1 / 12);
  function buildSchedule(p) {
    assertPlan(p);
    const cur = Number(p.cur),
      ret = Number(p.ret),
      end = Number(p.end),
      N = (end - cur) * 12,
      R = (ret - cur) * 12,
      // เดือนแรกที่เริ่มออม (แผนนักศึกษาเริ่มออมเมื่อเริ่มทำงาน แผนอื่นเริ่มทันที)
      S = Planning.isNumber(p.saveStart) ? Math.max(0, (Number(p.saveStart) - cur) * 12) : 0;
    const inflation = Number(p.inf) / 100,
      costInflation = Number(p.costInflation ?? p.inf) / 100,
      pre = monthlyGross(p.rPre, p.fee),
      post = monthlyGross(p.rPost, p.fee);
    const schedule = Array.from({ length: N }, (_, m) => ({
      m,
      age: cur + m / 12,
      gross: m < R ? pre : post,
      saves: m < R && m >= S,
      contribution: 0,
      employer: 0,
      income: 0,
      expense: 0,
      lump: 0
    }));
    function stream(x, m, cost = false) {
      const rate = cost ? costInflation : inflation;
      const start = (Number(x.start) - cur) * 12;
      if (m < start || m >= (Number(x.end) - cur) * 12) return 0;
      const base =
        Number(x.amount) * (x.basis === 'today' ? Math.pow(1 + rate, Number(x.start) - cur) : 1);
      return base * (x.index ? Math.pow(1 + rate, (m - start) / 12) : 1);
    }
    for (const s of schedule) {
      if (s.m < R) {
        if (s.saves) {
          const growth = Math.pow(1 + Number(p.step) / 100, Math.floor((s.m - S) / 12));
          s.contribution = Number(p.mon) * growth;
          s.employer = Number(p.employer) * growth;
        }
      } else {
        // สมการ 2.1: เดือนแรกหลังเกษียณ = ค่าใช้จ่ายวันนี้ × (1+π)^n แล้วเพิ่มตามเงินเฟ้อทุกเดือน
        // ถ้าเลือกไม่ปรับตามเงินเฟ้อถึงวันเกษียณ (expBasis = retire) เดือนแรกหลังเกษียณ = ยอดที่กรอก แล้วเพิ่มตามเงินเฟ้อหลังจากนั้น
        const years = p.expBasis === 'retire' ? (s.m - R) / 12 : s.m / 12;
        s.expense = Number(p.exp) * Math.pow(1 + costInflation, years);
        s.income = p.incomes.reduce((a, x) => a + stream(x, s.m), 0);
        s.expense += p.expenses.reduce((a, x) => a + stream(x, s.m, true), 0);
        s.expense += Planning.healthPayment(p, s.m);
        if (
          p.finance.autoDebt &&
          p.finance.debtPayment !== null &&
          p.finance.debtEndAge !== null &&
          s.age < Number(p.finance.debtEndAge)
        )
          s.expense += Number(p.finance.debtPayment);
      }
    }
    for (const x of p.lumps) {
      const m = (Number(x.age) - cur) * 12,
        amount =
          Number(x.amount) *
          (x.basis === 'today'
            ? Math.pow(1 + (x.type === 'expense' ? costInflation : inflation), m / 12)
            : 1);
      if (x.type === 'income') schedule[m].lump += amount;
      else schedule[m].expense += amount;
    }
    const target = Number(p.left) * (p.leftToday ? Math.pow(1 + costInflation, end - cur) : 1);
    let required = target;
    // สมการ 2.3 (เงินงวดต้นงวด): ถอนเงินต้นเดือนก่อน แล้วเงินที่เหลือจึงได้ผลตอบแทน
    // ย้อนจากเดือนสุดท้ายมาวันเกษียณ ถ้าแผนไม่มีรายการอื่น ผลจะเท่ากับสูตร 2.3 พอดี
    // รายได้ในอนาคตเอามาโปะเงินที่ขาดก่อนหน้าไม่ได้ ทุกช่วงต้องไม่ติดลบ
    for (let m = N - 1; m >= R; m--) {
      const s = schedule[m];
      required = Math.max(0, required / s.gross + s.expense - s.income - (m === R ? 0 : s.lump));
    }
    return { schedule, N, R, S, cur, ret, end, target, required };
  }
  function runSchedule(p, built, grossAt = null, keepMonthly = false) {
    let balance = Number(p.sav),
      cash = built.R === 0 ? balance + built.schedule[0].lump : null,
      unfunded = 0,
      prefixShortage = 0,
      firstShortfall = null;
    const points = [{ age: built.cur, balance: balance + built.schedule[0].lump }],
      annual = [],
      monthly = [];
    let row;
    for (const s of built.schedule) {
      if (s.m % 12 === 0)
        row = {
          age: built.cur + s.m / 12,
          start: balance,
          contribution: 0,
          employer: 0,
          income: 0,
          expense: 0,
          lump: 0,
          unfunded: 0,
          end: 0
        };
      if (s.m === built.R) cash = balance + s.lump;
      const gross = grossAt ? grossAt(s) : s.gross;
      let shortage;
      if (s.m < built.R) {
        // ก่อนเกษียณ (สมการ 2.4): เงินเดิมได้ผลตอบแทน แล้วฝากเงินออมปลายเดือน
        const available = (balance + s.lump) * gross + s.contribution + s.employer + s.income;
        shortage = Math.max(0, s.expense - available);
        balance = Math.max(0, available - s.expense);
      } else {
        // หลังเกษียณ (สมการ 2.7): B(t+1) = (B(t) − W(t)) × (1 + r) ถอนค่าใช้จ่ายต้นเดือนก่อนคิดผลตอบแทน
        const left = balance + s.lump + s.income - s.expense;
        shortage = Math.max(0, -left);
        balance = Math.max(0, left) * gross;
      }
      // อายุที่เงินออมหมด = ต้นเดือนแรกที่จ่ายค่าใช้จ่ายไม่ครบ
      if (shortage > 1e-6 && firstShortfall === null) firstShortfall = built.cur + s.m / 12;
      unfunded += shortage;
      if (s.m < built.R) prefixShortage += shortage;
      for (const k of ['contribution', 'employer', 'income', 'expense', 'lump']) row[k] += s[k];
      row.unfunded += shortage;
      row.end = balance;
      if (keepMonthly)
        monthly.push({ age: built.cur + (s.m + 1) / 12, balance, unfunded: shortage });
      if ((s.m + 1) % 12 === 0) {
        annual.push(row);
        const next = built.schedule[s.m + 1];
        points.push({ age: built.cur + (s.m + 1) / 12, balance: balance + (next ? next.lump : 0) });
      }
    }
    const success = firstShortfall === null && balance + 1e-5 >= built.target;
    // รายจ่ายก่อนเกษียณที่จ่ายไม่ได้ ยังเป็นเงินที่ต้องหามาเพิ่ม จึงหักออกจากทุน ณ เกษียณ
    // ไม่ให้ทุนดูสูงเกินจริง (cash คือเงินสดคงเหลือจริง ณ วันเกษียณ)
    const projected = cash - prefixShortage;
    return {
      projected,
      cash,
      prefixShortage,
      required: built.required,
      gap: projected - built.required,
      coverage: built.required > 0 ? (projected / built.required) * 100 : null,
      balance,
      unfunded,
      firstShortfall,
      success,
      points,
      annual,
      monthly,
      target: built.target
    };
  }
  function calculate(p, { monthly = false } = {}) {
    const b = buildSchedule(p);
    return runSchedule(p, b, null, monthly);
  }
  // delayYears: เริ่มออมช้าไปกี่ปี (ช่วงนั้นเงินออมต่อเดือนเป็น 0) ใช้คำนวณ "ต้นทุนของการรอ"
  function requiredContribution(p, { delayYears = 0 } = {}) {
    if (Number(p.ret) === Number(p.cur)) return null;
    const b = buildSchedule(p);
    const delay = Math.max(0, Math.round(Number(delayYears) * 12) || 0);
    const saving = x => x.saves && x.m - b.S >= delay;
    if (!b.schedule.some(saving)) return null;
    const tryAmount = amount => {
        const q = { ...p, mon: amount };
        const s = b.schedule.map(x => ({
          ...x,
          contribution: saving(x)
            ? amount * Math.pow(1 + Number(p.step) / 100, Math.floor((x.m - b.S) / 12))
            : x.saves
              ? 0
              : x.contribution
        }));
        return runSchedule(q, { ...b, schedule: s }).success;
      };
    if (tryAmount(0)) return 0;
    // สมการ 2.6: เงินที่ต้องออมต่อเดือน = (F_req − F_have) ÷ มูลค่าในอนาคตของเงินออมเดือนละ 1 บาท
    // ใช้ได้ตรงเมื่อไม่มีรายจ่ายก่อนเกษียณ (ผลเป็นเส้นตรงตามยอดออม) ถ้ามี จะใช้การค้นหาแบบแบ่งครึ่งด้านล่าง
    if (!b.schedule.some(x => x.m < b.R && x.expense > 0)) {
      const zero = b.schedule.map(x => ({ ...x, contribution: x.saves ? 0 : x.contribution }));
      const base = runSchedule({ ...p, mon: 0 }, { ...b, schedule: zero });
      let unit = 0;
      for (const x of b.schedule) {
        if (x.m >= b.R || !saving(x)) continue;
        // ฝากปลายเดือน m แล้วได้ผลตอบแทนเดือน m+1 ถึงเดือนก่อนเกษียณ
        let fv = Math.pow(1 + Number(p.step) / 100, Math.floor((x.m - b.S) / 12));
        for (let k = x.m + 1; k < b.R; k++) fv *= b.schedule[k].gross;
        unit += fv;
      }
      if (unit > 0) return Math.max(0, (base.required - base.projected) / unit);
    }
    let hi = Math.max(1000, Number(p.mon));
    while (hi < 1e8 && !tryAmount(hi)) hi = Math.min(1e8, hi * 2);
    if (!tryAmount(hi)) return Infinity;
    let lo = 0;
    for (let i = 0; i < 42; i++) {
      const mid = (lo + hi) / 2;
      if (tryAmount(mid)) hi = mid;
      else lo = mid;
    }
    return hi;
  }
  function budget(p) {
    const f = p.finance,
      keys = ['income', 'cashExpense', 'debtPayment', 'obligations'];
    if (keys.some(k => f[k] === null || f[k] === '' || !Number.isFinite(Number(f[k]))))
      return { known: false };
    const available =
      Number(f.income) - Number(f.cashExpense) - Number(f.debtPayment) - Number(f.obligations);
    return {
      known: true,
      available,
      remaining: available - Number(p.mon),
      planned: Number(p.mon),
      actual: f.actualSaving === null ? null : Number(f.actualSaving)
    };
  }
  function indicators(p) {
    const f = p.finance,
      liquid =
        f.cashDeposits === null || f.cashExpense === null || Number(f.cashExpense) <= 0
          ? null
          : Number(f.cashDeposits) / Number(f.cashExpense);
    const debt =
      f.debts === null || f.assets === null || Number(f.assets) <= 0
        ? null
        : Number(f.debts) / Number(f.assets);
    const tags = {
      'yes.yes': [
        'ออมและมีการใช้สินเชื่อ',
        'ใน 12 เดือนที่ผ่านมา มีทั้งการออมและการใช้สินเชื่อตามคำตอบ'
      ],
      'yes.no': [
        'ออมและไม่มีการใช้สินเชื่อ',
        'ใน 12 เดือนที่ผ่านมา มีการออมและไม่มีการใช้สินเชื่อตามคำตอบ'
      ],
      'no.yes': [
        'ยังไม่มีการออมและมีการใช้สินเชื่อ',
        'ใน 12 เดือนที่ผ่านมา ไม่มีการออมและมีการใช้สินเชื่อตามคำตอบ'
      ],
      'no.no': [
        'ยังไม่มีการออมและไม่มีการใช้สินเชื่อ',
        'ใน 12 เดือนที่ผ่านมา ไม่มีทั้งสองพฤติกรรมตามคำตอบ'
      ]
    };
    return {
      liquid,
      debt,
      tag: tags[f.saved + '.' + f.borrowed] || null,
      household: p.scope === 'household'
    };
  }
  const api = Object.freeze({
    defaults,
    migrate,
    validate,
    buildSchedule,
    calculate,
    requiredContribution,
    budget,
    indicators
  });

  if (typeof module !== 'undefined') module.exports = api;
  else globalThis.RWFinance = api;
})();
