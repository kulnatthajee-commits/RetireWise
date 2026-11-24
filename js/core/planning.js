// จัดการข้อมูลแผน: ค่าเริ่มต้น รายการรายรับ-รายจ่าย สินทรัพย์ หนี้ และการแปลงแผนรุ่นเก่า
(function () {
  'use strict';
  // สมมติฐานเงินเฟ้อ จาก data/reference/inflation.js (ตัวแปร RW_INFLATION)
  const INFLATION =
    typeof module !== 'undefined' ? require('../../data/reference/inflation.js') : RW_INFLATION;
  // ตัวเลขที่รับได้: ตัวเลขฐานสิบธรรมดาเท่านั้น เช่น 1500 หรือ 1500.50
  // ไม่รับ "1e5", "0x10", "Infinity" ที่ Number() แปลงได้แต่ผู้ใช้ไม่ได้ตั้งใจพิมพ์
  const NUMBER_TEXT = /^\s*-?(\d+(\.\d*)?|\.\d+)\s*$/;
  const finite = x =>
    (typeof x === 'number' && Number.isFinite(x)) ||
    (typeof x === 'string' && NUMBER_TEXT.test(x) && Number.isFinite(Number(x)));

  // ขอบเขตของระบบ (ใช้ร่วมกันทั้งฟอร์ม สูตร และเทสต์)
  const LIMITS = Object.freeze({
    AGE_MIN: 1, // อายุที่กรอกได้ 1–100 ปี
    AGE_MAX: 100,
    MAX_PLANS: 10, // สร้างแผนได้สูงสุด 10 แผน เกินต้องลบแผนเดิมก่อน
    MAX_VERSIONS: 10, // เก็บเวอร์ชันต่อแผนไม่เกิน 10 (เกินจะลบเวอร์ชันเก่าสุด)
    MAX_MONEY_MONTH: 1e8, // เงินรายเดือนไม่เกิน 100 ล้านบาท
    MAX_MONEY_TOTAL: 1e12 // ยอดสะสมไม่เกิน 1 ล้านล้านบาท
  });
  // ช่วงที่สมเหตุสมผลของแผนเกษียณ (เข้มกว่า LIMITS ซึ่งใช้กับอายุสมาชิกในครอบครัวด้วย)
  const PLAN = Object.freeze({
    CUR_MIN: 15, // อายุปัจจุบันของผู้วางแผน 15–74 ปี
    CUR_MAX: 74,
    RET_MIN: 30, // อายุเกษียณ 30–75 ปี (ถ้าเกษียณแล้ว ให้ใส่เท่ากับอายุปัจจุบัน)
    RET_MAX: 75,
    END_MIN: 70, // อายุที่คาดว่าจะใช้เงินหลังเกษียณถึง 70–90 ปี (ค่าเริ่มต้น 90)
    END_MAX: 90,
    RETURN_MIN: -10, // ผลตอบแทนต่อปี (%)
    RETURN_MAX: 15,
    INF_MAX: 8, // เงินเฟ้อต่อปี (%)
    FEE_MAX: 3, // ค่าธรรมเนียมต่อปี (%)
    STEP_MAX: 10 // เงินออมเพิ่มขึ้นต่อปี (%)
  });
  const TYPES = ['cash', 'deposit', 'investment', 'provident', 'property', 'other'];
  // ช่องจำนวนเงินที่ยังว่าง เตือนสั้น ๆ ส่วนค่าที่กรอกแล้วแต่เกินช่วงใช้ข้อความบอกช่วง
  const blank = x => x === '' || x === null || x === undefined || String(x).trim() === '';
  const MISSING_AMOUNT = 'กรุณากรอกจำนวนเงิน';
  const amountError = (x, range) =>
    blank(x) ? MISSING_AMOUNT : finite(x) && Number(x) < 0 ? 'ห้ามติดลบ กรอกตั้งแต่ 0 ขึ้นไป' : range;
  const liquidTypes = ['cash', 'deposit'],
    retirementTypes = ['cash', 'deposit', 'investment', 'provident'];
  function assetErrors(p) {
    simpleAssetRows(p);
    const errors = {};
    if (p.assetEntryMode !== 'items') return errors;
    if (!Array.isArray(p.assetEntries) || !p.assetEntries.length || p.assetEntries.length > 30) {
      errors.assetEntries =
        'เพิ่มอย่างน้อย 1 รายการ (กรอก 0 ได้เมื่อไม่มีเงินออม) หรือเลือกกรอกยอดรวมเอง';
      return errors;
    }
    if (typeof p.assetInventoryComplete !== 'boolean')
      errors.assetInventoryComplete = 'ระบุว่ารายการครอบคลุมสินทรัพย์ทั้งหมดหรือไม่';
    const names = new Set();
    p.assetEntries.forEach((x, i) => {
      const key = 'assetEntries.' + i + '.';
      if (!x || typeof x !== 'object') {
        errors.assetEntries = 'โครงสร้างรายการทรัพย์สินไม่ถูกต้อง';
        return;
      }
      if (typeof x.label !== 'string' || !x.label.trim() || x.label.length > 100)
        errors[key + 'label'] = 'ตั้งชื่อรายการไม่เกิน 100 ตัวอักษร';
      else {
        const name = x.label.trim().toLocaleLowerCase();
        if (names.has(name))
          errors[key + 'label'] =
            'ชื่อรายการซ้ำ แยกชื่อแต่ละบัญชีและตรวจว่าไม่ได้ใส่ยอดเดียวกันซ้ำ';
        names.add(name);
      }
      if (!TYPES.includes(x.type)) errors[key + 'type'] = 'เลือกประเภทจากรายการ';
      if (
        p.assetAllocationMode === 'include_by_default' &&
        typeof x.excludeFromRetirement !== 'boolean'
      )
        errors[key + 'excludeFromRetirement'] = 'เลือกว่าจะรวมเงินก้อนนี้ในแผนหรือไม่';
      for (const k of ['balance', 'retirementAmount'])
        if (!finite(x[k]) || Number(x[k]) < 0 || Number(x[k]) > 1e12)
          errors[key + k] = amountError(x[k], 'กรอกจำนวนเงินตั้งแต่ 0 ถึง 1 ล้านล้านบาท');
      if (
        !errors[key + 'retirementAmount'] &&
        !errors[key + 'balance'] &&
        Number(x.retirementAmount) > Number(x.balance)
      )
        errors[key + 'retirementAmount'] = 'ยอดกันเกษียณต้องไม่เกินมูลค่ารายการนี้';
      if (!retirementTypes.includes(x.type) && Number(x.retirementAmount) !== 0)
        errors[key + 'retirementAmount'] =
          'บ้าน/ทรัพย์สินอื่นยังไม่ใช่เงินในพอร์ต หากจะขายให้เพิ่มเงินก้อนในอนาคตเมื่อทราบยอดสุทธิ';
    });
    const total = p.assetEntries.reduce(
      (s, x) => s + (finite(x?.balance) ? Number(x.balance) : 0),
      0
    );
    if (total > 1e12) errors.assetEntries = 'ยอดทรัพย์สินรวมเกินขอบเขต 1 ล้านล้านบาท';
    return errors;
  }
  function summarizeAssets(p) {
    const errors = assetErrors(p);
    if (Object.keys(errors).length) return { valid: false, errors };
    const rows = p.assetEntries || [];
    return {
      valid: true,
      errors: {},
      assets: rows.reduce((s, x) => s + Number(x.balance), 0),
      cashDeposits: rows
        .filter(x => liquidTypes.includes(x.type))
        .reduce((s, x) => s + Number(x.balance), 0),
      bankDeposits: rows
        .filter(x => x.type === 'deposit')
        .reduce((s, x) => s + Number(x.balance), 0),
      retirementSavings: rows.reduce((s, x) => s + Number(x.retirementAmount), 0)
    };
  }
  function syncAssets(p) {
    if (p.assetEntryMode !== 'items') return p;
    const a = summarizeAssets(p);
    p.sav = a.valid ? a.retirementSavings : null;
    for (const k of ['assets', 'cashDeposits'])
      p.finance[k] = a.valid && p.assetInventoryComplete ? a[k] : null;
    // เงินฝากธนาคารนับจากรายการประเภท "เงินฝากธนาคาร" ได้เลย ไม่ต้องรอยืนยันว่ารายการทรัพย์สินครบ
    // ถ้าไม่มีรายการประเภทนี้เลย ให้เป็นค่าว่าง (ไม่ตีความว่าเงินฝากเป็นศูนย์)
    const hasDeposit = (p.assetEntries || []).some(x => x.type === 'deposit');
    p.finance.bankDeposits = a.valid && hasDeposit ? a.bankDeposits : null;
    return p;
  }

  // รายการรายเดือนในฟอร์ม แยกประเภท ค่าใช้จ่าย / เงินโอน / หนี้ / เงินออม ออกจากกัน
  function monthlyErrors(p) {
    const e = {};
    if (p.monthlyMode !== 'items') return e;
    if (p.futureSavingOverride !== undefined && typeof p.futureSavingOverride !== 'boolean')
      e.futureSavingOverride = 'เลือกรูปแบบยอดออมให้ถูกต้อง';
    if (
      p.monthlyUnknownKeys !== undefined &&
      (!Array.isArray(p.monthlyUnknownKeys) ||
        p.monthlyUnknownKeys.some(k => !['debtPayment', 'obligations', 'actualSaving'].includes(k)))
    )
      e.monthlyItems = 'ตรวจโครงสร้างข้อมูลไม่ทราบจากแผนเดิม';
    if (p.sesCategories !== undefined && typeof p.sesCategories !== 'boolean')
      e.sesCategories = 'เลือกว่าจะแยกตามหมวด สสช. หรือไม่';
    if (p.monthlyConfirmed !== undefined && typeof p.monthlyConfirmed !== 'boolean')
      e.monthlyConfirmed = 'ยืนยันรายการด้วยตัวเลือกที่ให้';
    if (!Array.isArray(p.monthlyItems) || !p.monthlyItems.length || p.monthlyItems.length > 50) {
      e.monthlyItems = 'เพิ่มอย่างน้อย 1 รายการ หรือกรอกรายการยอด 0 เมื่อไม่มี';
      return e;
    }
    p.monthlyItems.forEach((x, i) => {
      const k = 'monthlyItems.' + i + '.';
      if (!x || typeof x !== 'object') {
        e.monthlyItems = 'รูปแบบรายการไม่ถูกต้อง';
        return;
      }
      if (typeof x.label !== 'string' || !x.label.trim() || x.label.length > 100)
        e[k + 'label'] = 'ตั้งชื่อรายการไม่เกิน 100 ตัวอักษร';
      if (!['expense', 'family', 'retirement', 'saving', 'debt'].includes(x.kind))
        e[k + 'kind'] = 'เลือกประเภทรายการ';
      if (x.category !== undefined) {
        const categories = [
          'general',
          'food',
          'home',
          'internet',
          'travel',
          'health',
          'family',
          'retirement',
          'saving',
          'debt',
          'custom'
        ];
        if (!categories.includes(x.category)) e[k + 'category'] = 'เลือกประเภทจากรายการ';
        if (
          x.category === 'custom' &&
          (typeof x.customCategory !== 'string' ||
            !x.customCategory.trim() ||
            x.customCategory.length > 100)
        )
          e[k + 'customCategory'] = 'ตั้งชื่อประเภทไม่เกิน 100 ตัวอักษร';
        if (x.category !== 'custom') {
          const expected = ['family', 'retirement', 'saving', 'debt'].includes(x.category)
            ? x.category
            : 'expense';
          if (x.kind !== expected) e[k + 'category'] = 'ประเภทกับการใช้งานยอดเงินไม่ตรงกัน';
        }
      }
      if (!finite(x.amount) || Number(x.amount) < 0 || Number(x.amount) > 1e8)
        e[k + 'amount'] = amountError(x.amount, 'กรอกยอด 0 ถึง 100 ล้านบาท');
    });
    const total = p.monthlyItems.reduce(
      (t, x) => t + (finite(x?.amount) ? Number(x.amount) : 0),
      0
    );
    if (total > 1e8) e.monthlyItems = 'ยอดรายเดือนรวมเกินขอบเขต 100 ล้านบาท';
    return e;
  }
  function summarizeMonthly(p) {
    const errors = monthlyErrors(p),
      v = {
        valid: !Object.keys(errors).length,
        errors,
        total: 0,
        expense: 0,
        family: 0,
        retirement: 0,
        saving: 0,
        debt: 0
      };
    if (v.valid)
      for (const x of p.monthlyItems || []) {
        v[x.kind] += Number(x.amount);
        v.total += Number(x.amount);
      }
    return v;
  }
  function syncMonthly(p) {
    if (p.monthlyMode !== 'items') return p;
    const m = summarizeMonthly(p);
    p.finance.cashExpense = m.valid ? m.expense : null;
    p.finance.obligations = m.valid ? m.family + m.saving : null;
    p.finance.debtPayment = m.valid ? m.debt : null;
    p.finance.actualSaving = m.valid ? m.retirement : null;
    if (!p.monthlyConfirmed && Array.isArray(p.monthlyUnknownKeys))
      for (const k of p.monthlyUnknownKeys)
        if (['debtPayment', 'obligations', 'actualSaving'].includes(k)) p.finance[k] = null;
    if (!p.futureSavingOverride) p.mon = m.valid ? m.retirement : '';
    return p;
  }
  function enableMonthly(p) {
    if (p.monthlyMode === 'items') return syncMonthly(p);
    const f = p.finance || {},
      rows = [];
    p.monthlyUnknownKeys = ['debtPayment', 'obligations', 'actualSaving'].filter(
      k => !finite(f[k])
    );
    p.monthlyConfirmed = false;
    const add = (label, kind, amount) => {
      if (finite(amount)) rows.push({ label, kind, amount: Number(amount) });
    };
    add('ค่าใช้จ่ายเดิม', 'expense', f.cashExpense);
    add('ภาระอื่นจากแผนเดิม', 'family', f.obligations);
    add('ค่างวดเดิม', 'debt', f.debtPayment);
    add('ออมเพื่อเกษียณ', 'retirement', f.actualSaving ?? p.mon);
    // แผนรุ่นเก่าที่ไม่มีค่า ให้คงว่างไว้ ไม่ใส่ 0 แทน
    if (!finite(f.cashExpense))
      rows.push({ label: 'ค่าใช้จ่ายต่อเดือน', kind: 'expense', amount: '' });
    if (!finite(f.actualSaving ?? p.mon))
      rows.push({ label: 'ออมเพื่อเกษียณ', kind: 'retirement', amount: '' });
    p.futureSavingOverride =
      finite(p.mon) && (!finite(f.actualSaving) || Number(p.mon) !== Number(f.actualSaving));
    p.monthlyMode = 'items';
    p.monthlyItems = rows;
    return syncMonthly(p);
  }

  // หมวดค่าใช้จ่ายตามตารางสำรวจ SES ของ สสช. (ชื่อหมวดตรงกับหน้าเทียบข้อมูล สสช.)
  const SES_ROWS = [
    { category: 'food', kind: 'expense', label: 'อาหารและเครื่องดื่ม' },
    { category: 'home', kind: 'expense', label: 'บ้านและค่าน้ำไฟ' },
    { category: 'travel', kind: 'expense', label: 'เดินทาง' },
    { category: 'internet', kind: 'expense', label: 'สื่อสาร / โทรศัพท์' },
    { category: 'health', kind: 'expense', label: 'สุขภาพ / ประกัน' },
    { category: 'family', kind: 'family', label: 'ส่งให้ครอบครัว' }
  ];
  const OTHER_ROW = {
    category: 'general',
    kind: 'expense',
    label: 'ค่าใช้จ่ายอื่นนอกหมวดด้านบน'
  };
  // เปิด: เพิ่มแถวหมวดที่ยังไม่มี (ไม่แตะแถวที่ผู้ใช้กรอกไว้) · ปิด: ลบเฉพาะแถวหมวดที่ยังว่าง
  function applySesCategories(p, on) {
    enableMonthly(p);
    const rows = p.monthlyItems;
    if (!on) {
      p.monthlyItems = rows.filter(x => !(x.sesRow && !finite(x.amount)));
      p.sesCategories = false;
      return { added: 0 };
    }
    const missing = SES_ROWS.filter(s => !rows.some(x => x.category === s.category));
    if (!rows.some(x => x.kind === 'expense' && (x.category ?? 'general') === 'general'))
      missing.push(OTHER_ROW);
    if (rows.length + missing.length > 50)
      return { added: 0, error: 'รายการรายเดือนเกิน 50 รายการ ลบบางรายการก่อนแยกตามหมวด' };
    p.monthlyItems = [...missing.map(s => ({ ...s, amount: '', sesRow: true })), ...rows];
    p.sesCategories = true;
    return { added: missing.length };
  }
  function enableInflation(p) {
    if (p.planMode !== 'inflation_only')
      p.legacyAssumptions = {
        rPre: p.rPre,
        rPost: p.rPost,
        fee: p.fee,
        step: p.step,
        marketCalibration: p.marketCalibration
      };
    p.planMode = 'inflation_only';
    for (const k of ['rPre', 'rPost', 'fee', 'step']) p[k] = 0;
    p.marketCalibration = null;
    return p;
  }
  const DEFAULT_R_PRE = 3;
  const DEFAULT_R_POST = 2;
  function enableInvestment(p) {
    p.planMode = 'investment';
    p.rPre = DEFAULT_R_PRE;
    p.rPost = DEFAULT_R_POST;
    for (const k of ['fee', 'step']) p[k] = 0;
    p.marketCalibration = null;
    return p;
  }
  // ล้างผลตอบแทนเป็น 0 เฉพาะตอนผู้ใช้เปลี่ยนโหมดเอง ตอนโหลดแผนเก่าไม่แตะค่าเดิม
  function normalizeMode(p) {
    if (!p.planMode)
      p.planMode = [p.rPre, p.rPost, p.fee, p.step].some(x => finite(x) && Number(x) !== 0)
        ? 'investment'
        : 'inflation_only';
    return p.planMode === 'inflation_only' ? enableInflation(p) : p;
  }
  function setPlanMode(p, mode) {
    if (!['inflation_only', 'investment'].includes(mode)) return p;
    if (mode === 'inflation_only') return enableInflation(p);
    if (p.planMode !== 'investment') {
      const saved = p.legacyAssumptions || {};
      for (const k of ['rPre', 'rPost', 'fee', 'step'])
        p[k] = saved[k] ?? 0;
      p.marketCalibration = saved.marketCalibration ?? null;
      if (!Number(p.rPre) && !Number(p.rPost)) {
        p.rPre = DEFAULT_R_PRE;
        p.rPost = DEFAULT_R_POST;
      }
    }
    p.planMode = 'investment';
    return p;
  }
  function sufficiency(c) {
    if (c.coverage === null)
      return {
        level: c.success ? 4 : 1,
        label: c.success ? 'ระดับ 4 · เงินออมเพียงพอตามแผน' : 'ระดับ 1 · ต้องปรับแผนอย่างมาก',
        style: c.success ? '' : 'bad'
      };
    const level = c.success ? 4 : c.coverage >= 80 ? 3 : c.coverage >= 50 ? 2 : 1;
    // ทุนถึงเป้าแล้วแต่ยังไม่ผ่าน แปลว่ามีบางเดือนเงินไม่พอจ่าย ไม่ใช่ "ใกล้เป้าหมาย"
    const covered = !c.success && c.coverage >= 100;
    return {
      level,
      label: [
        '',
        'ระดับ 1 · ต้องปรับแผนอย่างมาก',
        'ระดับ 2 · ยังมีเงินที่ขาด',
        covered ? 'ระดับ 3 · เงินถึงเป้าหมาย แต่บางช่วงอายุไม่เพียงพอ' : 'ระดับ 3 · ใกล้ถึงเป้าหมาย',
        'ระดับ 4 · เงินออมเพียงพอตามแผน'
      ][level],
      style: level === 4 ? '' : level === 1 ? 'bad' : 'warn'
    };
  }
  function simpleAssetRows(p) {
    if (p.assetAllocationMode !== 'include_by_default') return;
    for (const x of p.assetEntries || [])
      x.retirementAmount =
        ['property', 'other'].includes(x.type) || x.excludeFromRetirement
          ? 0
          : finite(x.balance)
            ? Number(x.balance)
            : 0;
  }
  function enableSimpleSavings(p) {
    if (p.assetEntryMode !== 'items' || p.assetAllocationMode === 'include_by_default') return p;
    const rows = [];
    for (const x of p.assetEntries || []) {
      if (['property', 'other'].includes(x.type)) {
        rows.push({ ...x, excludeFromRetirement: true });
        continue;
      }
      const bal = Number(x.balance),
        ret = Number(x.retirementAmount);
      if (finite(x.balance) && ret > 0 && ret < bal) {
        rows.push({ ...x, balance: ret, retirementAmount: ret, excludeFromRetirement: false });
        rows.push({
          ...x,
          label: x.label + ' · เงินที่กันออก',
          balance: bal - ret,
          retirementAmount: 0,
          excludeFromRetirement: true
        });
      } else rows.push({ ...x, excludeFromRetirement: finite(x.balance) && ret === 0 });
    }
    p.assetEntries = rows;
    p.assetAllocationMode = 'include_by_default';
    return syncAssets(p);
  }
  function inflationScenarios(p) {
    const base = Number(p.inf),
      delta = INFLATION.delta_pp;
    return [
      {
        id: 'good',
        label: 'อัตราเงินเฟ้อต่ำกว่าแผน',
        rate: Math.max(INFLATION.floor_pct, base - delta)
      },
      { id: 'base', label: 'แผนปัจจุบัน', rate: base },
      {
        id: 'bad',
        label: 'อัตราเงินเฟ้อสูงกว่าแผน',
        rate: Math.min(INFLATION.ceiling_pct, base + delta)
      }
    ].map(x => ({ ...x, plan: { ...JSON.parse(JSON.stringify(p)), costInflation: x.rate } }));
  }

  function healthErrors(p) {
    const e = {},
      bands = p.healthPremiums || [];
    if (!Array.isArray(bands) || bands.length > 20) {
      e.healthPremiums = 'เพิ่มช่วงเบี้ยประกันได้ไม่เกิน 20 ช่วง';
      return e;
    }
    bands.forEach((x, i) => {
      const k = 'healthPremiums.' + i + '.';
      if (!x || typeof x !== 'object') {
        e.healthPremiums = 'ตรวจรูปแบบช่วงเบี้ยประกัน';
        return;
      }
      if (!finite(x.amount) || Number(x.amount) < 0 || Number(x.amount) > 1e8)
        e[k + 'amount'] = amountError(x.amount, 'กรอกเบี้ยต่องวดตั้งแต่ 0 ถึง 100 ล้านบาท');
      if (![1, 3, 6, 12].includes(Number(x.everyMonths))) e[k + 'everyMonths'] = 'เลือกงวดชำระ';
      for (const key of ['start', 'end'])
        if (
          !finite(x[key]) ||
          !Number.isInteger(Number(x[key])) ||
          Number(x[key]) < Number(p.cur) ||
          Number(x[key]) > Number(p.end)
        )
          e[k + key] = 'ใช้อายุจำนวนเต็มตั้งแต่อายุปัจจุบันถึงสิ้นสุดแผน';
      if (Number(x.end) <= Number(x.start)) e[k + 'end'] = 'อายุสิ้นสุดต้องมากกว่าอายุเริ่ม';
      if (typeof x.index !== 'boolean')
        e[k + 'index'] = 'เลือกว่าจะเผื่อเบี้ยเพิ่มตามเงินเฟ้อหรือไม่';
      if (x.basis !== undefined && !['today', 'start'].includes(x.basis))
        e[k + 'basis'] = 'เลือกฐานมูลค่าเงิน';
      bands.slice(0, i).forEach(y => {
        if (Number(x.start) < Number(y.end) && Number(y.start) < Number(x.end))
          e[k + 'start'] = 'ช่วงอายุซ้ำกัน รวมเบี้ยทุกกรมธรรม์ในช่วงเดียว หรือแยกช่วงให้ไม่ทับกัน';
      });
    });
    return e;
  }
  function healthPayment(p, m) {
    const age = Number(p.cur) + m / 12,
      rate = Number(p.costInflation ?? p.inf) / 100;
    return (p.healthPremiums || []).reduce((sum, x) => {
      const off = m - (Number(x.start) - Number(p.cur)) * 12;
      if (
        age < Number(p.ret) ||
        off < 0 ||
        age >= Number(x.end) ||
        off % Number(x.everyMonths) !== 0
      )
        return sum;
      // basis 'today' = ยอดจากตารางเบี้ยราคาวันนี้ ต้องปรับเงินเฟ้อตั้งแต่วันนี้ถึงอายุเริ่มช่วง
      // basis 'start' (หรือแผนเก่าที่ไม่มีค่า) = ยอดเงินจริง ณ อายุเริ่มช่วง
      const base =
        Number(x.amount) *
        (x.basis === 'today' ? Math.pow(1 + rate, Number(x.start) - Number(p.cur)) : 1);
      return sum + base * (x.index ? Math.pow(1 + rate, Math.floor(off / 12)) : 1);
    }, 0);
  }
  function monthlyAllocation(p) {
    const rows = p.monthlyItems || [],
      valid = !Object.keys(monthlyErrors(p)).length,
      total = rows.reduce(
        (sum, x) => sum + (finite(x.amount) && Number(x.amount) >= 0 ? Number(x.amount) : 0),
        0
      );
    const income =
      finite(p.finance.income) && Number(p.finance.income) >= 0 ? Number(p.finance.income) : null;
    return {
      valid,
      total,
      income,
      remaining: income === null ? null : income - total,
      denominator: Math.max(total, income || 0),
      incomplete: !valid
    };
  }

  // ===== สมาชิกในครอบครัว (แผนครัวเรือน) =====
  // สมาชิกแต่ละคนที่ผู้วางแผนต้องส่งเงินให้หลังเกษียณ แปลงเป็น "รายจ่ายเพิ่มเป็นช่วง" ในขั้น 3
  // เริ่มที่อายุเกษียณ ต่อเนื่อง N ปี หรือจนสิ้นสุดแผน (ก่อนเกษียณอยู่ในงบรายเดือนแล้ว จึงไม่นับซ้ำ)
  // เครื่องคำนวณไม่เปลี่ยน: ผลเท่ากับกรอกแถวเหล่านี้เองด้วยมือ
  const MAX_MEMBERS = 8;
  const MEMBER_TYPES = [
    ['spouse', 'คู่สมรส / คู่ชีวิต'],
    ['child', 'ลูก'],
    ['parent', 'พ่อแม่'],
    ['other', 'สมาชิกอื่น']
  ];
  const memberTypeName = t => (MEMBER_TYPES.find(x => x[0] === t) || MEMBER_TYPES[3])[1];
  function emptyHousehold() {
    return { members: [] };
  }
  function emptyMember() {
    return { type: 'child', amount: '', mode: 'plan', years: '' };
  }
  function householdOf(p) {
    const h =
      p.household && typeof p.household === 'object' && !Array.isArray(p.household)
        ? p.household
        : emptyHousehold();
    // ข้อมูลจากไฟล์นำเข้าอาจผิดรูป: เก็บเฉพาะสมาชิกที่เป็น object
    h.members = Array.isArray(h.members)
      ? h.members.filter(m => m && typeof m === 'object' && !Array.isArray(m))
      : [];
    p.household = h;
    return h;
  }
  function householdErrors(p) {
    const e = {};
    if (p.scope !== 'household') return e;
    const h = householdOf(p);
    if (h.members.length > MAX_MEMBERS) e['household.members'] = `เพิ่มได้ไม่เกิน ${MAX_MEMBERS} คน`;
    h.members.forEach((m, i) => {
      const k = `household.members.${i}.`;
      if (!MEMBER_TYPES.some(t => t[0] === m.type)) e[k + 'type'] = 'เลือกประเภทสมาชิกจากรายการ';
      if (!['plan', 'years'].includes(m.mode)) e[k + 'mode'] = 'เลือกระยะเวลาที่ส่งเงินให้';
      if (blank(m.amount)) e[k + 'amount'] = MISSING_AMOUNT;
      else if (!finite(m.amount) || Number(m.amount) < 0 || Number(m.amount) > 1e8)
        e[k + 'amount'] = amountError(m.amount, 'กรอกจำนวนเงินตั้งแต่ 0 ถึง 100 ล้านบาท');
      if (m.mode === 'years') {
        if (blank(m.years)) e[k + 'years'] = 'กรุณากรอกจำนวนปี';
        else if (!finite(m.years) || !Number.isInteger(Number(m.years)) || Number(m.years) < 1 || Number(m.years) > 60)
          e[k + 'years'] = 'ใช้จำนวนเต็ม 1–60 ปี';
      }
    });
    return e;
  }
  function householdRows(p) {
    const rows = { expenses: [], incomes: [] };
    if (p.scope !== 'household') return rows;
    const cur = Number(p.cur),
      ret = Number(p.ret),
      end = Number(p.end);
    if (![cur, ret, end].every(Number.isFinite) || end <= cur || ret < cur) return rows;
    householdOf(p).members.forEach((m, i) => {
      if (!finite(m.amount) || Number(m.amount) <= 0) return;
      if (m.mode === 'years' && !finite(m.years)) return;
      const stop = m.mode === 'years' ? Math.min(end, ret + Number(m.years)) : end;
      if (stop <= ret) return;
      rows.expenses.push({
        label: `ค่าใช้จ่ายสมาชิกคนที่ ${i + 1} (${memberTypeName(m.type)})`,
        amount: Number(m.amount),
        start: ret,
        end: stop,
        basis: 'today',
        index: true,
        household: 'member'
      });
    });
    return rows;
  }
  // แทนที่แถวที่ระบบสร้างจากสมาชิกด้วยชุดใหม่ (แถวที่ผู้ใช้กรอกเองไม่ถูกแตะ)
  function syncHousehold(p) {
    householdOf(p);
    const rows = householdRows(p);
    for (const kind of ['expenses', 'incomes'])
      p[kind] = [...(p[kind] || []).filter(x => !x?.household), ...rows[kind]];
    return p;
  }

  const api = Object.freeze({
    LIMITS,
    PLAN,
    isNumber: finite,
    assetErrors,
    summarizeAssets,
    syncAssets,
    monthlyErrors,
    summarizeMonthly,
    syncMonthly,
    enableMonthly,
    applySesCategories,
    MISSING_AMOUNT,
    enableInflation,
    enableInvestment,
    normalizeMode,
    setPlanMode,
    sufficiency,
    enableSimpleSavings,
    inflationScenarios,
    healthErrors,
    healthPayment,
    monthlyAllocation,
    MAX_MEMBERS,
    MEMBER_TYPES,
    emptyHousehold,
    emptyMember,
    householdErrors,
    householdRows,
    syncHousehold
  });

  if (typeof module !== 'undefined') module.exports = api;
  else globalThis.RWPlanning = api;
})();
