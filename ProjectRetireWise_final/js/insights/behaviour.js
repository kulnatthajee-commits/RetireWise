// ส่วนแสดงผลกลุ่มพฤติกรรม K-Means และการเทียบกับคนไทยช่วงอายุเดียวกัน (Findex 2025)
(function () {
  'use strict';
  const B = typeof module !== 'undefined' ? require('./behaviour-kmeans.js') : RWBehaviour;
  const P = typeof module !== 'undefined' ? require('../core/planning.js') : RWPlanning;
  const finite = x =>
    (typeof x === 'number' || (typeof x === 'string' && x.trim() !== '')) &&
    Number.isFinite(Number(x));
  const num = x => (finite(x) ? Number(x) : null);
  const fmt = (n, d = 1) =>
    Number(n).toLocaleString('th-TH', { maximumFractionDigits: d, minimumFractionDigits: 0 });
  const pct = x => fmt(x * 100, 0) + '%';
  const esc = x =>
    String(x ?? '').replace(
      /[&<>"']/g,
      c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
    );

  // คำอธิบายกลุ่มและคำแนะนำ ใช้คำเดียวกับชื่อช่องในฟอร์ม (รายรับ ค่าใช้จ่าย เงินฝากธนาคาร หนี้สินคงเหลือ เงินออม)
  // go = ปุ่มพาไปจุดที่แก้ได้: step (ขั้นในฟอร์ม) · adjust (ลองปรับแผน) · tab (แท็บในหน้าผล)
  const GROUP_TEXT = {
    high_buffer: {
      desc: 'มีเงินเหลือหลังหักค่าใช้จ่าย มีเงินสำรองฉุกเฉินหลายเดือน และหนี้สินคงเหลือไม่สูงเมื่อเทียบกับรายรับ',
      advice: [
        // แสดงเฉพาะเมื่อเงินออมต่อเดือนเพียงพอตามแผนแล้ว (ถ้ายังไม่พอ ใช้คำแนะนำจากแผนแทน)
        { text: 'รักษาวินัยการออมเดิม และตรวจว่าเงินออมเพื่อเกษียณแยกจากเงินสำรองฉุกเฉินแล้ว', go: 'step2', when: 'enough' },
        // ถ้าเงินฝากนับในเงินออมเพื่อเกษียณของแผนอยู่แล้ว คำแนะนำนี้ซ้ำกับแผน จึงไม่แสดง
        { text: 'หากเงินฝากธนาคารมากกว่าที่ต้องใช้ยามฉุกเฉินมาก อาจพิจารณาแบ่งส่วนเกินไปเป็นเงินออมเพื่อเกษียณตามความเสี่ยงที่รับได้', go: 'adjust', when: 'depositNotCounted' }
      ]
    },
    thin_buffer: {
      desc: 'มีเงินเหลือหลังหักค่าใช้จ่าย แต่เงินสำรองฉุกเฉินยังน้อย หากมีเหตุฉุกเฉินอาจต้องถอนเงินออมเพื่อเกษียณ',
      advice: [
        { text: 'สร้างเงินสำรองฉุกเฉินควบคู่กับการออมเพื่อเกษียณ แนวทางทั่วไปแนะนำราว 3–6 เดือนของค่าใช้จ่าย', go: 'step2' },
        { text: 'ตั้งโอนอัตโนมัติจากเงินเหลือแต่ละเดือนเข้าบัญชีเงินฝากสำรอง เพื่อไม่ต้องถอนเงินออมเพื่อเกษียณก่อนกำหนด', go: 'step2' }
      ]
    },
    high_debt: {
      desc: 'หนี้สินคงเหลือสูงเมื่อเทียบกับรายรับทั้งปี เงินเหลือแต่ละเดือนจึงน้อย',
      advice: [
        { text: 'ตรวจว่าค่างวดจะผ่อนหมดก่อนอายุเกษียณหรือไม่ และกรอกอายุที่คาดว่าจะผ่อนหมดให้ครบ', go: 'step2' },
        { text: 'หนี้ที่มีดอกเบี้ยสูงควรจัดการก่อนเพิ่มเงินออมที่ได้ผลตอบแทนต่ำกว่าดอกเบี้ย', go: 'step2' }
      ]
    },
    spending_over_income: {
      desc: 'ค่าใช้จ่ายใกล้เคียงหรือเกินรายรับ จึงมีเงินเหลือสำหรับออมน้อย',
      advice: [
        { text: 'เปรียบเทียบค่าใช้จ่ายรายหมวดกับค่าใช้จ่ายเฉลี่ยครัวเรือนไทย เพื่อหาหมวดที่ลดได้', go: 'tab:expense' },
        { text: 'ตั้งเป้าให้มีเงินเหลือทุกเดือน แล้วค่อยเพิ่มเงินออมต่อเดือนในส่วนลองปรับแผน', go: 'adjust' }
      ]
    }
  };
  // แปลงข้อมูลในแผนเป็นอัตราส่วนแบบเดียวกับตอนเทรนโมเดล
  function features(plan) {
    const f = plan?.finance || {},
      missing = [];
    const income = num(f.income);
    let expense = null,
      family = 0,
      debtPay = num(f.debtPayment);
    if (plan?.monthlyMode === 'items') {
      const m = P.summarizeMonthly(plan);
      if (m.valid) {
        expense = m.expense;
        family = m.family;
        debtPay = m.debt;
      }
    }
    if (expense === null) expense = num(f.cashExpense);
    let deposits = num(f.bankDeposits);
    // รายการที่เลือกประเภท "เงินฝากธนาคาร" นับเป็นเงินฝาก แม้ยังกรอกสินทรัพย์ไม่ครบ
    if (
      deposits === null &&
      plan?.assetEntryMode === 'items' &&
      Array.isArray(plan.assetEntries) &&
      plan.assetEntries.some(r => r?.type === 'deposit')
    ) {
      const a = P.summarizeAssets(plan);
      if (a.valid) deposits = a.bankDeposits;
    }
    let debts = num(f.debts),
      debtAssumedZero = false;
    if (debts === null && debtPay === 0) {
      debts = 0;
      debtAssumedZero = true;
    }
    if (!(income > 0)) missing.push('รายรับต่อเดือน · ขั้น 2');
    if (!(expense > 0)) missing.push('ค่าใช้จ่ายในหัวข้อ "จัดสรรเงินรายเดือน" · ขั้น 2');
    if (deposits === null) missing.push('รายการรูปแบบ "เงินฝากธนาคาร" ในหัวข้อ "เงินออมปัจจุบัน" · ขั้น 2');
    if (debts === null) missing.push('หนี้สินคงเหลือทั้งหมด (มีค่างวดแต่ยังไม่ได้กรอก) · ขั้น 2');
    if (missing.length) return { missing };
    return {
      missing: [],
      raw: {
        surplus_ratio: (income - expense - family) / income,
        buffer_months: deposits / expense,
        debt_income: debts / (12 * income)
      },
      debtAssumedZero,
      income,
      expense,
      family,
      deposits,
      debts
    };
  }

  // คำถามง่ายๆ ที่ใช้อธิบายตัวเลข 3 ตัวของโมเดล
  // better = ทิศทางที่ดีกว่า ('high' = ยิ่งมากยิ่งดี, 'low' = ยิ่งน้อยยิ่งดี)
  const FEATURE_TEXT = {
    surplus_ratio: {
      label: 'เงินเหลือหลังหักค่าใช้จ่ายและเงินส่งให้ครอบครัว',
      unit: 'ของรายรับ',
      help: 'รายรับสุทธิต่อเดือน หักค่าใช้จ่ายและเงินส่งให้ครอบครัว ยังไม่หักค่างวดและเงินออม จึงต่างจาก "เงินคงเหลือ" ในแถบสรุปของฟอร์ม',
      show: x => pct(x),
      range: (a, b) => pct(a) + '–' + pct(b),
      better: 'high',
      tipBad: 'เงินเหลือหลังหักค่าใช้จ่ายน้อยกว่าคนในกลุ่ม ลองตรวจว่ามีค่าใช้จ่ายหมวดใดลดได้'
    },
    buffer_months: {
      label: 'เงินสำรองฉุกเฉิน',
      unit: 'เดือนของค่าใช้จ่าย',
      help: 'เงินฝากธนาคารในรายการเงินออมปัจจุบัน หารด้วยค่าใช้จ่ายต่อเดือน ไม่รวมเงินออมรูปแบบอื่น',
      show: x => fmt(x),
      range: (a, b) => fmt(a) + '–' + fmt(b) + ' เดือน',
      better: 'high',
      tipBad: 'เงินสำรองฉุกเฉินน้อยกว่าค่าทั่วไปของกลุ่ม แนวทางทั่วไปแนะนำให้มีเงินฝากราว 3–6 เดือนของค่าใช้จ่าย'
    },
    debt_income: {
      label: 'หนี้สินคงเหลือเทียบรายรับทั้งปี',
      unit: 'เท่า',
      help: 'หนี้สินคงเหลือทั้งหมด หารด้วยรายรับสุทธิทั้งปี เช่น 1 เท่า = ต้องใช้รายรับทั้งปีจึงจะชำระหนี้หมด ยิ่งน้อยยิ่งดี',
      show: x => fmt(x, 2),
      range: (a, b) => fmt(a, 2) + '–' + fmt(b, 2) + ' เท่า',
      better: 'low',
      tipBad: 'หนี้สินคงเหลือสูงกว่าคนในกลุ่ม ควรวางแผนให้ผ่อนหมดก่อนอายุเกษียณ'
    }
  };

  // หน่วยสั้นใต้แถบเทียบ
  const AXIS_UNIT = { surplus_ratio: '', buffer_months: ' เดือน', debt_income: ' เท่า' };

  // เทียบค่าของผู้ใช้กับช่วงที่คนส่วนใหญ่ในกลุ่มอยู่ (P25–P75)
  function compareToGroup(feature, value, low, high) {
    const better = FEATURE_TEXT[feature].better;
    if (value < low)
      return better === 'high'
        ? { label: 'น้อยกว่ากลุ่ม · ควรปรับ', tone: 'bad' }
        : { label: 'น้อยกว่ากลุ่ม · จุดแข็ง', tone: 'good' };
    if (value > high)
      return better === 'high'
        ? { label: 'มากกว่ากลุ่ม · จุดแข็ง', tone: 'good' }
        : { label: 'มากกว่ากลุ่ม · ควรปรับ', tone: 'bad' };
    return { label: 'ใกล้เคียงกลุ่ม', tone: 'same' };
  }

  const GO_BUTTON = {
    step2: '<button type="button" class="button small" data-action="edit-current" data-step="1">ตรวจในขั้น 2</button>',
    adjust: '<button type="button" class="button small" data-action="goto-adjust">ลองปรับแผน</button>',
    'tab:expense': '<button type="button" class="button small" data-action="result-tab" data-tab="expense">เทียบครัวเรือนไทย</button>'
  };
  // ปุ่ม "ลองออมเดือนละ ... บาท" ใช้ทดลองในส่วนลองปรับแผน (ยังไม่บันทึก)
  const goButton = go =>
    String(go).startsWith('try:')
      ? `<button type="button" class="button small" data-action="try-required-saving" data-amount="${Number(go.slice(4))}">ลองออมเดือนละ ${fmt(Number(go.slice(4)), 0)} บาท</button>`
      : GO_BUTTON[go] || '';

  // คำแนะนำจากตัวเลขในแผนของผู้ใช้เอง (ไม่ใช่จากกลุ่ม)
  // opts.needed = เงินออมต่อเดือนที่ต้องการตามสูตร (ปัดขึ้นเป็นบาทเต็ม) ใช้เทียบกับเงินคงเหลือแต่ละเดือน
  function planAdvice(plan, x, groupKey, opts) {
    const out = [],
      m = P.summarizeMonthly(plan),
      mon = finite(plan.mon) ? Number(plan.mon) : m.valid ? m.retirement : 0,
      needed = Number.isFinite(opts.needed) ? opts.needed : null,
      extra = needed === null ? null : Math.max(0, needed - mon),
      surplus = x.income - x.expense - x.family,
      remaining = m.valid ? x.income - m.total : null,
      baht = n => fmt(Math.round(n), 0) + ' บาท';
    // 1) ค่าใช้จ่ายเกินรายรับ: กลุ่ม "ออมได้" มาจากเงินสำรองที่สูง ไม่ได้มาจากเงินเหลือ
    if (surplus <= 0)
      out.push({
        text:
          `${x.family > 0 ? 'ค่าใช้จ่ายและเงินส่งให้ครอบครัวรวม' : 'ค่าใช้จ่ายรวม'} ${baht(x.expense + x.family)} เท่ากับหรือเกินรายรับ ${baht(x.income)} ` +
          (groupKey === 'high_buffer' ? 'ที่อยู่กลุ่มนี้เพราะมีเงินสำรองฉุกเฉินสูง ไม่ใช่เพราะมีเงินเหลือ ' : '') +
          'ควรลดค่าใช้จ่ายให้มีเงินเหลือทุกเดือนก่อนเพิ่มเงินออม',
        go: 'tab:expense',
        warn: true
      });
    // 2) เงินออมต่อเดือนยังไม่พอ: เทียบกับเงินคงเหลือที่ยังไม่ได้จัดสรร
    if (extra > 0) {
      if (remaining !== null && remaining >= extra)
        out.push({
          text: `มีเงินคงเหลือเดือนละ ${baht(remaining)} แต่ออมเพื่อเกษียณ ${baht(mon)} ถ้าแบ่งเงินคงเหลือไปออมเพิ่มอีก ${baht(extra)} (รวมเป็น ${baht(needed)}) เงินออมจะเพียงพอตามแผน`,
          go: 'try:' + needed,
          warn: true
        });
      else if (remaining !== null && remaining > 0)
        out.push({
          text: `มีเงินคงเหลือเดือนละ ${baht(remaining)} แต่แผนนี้ต้องออมเพิ่ม ${baht(extra)} แม้นำเงินคงเหลือทั้งหมดไปออม (รวมเป็น ${baht(mon + remaining)}) ก็ยังไม่พอ ลองดูผลแล้วปรับด้านอื่นร่วมด้วยในส่วนลองปรับแผน เช่น เลื่อนอายุเกษียณ หรือลดค่าใช้จ่ายหลังเกษียณต่อเดือน`,
          go: 'try:' + Math.round(mon + remaining),
          warn: true
        });
      else if (surplus > 0)
        out.push({
          text: `รายการรายเดือนใช้รายรับหมดแล้ว แผนนี้ต้องออมเพิ่ม ${baht(extra)} ต่อเดือน ลองลดค่าใช้จ่ายหรือค่างวดบางรายการ หรือปรับอายุเกษียณในส่วนลองปรับแผน`,
          go: 'adjust',
          warn: true
        });
    }
    // 3) เงินฝากก้อนเดียวกันนับทั้งเป็นเงินสำรองฉุกเฉินและเงินออมเพื่อเกษียณ
    const rows = Array.isArray(plan.assetEntries) ? plan.assetEntries : [],
      counted = rows
        .filter(r => r && ['cash', 'deposit'].includes(r.type))
        .reduce((t, r) => t + (finite(r.balance) ? Number(r.balance) : 0), 0);
    if (counted > 0 && x.expense > 0) {
      out.push({
        text:
          `เงินฝาก ${baht(counted)} นับเป็นทั้งเงินสำรองฉุกเฉินและเงินออมเพื่อเกษียณในแผนนี้ ` +
          `ถ้าต้องดึงมาใช้ยามฉุกเฉิน เงินเกษียณจะลดลง ควรมีเงินสำรองแยกไว้ 3–6 เดือนของค่าใช้จ่าย (${fmt(x.expense * 3, 0)}–${baht(x.expense * 6)})`
      });
    }
    return { items: out, enough: extra === 0, depositCounted: counted > 0 };
  }

  // สิ่งที่ควรทำควบคู่กับการปรับแผน (แสดงในส่วน "ลองปรับแผน" ของหน้าผล)
  // ตัดคำแนะนำเรื่องเงินออมต่อเดือน (ซ้ำกับทางเลือกเพิ่มเงินออม) และคำแนะนำที่พูดเรื่องเดียวกันซ้ำ
  function nextSteps(plan, model, opts = {}) {
    if (!model || !B) return [];
    const x = features(plan);
    if (x.missing.length) return [];
    const result = B.predict(model, x.raw),
      group = result.profile,
      text = GROUP_TEXT[result.key] || { advice: [] };
    const mine = planAdvice(plan, x, result.key, opts),
      items = mine.items.filter(a => !String(a.go).startsWith('try:') && a.go !== 'adjust');
    for (const f of B.FEATS) {
      const [low, , high] = group.median_iqr_raw[f],
        you = x.raw[f],
        better = FEATURE_TEXT[f].better;
      const bad =
        f === 'buffer_months' ? you < 3 : better === 'high' ? you < low : you > high;
      if (bad) items.push({ text: FEATURE_TEXT[f].tipBad, go: 'step2', warn: true });
    }
    const groupAdvice = text.advice.filter(
      a => (a.when !== 'enough' || mine.enough) && (a.when !== 'depositNotCounted' || !mine.depositCounted)
    );
    items.push(...groupAdvice.slice(0, items.length ? 1 : 2));
    // ตัดข้อที่ซ้ำเรื่องเดียวกัน (เช่น เงินสำรอง 3–6 เดือน พูดซ้ำทั้งจากตัวเลขและจากกลุ่ม)
    const topic = t => (/3–6 เดือน|เงินสำรอง/.test(t) ? 'buffer' : /หนี้|ค่างวด/.test(t) ? 'debt' : /ค่าใช้จ่าย/.test(t) ? 'spend' : t);
    const seen = new Set();
    return items.filter(a => (seen.has(topic(a.text)) ? false : seen.add(topic(a.text)))).slice(0, 3);
  }

  // opts.reserveMedian = ค่ากลางเงินสำรองฉุกเฉินของทุกครัวเรือนในข้อมูล Townsend (รวมไว้ในการ์ดเดียว)
  function groupSection(plan, model, report, level, opts = {}) {
    if (!model || !B) return '';
    const x = features(plan);
    if (x.missing.length)
      return (
        `<section class="card behaviour-card bh2"><h3>ยังจัดกลุ่มพฤติกรรมการเงินไม่ได้</h3>` +
        `<p>ต้องกรอกข้อมูลอีก ${x.missing.length} รายการ ระบบไม่เดาค่าแทนช่องที่ว่าง</p>` +
        `<ul class="behaviour-missing">${x.missing.map(m => `<li>${esc(m)}</li>`).join('')}</ul>` +
        `<button class="button small" data-action="edit-current" data-step="1">กรอกในขั้น 2</button>` +
        `</section>`
      );
    const result = B.predict(model, x.raw);
    const group = result.profile,
      text = GROUP_TEXT[result.key] || { desc: '', advice: [] };
    const outside = result.status === 'outside_reference';

    const warnings = [];
    const cards = B.FEATS.map(f => {
      // ไม่มีเงินส่งให้ครอบครัว: ไม่พูดถึงเงินส่งให้ครอบครัวในชื่อและคำอธิบาย (สูตรเหมือนเดิม เพราะยอดเป็น 0)
      const base = FEATURE_TEXT[f],
        noFamily = f === 'surplus_ratio' && !(x.family > 0),
        t = noFamily
          ? { ...base, label: 'เงินเหลือหลังหักค่าใช้จ่าย', help: base.help.replace('หักค่าใช้จ่ายและเงินส่งให้ครอบครัว', 'หักค่าใช้จ่าย') }
          : base,
        [low, , high] = group.median_iqr_raw[f],
        you = x.raw[f],
        verdict =
          f === 'buffer_months' && you >= 6 && you < low
            ? { label: 'เกินเกณฑ์แนะนำแล้ว · น้อยกว่ากลุ่ม', tone: 'same' }
            : f === 'buffer_months' && you < 3
              ? // ใกล้เคียงกลุ่มแต่ยังต่ำกว่าเกณฑ์แนะนำ 3 เดือน ไม่ควรขึ้นว่าปกติ
                { label: you < low ? 'น้อยกว่ากลุ่ม · ควรปรับ' : 'ต่ำกว่าเกณฑ์แนะนำ 3 เดือน', tone: 'bad' }
              : compareToGroup(f, you, low, high);
      // เงินสำรองเกิน 6 เดือนแล้ว แม้น้อยกว่ากลุ่มก็ไม่ใช่สิ่งที่ต้องแก้ จึงไม่ขึ้นในสิ่งที่ควรทำต่อ
      if (verdict.tone === 'bad' && !(f === 'buffer_months' && you >= 6)) warnings.push({ text: t.tipBad, go: 'step2' });
      // แถบช่วง: ส่วนสีเข้ม = ช่วงที่คนในกลุ่มส่วนใหญ่อยู่ (P25–P75) จุด = ค่าของคุณ
      const lo = Math.min(0, you, low),
        // เงินสำรอง: แสดงแกนถึงอย่างน้อย 6.5 เดือน เพื่อให้เห็นช่วงเกณฑ์แนะนำ 3–6 เดือน
        hi = Math.max(high * 1.25, you * 1.1, low + 1e-6, f === 'buffer_months' ? 6.5 : 0),
        at = v => (((Math.min(Math.max(v, lo), hi) - lo) / (hi - lo)) * 100).toFixed(1);
      const extra =
        f === 'buffer_months'
          ? `<p class="bh2-extra">${Number.isFinite(opts.reserveMedian) ? `ค่ากลางของทุกครัวเรือนในข้อมูล ${fmt(opts.reserveMedian)} เดือน` : ''}</p>`
          : f === 'debt_income'
            ? '<p class="bh2-extra">ยิ่งน้อยยิ่งดี</p>'
            : '';
      return (
        `<div class="bh2-metric ${verdict.tone}">` +
        `<p class="bh2-label">${t.label}</p>` +
        `<p class="bh2-value"><strong>${t.show(you)}</strong> <span>${t.unit}</span></p>` +
        `<span class="bh-badge ${verdict.tone}">${verdict.label}</span>` +
        // แถบเทียบ: ป้าย "คุณ" เหนือจุด · ช่วงสีทอง = คนส่วนใหญ่ในกลุ่ม · ช่วงสีเขียว = เกณฑ์แนะนำ (เฉพาะเงินสำรอง) · ตัวเลขต่ำสุด/สูงสุดใต้แถบ
        `<div class="rx-chart" role="img" aria-label="${esc(t.label)} ของคุณ ${t.show(you)} ${t.unit} · คนในกลุ่มส่วนใหญ่ ${t.range(low, high)}">` +
        `<span class="rx-you${Number(at(you)) < 12 ? ' edge-l' : Number(at(you)) > 88 ? ' edge-r' : ''}" style="left:${at(you)}%">คุณ ${t.show(you)}</span>` +
        `<div class="rx-range">` +
        (f === 'buffer_months' && hi > 3
          ? `<i class="rx-goal" style="left:${at(3)}%;width:${(at(Math.min(6, hi)) - at(3)).toFixed(1)}%"></i>`
          : '') +
        `<i class="rx-band" style="left:${at(low)}%;width:${(at(high) - at(low)).toFixed(1)}%"></i>` +
        `<i class="rx-dot" style="left:${at(you)}%"></i></div>` +
        `<div class="rx-axis"><span>${t.show(lo)}${AXIS_UNIT[f]}</span><span>${t.show(hi)}${AXIS_UNIT[f]}</span></div></div>` +
        `<ul class="rx-legend"><li><i class="k-band"></i>คนส่วนใหญ่ในกลุ่ม ${t.range(low, high)}</li>` +
        (f === 'buffer_months' ? `<li><i class="k-goal"></i>เกณฑ์แนะนำ 3–6 เดือน</li>` : '') +
        `</ul>${extra}` +
        `<details class="bh2-help"><summary>อธิบายเพิ่มเติม</summary><p>${t.help}</p></details>` +
        `</div>`
      );
    }).join('');

    const allGroups = model.profiles
      .map(
        p =>
          `<div class="bh-group ${p.key === result.key ? 'mine' : ''}">` +
          `${p.key === result.key ? '<span class="bh-mine">กลุ่มของคุณ</span>' : ''}` +
          `<b>${esc(p.name_th)}</b><small>${fmt(p.train_share_hh_weighted * 100, 0)}% ของครัวเรือน</small>` +
          `<p>${esc((GROUP_TEXT[p.key] || {}).desc || '')}</p></div>`
      )
      .join('');
    const rep = report || {};
    // ลำดับ: คำแนะนำจากแผนของผู้ใช้ → จุดที่ต่างจากกลุ่ม → คำแนะนำของกลุ่ม (ไม่เกิน 4 ข้อ)
    const mine = planAdvice(plan, x, result.key, opts),
      groupAdvice = text.advice.filter(
        a => (a.when !== 'enough' || mine.enough) && (a.when !== 'depositNotCounted' || !mine.depositCounted)
      ),
      steps = [...mine.items, ...warnings, ...(warnings.length || mine.items.length ? groupAdvice.slice(0, 1) : groupAdvice)].slice(0, 4);
    const total = rep.split_households
      ? rep.split_households.train + rep.split_households.test
      : null;

    return (
      `<section class="card behaviour-card bh2">` +
      (outside
        ? `<div class="notice">ตัวเลขของคุณไม่ใกล้เคียงกลุ่มใดในข้อมูลมากนัก จึงแสดงกลุ่มที่ใกล้ที่สุดเพื่อเปรียบเทียบเท่านั้น</div>`
        : '') +
      `<div class="bh2-summary"><p class="hint">พฤติกรรมการเงินของคุณใกล้เคียงกับกลุ่ม${outside ? ' (ใกล้ที่สุด)' : ''}</p>` +
      `<h3>${esc(group.name_th)} <small>· 1 ใน ${model.profiles.length} กลุ่ม</small></h3>` +
      `<p>${esc(text.desc)}</p></div>` +
      // กลุ่มทั้ง 4 และความต่างจากระดับความพร้อม แสดงก่อนตัวเลขเทียบกับกลุ่ม
      `<div class="bh2-groups">` +
      (level
        ? `<p>กลุ่มนี้ดูการใช้เงินตอนนี้ ส่วนระดับความพร้อม (${esc(level)}) ดูว่าเงินออมพอหลังเกษียณหรือไม่ จึงอาจต่างกันได้</p>`
        : '') +
      `<div class="bh-group-grid">${allGroups}</div>` +
      `<p class="hint">ข้อมูลอ้างอิงเป็นครัวเรือนชนบทในอดีต ไม่ใช่ตัวแทนทั้งประเทศ · กลุ่มไม่ได้เรียงจากดีไปแย่</p></div>` +
      `<div class="bh2-metrics">${cards}</div>` +
      (x.debtAssumedZero
        ? '<p class="hint">ไม่มีค่างวดในแผนและไม่ได้กรอกหนี้สินคงเหลือทั้งหมด จึงคิดหนี้สินคงเหลือเป็น 0</p>'
        : '') +
      `<details class="bh2-about"><summary>เกี่ยวกับการจัดกลุ่ม</summary>` +
      `<p>จัดกลุ่มด้วยวิธี K-Means โดยแบ่งครัวเรือนไทยที่ใช้เงินคล้ายกันเป็น ${model.profiles.length} กลุ่ม จากบัญชีการเงินรายเดือนของครัวเรือนจริง` +
      `${total ? ` ${fmt(total, 0)} ครัวเรือน` : ''}${rep.split_households ? ` (ใช้สร้างโมเดล ${fmt(rep.split_households.train, 0)} ครัวเรือน และทดสอบ ${fmt(rep.split_households.test, 0)} ครัวเรือน)` : ''}</p>` +
      `<div class="source-foot"><span class="source-chip">Townsend Thai Monthly Survey · โมเดล RetireWise</span></div>` +
      `</details></section>`
    );
  }

  function peerGroup(findex, age) {
    return (
      findex?.groups?.find(g => age >= g.age_min && (g.age_max === null || age <= g.age_max)) ||
      null
    );
  }
  // ชื่อตัวชี้วัด Findex แบบภาษาง่าย
  const PEER_TEXT = {
    saved_old_age: 'ออมเงินไว้ใช้ยามชรา',
    worry_old_age: 'กังวลเรื่องเงินยามชรามากที่สุด',
    saved_any: 'มีการออมเงินรูปแบบใดก็ได้',
    borrowed: 'กู้หรือยืมเงิน'
  };

  function peerSection(plan, findex) {
    if (!findex || findex.schema_version !== 1) return '';
    const age = num(plan?.cur);
    const g = age === null ? null : peerGroup(findex, age);
    if (!g) return '';
    const range = g.age_max === null ? `${g.age_min} ปีขึ้นไป` : `${g.age_min}–${g.age_max} ปี`;
    const rows = ['saved_old_age', 'worry_old_age', 'saved_any', 'borrowed']
      .map(
        k =>
          `<tr><th scope="row">${PEER_TEXT[k] || esc(findex.labels[k])}</th><td><b>${fmt(g.indicators[k].percent, 0)}%</b></td><td>${fmt(findex.national[k], 0)}%</td></tr>`
      )
      .join('');
    return (
      `<section class="card peer-card bh2-peer"><h3>เทียบกับคนไทยอายุ ${range}</h3>` +
      `<div class="table-wrap"><table class="bh2-peer-table"><thead><tr><th scope="col">ตัวชี้วัด</th><th scope="col">อายุ ${range}</th><th scope="col">ทั้งประเทศ</th></tr></thead><tbody>${rows}</tbody></table></div>` +
      `<div class="source-foot"><span class="source-chip">ธนาคารโลก Global Findex 2025 (สำรวจปี 2024)</span>` +
      `</div></section>`
    );
  }

  // ส่วน "ค่าใช้จ่ายหลังเกษียณ เทียบครัวเรือนไทย" เรียงจากข้อสรุป → ตัวเลขรายหมวด (ไม่มีข้อความเตือน)
  function sesSection(plan, data, SES) {
    let a;
    try {
      a = SES.analyze(plan, data);
    } catch (_) {
      return '';
    }
    if (!a || a.status === 'unavailable') return '';
    let pos = null;
    try {
      pos = SES.expensePosition(plan, data);
    } catch (_) {}

    // 1) ข้อสรุป: เป้าค่าใช้จ่ายอยู่ช่วงไหนของครัวเรือนไทย
    let summary = '';
    if (pos && Array.isArray(pos.rows) && pos.band && pos.amount) {
      const rows = pos.rows.filter(r => r.share > 0),
        total = rows.reduce((t, r) => t + r.share, 0);
      summary =
        `<h3 class="card-title">ค่าใช้จ่ายหลังเกษียณต่อเดือน ${fmt(pos.amount, 0)} บาท อยู่ในช่วงเดียวกับครัวเรือนไทย ${fmt(pos.band.share, 0)}%</h3>` +
        `<p class="ses-lead">คือกลุ่มครัวเรือนที่ใช้จ่ายเดือนละ <b>${esc(pos.band.label_th)}</b> (${esc(pos.groupLabel || 'ทั่วประเทศ')})</p>` +
        `<div class="ses-bands" role="img" aria-label="สัดส่วนครัวเรือนตามช่วงค่าใช้จ่าย">${rows
          .map(
            r =>
              `<div class="ses-band ${r.id === pos.band.id ? 'mine' : ''}" style="flex:${((r.share / total) * 100).toFixed(2)}" title="${esc(r.label_th)} ${fmt(r.share, 1)}%">` +
              (r.share >= 6 ? `<b>${fmt(r.share, 0)}%</b><small>${esc(r.label_th)}</small>` : '') +
              `</div>`
          )
          .join('')}</div>` +
        `<p class="hint">ช่องสีทอง = ช่วงเดียวกับค่าใช้จ่ายหลังเกษียณของคุณ</p>`;
    }

    // บอกว่าตัวเลขครัวเรือนในส่วนนี้มาจากพื้นที่ไหน (ตามที่ผู้ใช้เลือกในแบบฟอร์ม)
    const area = esc(a.group?.label_th || 'ทั่วประเทศ');
    const regionNote =
      a.selection === 'region'
        ? `<p class="ses-region-note">ตัวเลขครัวเรือนในส่วนนี้ใช้ข้อมูลของ<b>${area}</b> ตามพื้นที่อาศัยที่คุณเลือกในขั้น 2 ถ้าเปลี่ยนพื้นที่ ตัวเลขจะเปลี่ยนตาม</p>`
        : `<p class="ses-region-note">ใช้<b>ค่าเฉลี่ยทั้งประเทศ</b> เลือกพื้นที่อาศัยได้ในขั้น 2</p>`;

    // 2) ค่าใช้จ่ายรายหมวดของครัวเรือนไทย (และของคุณ ถ้าแยกหมวดไว้)
    const cats = (a.categories || []).filter(c => Number.isFinite(c.reference) && c.reference > 0);
    const hasOwn = cats.some(c => c.own !== null);
    const table = cats.length
      ? `<div class="ses-cats"><h4>ครัวเรือนไทยใช้จ่ายหมวดไหนเท่าไร</h4>` +
        `<table class="ses-table"><thead><tr><th>หมวด</th><th>ครัวเรือนไทยเฉลี่ย</th>${hasOwn ? '<th>ของคุณ</th>' : ''}</tr></thead><tbody>${cats
          .map(
            c =>
              `<tr><td>${esc(c.label)}</td><td>${fmt(c.reference, 0)}</td>${hasOwn ? `<td>${c.own === null ? '—' : fmt(c.own, 0)}</td>` : ''}</tr>`
          )
          .join('')}</tbody></table>` +
        `<p class="hint">${hasOwn ? 'บาท/เดือน · ' : 'บาท/เดือน · ใช้เป็นรายการเช็กว่ามีหมวดไหนลืมนับ ถ้าแยกค่าใช้จ่ายเป็นหมวดในขั้นที่ 2 จะเห็นยอดของคุณเทียบด้วย · '}ค่าเฉลี่ยรวมทุกวัย ไม่ใช่เกณฑ์ว่าควรใช้เท่าไร</p></div>`
      : '';

    return (
      `<section class="card ses-card"><p class="eyebrow">ค่าใช้จ่ายเฉลี่ยครัวเรือนไทย · สำนักงานสถิติแห่งชาติ ปี 2568</p>` +
      regionNote +
      summary +
      `<div class="ses-columns">${table}</div>` +
      `<div class="source-foot"><span class="source-chip">สำนักงานสถิติแห่งชาติ · SES 2568</span></div>` +
      `</section>`
    );
  }
  // แท็บพฤติกรรมการเงิน: เฉพาะกลุ่มของผู้ใช้ (ส่วนเทียบคนไทยวัยเดียวกันอยู่ในแท็บเทียบครัวเรือนไทย)
  function render(plan, model, report, level, opts = {}) {
    return `<div class="behaviour-lenses bh2-wrap">${groupSection(plan, model, report, level, opts)}</div>`;
  }
  const api = Object.freeze({
    features,
    groupSection,
    nextSteps,
    goButton,
    peerSection,
    sesSection,
    render
  });

  if (typeof module !== 'undefined') module.exports = api;
  else globalThis.RWBehaviourLens = api;
})();
