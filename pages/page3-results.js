// หน้า 3 — ผลและทางเลือก (#results)
// สรุประดับความพร้อม กราฟเงินคงเหลือ และข้อมูลอ้างอิง
'use strict';

function currentPlan() {
  const p = active();
  if (!p) return null;
  const source = selectedVersion(p).inp;
  if (!state.lever) return source;
  return withLever(source, state.lever);
}

// แผนทดลอง: ถ้าเลื่อนอายุเกษียณ ต้องสร้างแถวบำนาญ/สมาชิกครอบครัวใหม่ตามอายุนั้น
function withLever(source, lever) {
  const q = {
    ...clone(source),
    ...lever,
    ...(lever.mon !== undefined ? { futureSavingOverride: true } : {})
  };
  if (lever.exp !== undefined) q.retirementExpenseBase = Number(lever.exp);
  // เพิ่มเงินต้น (เงินออมก้อนที่มีตอนนี้): ถ้าแผนเก็บเงินออมเป็นรายการ ให้เพิ่มเป็นรายการใหม่ ไม่เช่นนั้นบวกเข้ายอดรวม
  if (lever.savAdd !== undefined) {
    const add = Math.max(0, Number(lever.savAdd) || 0);
    delete q.savAdd;
    if (add > 0) {
      if (q.assetEntryMode === 'items')
        (q.assetEntries ||= []).push({ label: 'เงินต้นที่เพิ่ม (จากการปรับแผน)', type: 'deposit', balance: add, retirementAmount: add, excludeFromRetirement: false });
      else q.sav = Number(q.sav || 0) + add;
    }
  }
  if (lever.ret !== undefined) {
    RWPlanning.syncHousehold(q);
    RWCareer.syncCareer(q);
  }
  return q;
}

// กรณีอายุยืนกว่าแผน: ใช้ตัวเลขเดิมทุกอย่าง เปลี่ยนเฉพาะอายุสิ้นสุดแผนเป็น 95 ปี
const LONGEVITY_AGE = 95;
function longevityCase(p) {
  if (!(Number(p.end) < LONGEVITY_AGE) || !(Number(p.ret) > Number(p.cur) || Number(p.ret) === Number(p.cur))) return null;
  try {
    const q = clone(p);
    q.end = LONGEVITY_AGE;
    RWPlanning.syncHousehold(q);
    RWCareer.syncCareer(q);
    const base = Finance.calculate(p),
      result = Finance.calculate(q);
    return { q, base, result, needed: neededSaving(q) };
  } catch {
    return null;
  }
}

function longevitySection(p) {
  const x = longevityCase(p);
  if (!x) return '';
  const more = x.base.required > 0 ? (x.result.required / x.base.required - 1) * 100 : null;
  return (
    `<div class="longevity-case"><h3>ถ้าอายุยืนถึง ${LONGEVITY_AGE} ปี</h3>` +
    `<p class="hint">ลองเปลี่ยนเฉพาะอายุที่ใช้เงินถึง จาก ${p.end} เป็น ${LONGEVITY_AGE} ปี ตัวเลขอื่นในแผนเท่าเดิม</p>` +
    `<div class="longevity-stats">` +
    `<div><span>เงินที่ต้องมี ณ วันเกษียณ</span><b>${money(x.result.required)} บาท</b>` +
    `<small>${more === null ? '' : (more >= 0 ? '+' : '') + fmt(more, 1) + '% จากแผนของคุณ'}</small></div>` +
    `<div><span>เงินออมหมดเมื่ออายุ</span><b>${x.result.firstShortfall === null ? 'พอใช้ตลอดแผน' : ageText(x.result.firstShortfall)}</b>` +
    `<small>แผนของคุณ: ${x.base.firstShortfall === null ? 'พอใช้ตลอดแผน' : ageText(x.base.firstShortfall)}</small></div>` +
    `<div><span>ต้องออมเดือนละ</span><b>${Number.isFinite(x.needed) ? money(x.needed) + ' บาท' : '—'}</b>` +
    `<small>ตอนนี้ออมเดือนละ ${money(p.mon)} บาท</small></div>` +
    `</div></div>`
  );
}

// อัตราเงินเฟ้อเริ่มต้นของเครื่องคำนวณเงินเกษียณ ตลาดหลักทรัพย์แห่งประเทศไทย (SET)
const SET_INFLATION = 3;

// กรณีเงินเฟ้อไม่เป็นไปตามที่คาด: เปลี่ยนเฉพาะอัตราเงินเฟ้อ ±1 จุด ตัวเลขอื่นในแผนเท่าเดิม
// ค่าใช้จ่ายเดือนแรกหลังเกษียณ = ค่าใช้จ่ายที่กรอก (ค่าเงินปีนี้) × (1 + เงินเฟ้อ)^(จำนวนปีถึงเกษียณ + 1/12)
function inflationComparison(p) {
  const months = (Number(p.ret) - Number(p.cur)) * 12,
    year = new Date().getFullYear() + 543,
    years = Number(p.ret) - Number(p.cur);
  const rows = RWPlanning.inflationScenarios(p).map(x => {
    const first = Finance.buildSchedule(x.plan).schedule[months].expense;
    return {
      ...x,
      result: Finance.calculate(x.plan),
      firstExpense: first,
      // แปลงกลับเป็นค่าเงินปีนี้ (ทุกกรณีควรได้เท่ากัน = ระดับการใช้ชีวิตเดียวกัน)
      todayExpense: first / Math.pow(1 + x.rate / 100, (months + 1) / 12)
    };
  });
  const base = rows[1];
  const stat = (label, value, note = '') =>
    `<div class="sc-stat"><span>${label}</span><b>${value}</b>${note ? `<small>${note}</small>` : ''}</div>`;
  const pct = (x, y) => (y > 0 ? (x >= y ? '+' : '') + fmt((x / y - 1) * 100, 1) + '%' : '');
  const label = { good: 'เงินเฟ้อต่ำกว่าที่คาด', base: 'ตามแผนของคุณ', bad: 'เงินเฟ้อสูงกว่าที่คาด' };
  return (
    `<section class="card" id="inflation-comparison"><h2>ถ้าเงินเฟ้อไม่เป็นไปตามที่คาด</h2>` +
    `<p class="hint">ลองเปลี่ยนเฉพาะอัตราเงินเฟ้อ ขึ้นหรือลง 1% ต่อปี ตัวเลขอื่นในแผนเท่าเดิม</p>` +
    `<div class="inflation-cards">${rows
      .map(
        x =>
          `<div class="scenario-card ${x.id}"><span>${label[x.id] || x.label}</span><strong>เงินเฟ้อ ${fmt(x.rate, 1)}% ต่อปี</strong>` +
          // 3% เป็นค่าเริ่มต้นของเครื่องคำนวณเงินเกษียณของ SET ใช้เทียบผลกับ SET ได้
          (Number(x.rate) === SET_INFLATION ? `<small>เท่ากับค่าเริ่มต้นของเครื่องคำนวณเงินเกษียณ SET</small>` : '') +
          stat(
            'ค่าใช้จ่ายต่อเดือนตอนเริ่มเกษียณ',
            `${money(x.firstExpense)} บาท`,
            `เท่ากับ ${money(x.todayExpense)} บาทในค่าเงินปี ${year}${x.id === 'base' ? '' : ` · ${pct(x.firstExpense, base.firstExpense)} จากแผนของคุณ`}`
          ) +
          stat(
            'เงินที่ต้องมี ณ วันเกษียณ',
            `${money(x.result.required)} บาท`,
            x.id === 'base' ? '' : `${pct(x.result.required, base.result.required)} จากแผนของคุณ`
          ) +
          stat('เงินออมหมดเมื่ออายุ', x.result.firstShortfall === null ? 'พอใช้ตลอดแผน' : ageText(x.result.firstShortfall)) +
          `</div>`
      )
      .join('')}</div>` +
    `<p class="hint sc-explain">ค่าใช้จ่ายที่คุณกรอก ${money(base.todayExpense)} บาท/เดือน คิดเป็นค่าเงินปี ${year} อีก ${years} ปีเมื่อถึงวันเกษียณ ` +
    `ของที่ซื้อได้เท่าเดิมจะต้องใช้ ${money(base.firstExpense)} บาท (เงินเฟ้อ ${fmt(base.rate, 1)}% ต่อปี)<br>ช่วง ±1% อิงกรอบเป้าหมายเงินเฟ้อของ ธปท. เป็นการทดสอบ ไม่ใช่การพยากรณ์</p>` +
    longevitySection(p) +
    `</section>`
  );
}

// เงินออมต่อเดือนที่ต้องการ ปัดขึ้นเป็นบาทเต็ม ใช้ค่าเดียวกันทั้งหน้า (การ์ด กราฟ และแนวทางปรับแผน)
// ===== ตัวชี้วัดเพิ่มเติมจากแผนของผู้ใช้ (ไม่ใช่จากโมเดลกลุ่ม) =====
// 1) อัตราทดแทนรายได้: รายได้หลังเกษียณ (บำนาญ เบี้ยยังชีพ รายได้อื่น) จ่ายค่าใช้จ่ายเดือนแรกหลังเกษียณได้กี่ %
function replacementRate(p) {
  try {
    const b = Finance.buildSchedule(clone(p));
    const row = b.schedule[b.R];
    if (!row || !(row.expense > 0)) return null;
    return { income: row.income, expense: row.expense, rate: row.income / row.expense };
  } catch {
    return null;
  }
}

// 2) ต้นทุนของการรอ: ถ้าเริ่มออมช้าไป 5 / 10 ปี ต้องออมเดือนละเท่าไร
function waitingCost(p) {
  const now = Finance.requiredContribution(clone(p));
  if (!Number.isFinite(now)) return null;
  const years = Number(p.ret) - Number(p.cur);
  const rows = [5, 10]
    .filter(d => d < years)
    .map(d => ({ d, v: Finance.requiredContribution(clone(p), { delayYears: d }) }))
    .filter(x => x.v !== null);
  return rows.length ? { now: Math.ceil(now), rows } : null;
}

function planIndicators(p) {
  const r = replacementRate(p),
    w = Number(p.ret) > Number(p.cur) ? waitingCost(p) : null;
  if (!r && !w) return '';
  const cards = [];
  if (r) {
    const pct = Math.max(0, Math.min(100, r.rate * 100)),
      gap = Math.max(0, r.expense - r.income);
    cards.push(
      `<div class="pi-card"><p class="pi-label">อัตราทดแทนรายได้หลังเกษียณ</p>` +
        `<p class="pi-value"><strong>${fmt(r.rate * 100, 0)}%</strong> <span>ของค่าใช้จ่ายเดือนแรกหลังเกษียณ</span></p>` +
        `<div class="pi-split" aria-hidden="true"><i class="pi-income" style="width:${pct.toFixed(1)}%"></i></div>` +
        `<ul class="pi-list">` +
        `<li><span class="pi-dot income"></span>บำนาญ เบี้ยยังชีพ และรายได้อื่น <b>${money(r.income)} บาท/เดือน</b></li>` +
        `<li><span class="pi-dot saving"></span>ส่วนที่ต้องใช้จากเงินออม <b>${money(gap)} บาท/เดือน</b></li>` +
        `</ul>` +
        `<p class="hint">คิดจากเดือนแรกที่อายุ ${p.ret} ปี (ยอดเงินในปีนั้น ปรับเงินเฟ้อแล้ว) ${
          r.rate >= 1 ? 'รายได้หลังเกษียณครอบคลุมค่าใช้จ่ายทั้งหมดแล้ว' : 'ยิ่งสูง ยิ่งพึ่งเงินออมน้อยลง'
        }</p></div>`
    );
  }
  if (w) {
    const items = [
      `<li><span>เริ่มออมตอนนี้ (อายุ ${p.cur} ปี)</span><b>${money(w.now)} บาท/เดือน</b></li>`,
      ...w.rows.map(x =>
        Number.isFinite(x.v)
          ? `<li><span>เริ่มช้าไป ${x.d} ปี (อายุ ${Number(p.cur) + x.d} ปี)</span><b>${money(Math.ceil(x.v))} บาท/เดือน</b>` +
            `<small>${w.now > 0 ? `${fmt(Math.ceil(x.v) / w.now, 1)} เท่าของตอนนี้` : `+${money(Math.ceil(x.v))} บาท`}</small></li>`
          : `<li><span>เริ่มช้าไป ${x.d} ปี</span><b>ออมเท่าไรก็ไม่พอ</b></li>`
      )
    ].join('');
    cards.push(
      `<div class="pi-card"><p class="pi-label">ต้นทุนของการรอ</p>` +
        `<p class="pi-sub">เงินออมต่อเดือนที่ต้องใช้ ถ้าเริ่มออมช้าลง (ตัวเลขอื่นในแผนเท่าเดิม)</p>` +
        `<ul class="pi-wait">${items}</ul>` +
        `<p class="hint">${w.now === 0 ? 'ตอนนี้แผนเพียงพอโดยไม่ต้องออมเพิ่ม' : 'ยิ่งเริ่มเร็ว เงินแต่ละเดือนที่ต้องออมยิ่งน้อย เพราะมีเวลาสะสมนานกว่า'}</p></div>`
    );
  }
  return `<div class="plan-indicators"><h3>ตัวชี้วัดจากแผนของคุณ</h3><div class="pi-grid">${cards.join('')}</div></div>`;
}

function neededSaving(p) {
  const x = Finance.requiredContribution(p);
  return Number.isFinite(x) ? Math.ceil(x) : x;
}

function chartContents(p, c) {
  const needed = neededSaving(p),
    target =
      Number.isFinite(needed) && needed > Number(p.mon) && !c.success
        ? Finance.calculate({ ...clone(p), mon: needed, futureSavingOverride: true })
        : null;
  return (
    RWChart.render(p, c, { target }) +
    (target
      ? `<div class="chart-legend"><span><i class="lg-plan"></i>แผนปัจจุบัน</span><span><i class="lg-goal"></i>หากออมตามเงินออมต่อเดือนที่ต้องการ (${money(needed)} บาท)</span></div>`
      : '')
  );
}

// ข้อมูลประกอบผลแผน แสดงเป็นแท็บ เปิดทีละหัวข้อ (สั่งพิมพ์แล้วได้ครบทุกแท็บ)
const RESULT_TABS = [
  ['behaviour', 'พฤติกรรมการเงิน'],
  ['expense', 'เทียบครัวเรือนไทย'],
  ['deep', 'ตารางรายปี'],
  ['whatif', 'กรณีเงินเฟ้อและอายุยืน']
];

function currentResultTab() {
  return RESULT_TABS.some(([id]) => id === state.resultTab) ? state.resultTab : RESULT_TABS[0][0];
}

function resultTabPanel(id, label, lead, body, active) {
  return (
    `<div class="result-tabpanel" role="tabpanel" id="tab-panel-${id}" aria-labelledby="tab-${id}" tabindex="0"${active ? '' : ' hidden'}>` +
    `<h3 class="tab-print-title">${label}</h3>` +
    `${lead ? `<p class="tab-lead">${lead}</p>` : ''}${body}</div>`
  );
}

function resultContext(p, c = null) {
  const result = c || Finance.calculate(p),
    tab = currentResultTab();
  const bodies = {
    behaviour: [
      '',
      () =>
        RWBehaviourLens.render(p, RW_BEHAVIOUR_MODEL, RW_BEHAVIOUR_REPORT, stateLabel(result)[0], {
          reserveMedian: RW_TOWNSEND_V6_DATA?.deposit_reserve?.median,
          needed: neededSaving(p)
        }) + planIndicators(p)
    ],
    expense: [
      'เปรียบเทียบการออมกับคนไทยวัยเดียวกัน และค่าใช้จ่ายของคุณกับค่าใช้จ่ายเฉลี่ยครัวเรือนไทย',
      () => RWBehaviourLens.peerSection(p, RW_FINDEX_AGE) + RWBehaviourLens.sesSection(p, RW_SES_DATA, RWSES)
    ],
    whatif: [
      '',
      () => inflationComparison(p)
    ],
    deep: [
      'เงินต้นปี เงินเข้า ค่าใช้จ่าย และเงินคงเหลือของแต่ละปี',
      () => annualSummaryTable(p, result)
    ]
  };
  const tabs = RESULT_TABS.map(
    ([id, label]) =>
      `<button type="button" role="tab" id="tab-${id}" class="result-tab${id === tab ? ' active' : ''}" ` +
      `aria-selected="${id === tab}" aria-controls="tab-panel-${id}" tabindex="${id === tab ? 0 : -1}" ` +
      `data-action="result-tab" data-tab="${id}">${label}</button>`
  ).join('');
  const panels = RESULT_TABS.map(([id, label]) =>
    resultTabPanel(id, label, bodies[id][0], bodies[id][1](), id === tab)
  ).join('');
  return (
    `<section class="result-block" id="sec-context"><div class="result-block-head">` +
    `<div><h2>ข้อมูลประกอบผลแผน</h2>` +
    `</div></div>` +
    `<div class="result-tabs no-print" role="tablist" aria-label="ข้อมูลประกอบผลแผน">${tabs}</div>` +
    `<div class="result-tab-body">${panels}</div></section>`
  );
}

// เปลี่ยนแท็บโดยไม่วาดทั้งหน้าใหม่ กราฟและค่าที่เลือกไว้จึงไม่หาย
function selectResultTab(id, focus = false) {
  if (!RESULT_TABS.some(([x]) => x === id)) return;
  state.resultTab = id;
  document.querySelectorAll('.result-tab').forEach(b => {
    const on = b.dataset.tab === id;
    b.classList.toggle('active', on);
    b.setAttribute('aria-selected', String(on));
    b.tabIndex = on ? 0 : -1;
    if (on && focus) b.focus();
    // จอแคบ แถบแท็บเลื่อนแนวนอนได้ ให้แท็บที่เลือกอยู่ในจอเสมอ
    if (on && b.parentElement.scrollWidth > b.parentElement.clientWidth)
      b.parentElement.scrollLeft = b.offsetLeft - b.parentElement.offsetLeft - 16;
  });
  document
    .querySelectorAll('.result-tabpanel')
    .forEach(x => (x.hidden = x.id !== 'tab-panel-' + id));
}

// ลูกศรซ้าย/ขวา Home End สลับแท็บได้จากคีย์บอร์ด
document.addEventListener('keydown', e => {
  const t = e.target;
  if (!t.classList || !t.classList.contains('result-tab')) return;
  const ids = RESULT_TABS.map(([id]) => id),
    i = ids.indexOf(t.dataset.tab);
  const next =
    e.key === 'ArrowRight'
      ? ids[(i + 1) % ids.length]
      : e.key === 'ArrowLeft'
        ? ids[(i - 1 + ids.length) % ids.length]
        : e.key === 'Home'
          ? ids[0]
          : e.key === 'End'
            ? ids.at(-1)
            : null;
  if (!next) return;
  e.preventDefault();
  selectResultTab(next, true);
});

function resultsPage() {
  const pl = active();
  if (!pl)
    return (
      `<div class="empty"><h1>เลือกแผนเพื่อดูผล</h1><p class="sub">สร้างแผนหรือเปิดแผนที่บันทึกไว้ก่อน</p>` +
      `<button class="button primary" data-action="new">สร้างแผน</button></div>`
    );
  const v = selectedVersion(pl),
    p = currentPlan(),
    errors = Finance.validate(p);
  if (Object.keys(errors).length)
    return (
      `<section class="card"><h1>ตรวจแผนเดิมก่อนคำนวณ</h1><ul>${Object.values(errors)
        .slice(0, 8)
        .map(x => `<li>${esc(x)}</li>`)
        .join('')}</ul>` +
      `<button class="button primary" data-action="edit-current">ตรวจและแก้ไข</button>` +
      `</section>`
    );
  const c = Finance.calculate(p),
    needed = neededSaving(p),
    [status, style] = stateLabel(c);
  state.displayResult = c;
  const kpi = (label, value, note, cls = '') =>
    `<div class="kpi"><small>${label}</small><strong class="${cls}">${value}</strong><p>${note}</p></div>`;
  return (
    `<div class="result-top"><div>` +
    `<h1>${esc(pl.name)}</h1>${state.lever ? `<p class="hint">ผลทดลองจากเวอร์ชัน ${v.v} · ยังไม่บันทึก</p>` : ''}` +
    `</div><div class="chart-tools no-print"><label for="result-version" class="hint">เวอร์ชัน</label>` +
    `<select id="result-version" style="width:auto">${pl.versions.map(x => `<option value="${x.v}" ${x.v === v.v ? 'selected' : ''}>${x.v} · ${new Date(x.at).toLocaleDateString('th-TH')}</option>`).join('')}</select>` +
    `<button class="button small" data-action="edit-current">แก้ไขแผน</button>` +
    `</div>` +
    `</div><div id="sec-plan" class="result-anchor"></div>${p.quick ? quickResultNote(p) : ''}${resultHero(p, c, needed)}` +
    `<section class="card chart-card"><div class="row">` +
    `<div><h2>เงินคงเหลือในแต่ละอายุ</h2><p class="hint">ชี้หรือแตะจุดบนกราฟเพื่อดูยอดเงิน · อายุ ${p.cur}–${p.end} ปี</p>` +
    `</div></div><div id="chart-body">${chartContents(p, c)}</div></section>` +
    `${planAdjustCard(p, needed)}` +
    `${resultContext(p, c)}` +
    `<p class="hint">ดู <a href="#method">สูตรและแหล่งอ้างอิง</a></p>`
  );
}

// แผนแบบเบื้องต้น: บอกค่าที่ระบบกำหนดให้ และพาไปสร้างแผนแบบละเอียดต่อ
function quickResultNote(p) {
  return (
    `<section class="card quick-note"><div class="quick-note-head"><div><span class="tag neutral">แผนเกษียณแบบเบื้องต้น</span>` +
    `<p>ผลนี้คำนวณจากข้อมูล 6 ข้อ และค่าที่ระบบกำหนดให้ ยังไม่รวมสวัสดิการตามสายงาน ค่าชดเชย และเงินก้อนอื่น</p></div>` +
    `<button class="button primary small no-print" data-action="detail-from-quick">สร้างแผนเกษียณแบบละเอียดจากข้อมูลนี้</button></div>` +
    `<details class="rw-support-details"><summary>ค่าที่ระบบกำหนดให้ในการประเมินเบื้องต้น</summary>${quickDefaultsList(p)}</details></section>`
  );
}

// แผนตามตัวเลขที่กรอกใน "กำหนดตัวเลขเอง" คิดจากแผนที่บันทึก + การปรับทั้งหมด
function adjustedPlan(change) {
  const pl = active();
  if (!pl) return null;
  const lever = { ...(state.lever || {}) };
  for (const [k, v] of Object.entries(change)) lever[k] = Number(v);
  return { ...withLever(selectedVersion(pl).inp, lever), futureSavingOverride: true };
}

function adjustEstimate() {
  const out = $('#adjust-estimate');
  if (!out) return;
  const change = {};
  document.querySelectorAll('[data-adjust]').forEach(el => (change[el.dataset.adjust] = inputValue(el)));
  const p = adjustedPlan(change);
  if (!p || Object.keys(Finance.validate(p)).length) {
    out.textContent = '';
    return;
  }
  const c = Finance.calculate(p),
    x = RWPlanning.sufficiency(c);
  out.innerHTML = `ผลโดยประมาณ · มีแล้ว <b>${c.coverage === null ? '—' : fmt(c.coverage, 1) + '%'}</b> ของเงินที่ต้องมี · <b>${x.label}</b>${c.firstShortfall === null ? '' : c.firstShortfall <= Number(p.ret) ? ' · เงินออมไม่เพียงพอครั้งแรกเมื่ออายุ ' + ageText(c.firstShortfall) + ' (ก่อนเกษียณ)' : ' · เงินออมจะหมดเมื่ออายุ ' + ageText(c.firstShortfall)}`;
}

function showChartPoint(point) {
  const shell = point.closest('.interactive-chart');
  if (!shell) return;
  shell.querySelectorAll('.year-point.is-active').forEach(x => x.classList.remove('is-active'));
  point.classList.add('is-active');
  const tip = shell.querySelector('.chart-tooltip');
  tip.hidden = false;
  tip.querySelector('[data-tip-age]').textContent =
    'อายุ ' +
    point.dataset.age +
    ' ปี' +
    (point.dataset.retirement === 'true' ? ' · วันเกษียณ' : '');
  tip.querySelector('[data-tip-balance]').textContent =
    money(Number(point.dataset.balance)) + ' บาท';
  tip.querySelector('[data-tip-basis]').textContent = point.dataset.basis;
  tip.style.left = Math.max(22, Math.min(78, Number(point.dataset.x))) + '%';
  tip.style.top = Math.max(12, Math.min(68, Number(point.dataset.y) - 17)) + '%';
  const select = shell.querySelector('[data-chart-year]');
  if (select) select.value = point.dataset.age;
  const readout = shell.querySelector('[data-chart-readout]');
  if (readout)
    readout.textContent =
      'อายุ ' +
      point.dataset.age +
      ' ปี · เงินคงเหลือ ' +
      money(Number(point.dataset.balance)) +
      ' บาท' +
      (point.dataset.retirement === 'true' ? ' · วันเกษียณ' : '');
}

document.addEventListener('pointerover', e => {
  const p = e.target.closest('.year-point');
  if (p) showChartPoint(p);
});

document.addEventListener('pointerout', e => {
  const s = e.target.closest('.interactive-chart');
  if (s && !s.contains(e.relatedTarget)) {
    s.querySelector('.chart-tooltip').hidden = true;
    s.querySelectorAll('.is-active').forEach(x => x.classList.remove('is-active'));
  }
});

document.addEventListener('focusin', e => {
  const p = e.target.closest('.year-point');
  if (p) showChartPoint(p);
});

document.addEventListener('keydown', e => {
  const p = e.target.closest('.year-point');
  if (!p) return;
  const points = [...p.parentNode.querySelectorAll('.year-point')],
    i = points.indexOf(p);
  let next;
  if (e.key === 'ArrowRight') next = points[Math.min(points.length - 1, i + 1)];
  if (e.key === 'ArrowLeft') next = points[Math.max(0, i - 1)];
  if (e.key === 'Home') next = points[0];
  if (e.key === 'End') next = points.at(-1);
  if (e.key === 'Escape') {
    p.closest('.interactive-chart').querySelector('.chart-tooltip').hidden = true;
    return;
  }
  if (next) {
    e.preventDefault();
    p.setAttribute('tabindex', '-1');
    next.setAttribute('tabindex', '0');
    next.focus();
  }
});

document.addEventListener('click', e => {
  const p = e.target.closest('.year-point');
  if (p) showChartPoint(p);
});

document.addEventListener('change', e => {
  if (e.target.matches('[data-chart-year]')) {
    const s = e.target.closest('.interactive-chart');
    showChartPoint(
      [...s.querySelectorAll('.year-point')].find(p => p.dataset.age === e.target.value)
    );
  }
});

function annualSummaryTable(p, c) {
  const all = RWLedger.rows(p, c, Finance.buildSchedule(p), new Date().getFullYear() + 543, {
      all: true
    }),
    rows = RWLedger.rows(p, c, Finance.buildSchedule(p), new Date().getFullYear() + 543);
  const status = x =>
    x.terminal
      ? x.cumulativeShortage > 0
        ? 'มีเงินที่ขาด'
        : 'สิ้นสุดแผน'
      : x.depletion
        ? 'เงินออมหมด'
        : x.retirement
          ? 'เกษียณอายุ'
          : x.initial
            ? 'เริ่มแผน'
            : x.age === Number(p.ret) + 1
              ? 'เริ่มใช้เงิน'
              : x.age < Number(p.ret)
                ? 'ช่วงสะสม'
                : 'ช่วงใช้เงิน';
  return (
    `<section class="annual-card birthday-ledger"><div class="annual-head">` +
    `<p class="hint">แถวอายุ ${p.ret} ปี คือเงินที่มีในวันเกษียณ ก่อนเริ่มใช้</p>` +
    `<button type="button" class="button small no-print" data-action="csv">↓ ดาวน์โหลด CSV</button>` +
    `</div><div class="table-wrap"><table><thead><tr><th>อายุ</th><th>ปี พ.ศ.</th>` +
    `<th>เงินต้นปี</th><th>เงินเข้า (ออม/รายได้)</th><th>ผลตอบแทน</th>` +
    `<th>ค่าใช้จ่าย</th><th>เงินคงเหลือ</th><th>เงินที่ขาดในปีนั้น</th><th>สถานะ</th></tr>` +
    `</thead><tbody>${rows.map(x => `<tr class="${x.depletion ? 'depletion-row' : x.retirement ? 'retirement-row' : x.terminal && x.cumulativeShortage > 0 ? 'terminal-shortage-row' : ''}"><td>${x.retirement ? '● ' : x.depletion ? '△ ' : ''}${x.age}</td><td>${x.year}</td><td>${money(x.start)}</td><td class="good">${x.receipt > 0 ? '+' : ''}${money(x.receipt)}</td><td class="${x.growth < 0 ? 'bad' : 'good'}">${money(x.growth)}</td><td class="${x.expense > 0 ? 'expense-number' : ''}">${x.expense > 0 ? '−' : ''}${money(x.expense)}</td><td class="${x.displayEnd < 0 || x.depletion ? 'bad' : ''}"><b>${money(x.end)}</b></td><td class="${x.unfunded > 0 ? 'bad' : ''}">${x.unfunded > 0 ? money(x.unfunded) : '—'}${x.terminal && x.cumulativeShortage > 0 ? `<small class="inline-shortage">รวมตลอดแผน ${money(x.cumulativeShortage)} บาท</small>` : ''}</td><td><span class="tag ${x.depletion ? 'bad' : x.retirement ? 'warn' : x.terminal && x.cumulativeShortage > 0 ? 'bad' : 'neutral'}">${status(x)}</span></td></tr>`).join('')}</tbody>` +
    `</table></div></section>`
  );
}

// แปลงอายุทศนิยมเป็น "64 ปี 11 เดือน" ให้อ่านง่าย
function ageText(age) {
  let years = Math.floor(age),
    months = Math.round((age - years) * 12);
  if (months === 12) {
    years++;
    months = 0;
  }
  return months ? `${years} ปี ${months} เดือน` : `${years} ปี`;
}

// ส่วนสรุปบนสุดของหน้าผลลัพธ์: ระดับ (แถบ 4 ขั้น) + คำตอบ + เงินออมที่ต้องเพิ่ม + แถบเงินที่มี/ต้องมี
function resultHero(p, c, needed) {
  const level = RWPlanning.sufficiency(c),
    coverage = c.coverage === null ? 0 : Math.max(0, Math.min(100, c.coverage)),
    end = Number(p.end);
  // เงินขาดก่อนเกษียณไม่ได้แปลว่าเงินหมดถาวร จึงใช้ข้อความแยกจากกรณีเงินหมดหลังเกษียณ
  const early = c.firstShortfall !== null && c.firstShortfall <= Number(p.ret);
  const title = early
    ? `เงินออมไม่เพียงพอครั้งแรกเมื่ออายุ <em>${ageText(c.firstShortfall)}</em> (ก่อนเกษียณ)`
    : c.firstShortfall !== null
      ? `เงินออมจะหมดเมื่ออายุ <em>${ageText(c.firstShortfall)}</em>`
      : c.success
        ? `เงินออมเพียงพอถึงอายุ <em class="ok">${end} ปี</em> ตามแผน`
        : `เงินออมเพียงพอถึงอายุ ${end} ปี แต่เงินคงเหลือไม่ถึงเงินที่อยากเหลือเมื่อสิ้นสุดแผน`;
  const starts = RWPlanning.isNumber(p.saveStart) && Number(p.saveStart) > Number(p.cur),
    based = `คำนวณจากเงินออมต่อเดือน ${money(p.mon)} บาท${starts ? ` เริ่มออมเมื่ออายุ ${p.saveStart} ปี` : ''} และอายุเกษียณ ${p.ret} ปี`;
  const sub = early
    ? `มีค่าใช้จ่ายก่อนเกษียณที่เงินออมจ่ายไม่ครบ · ${based}`
    : c.firstShortfall !== null
      ? `ก่อนอายุที่วางแผนไว้ (${end} ปี) ${ageText(end - c.firstShortfall)} · ${based}`
      : based;
  const meter =
    `<div class="lv-meter lv${level.level}" role="img" aria-label="${level.label} จาก 4 ระดับ">` +
    [1, 2, 3, 4].map(i => `<span class="${i <= level.level ? 'on' : ''}"></span>`).join('') +
    `<b>${level.label.replace(/^ระดับ (\d)/, 'ระดับ $1 จาก 4')}</b></div>`;
  const finite = Number.isFinite(needed),
    extra = finite ? Math.max(0, needed - Number(p.mon)) : null;
  const primary =
    needed === null
      ? stat('', 'เงินออมต่อเดือนที่ต้องการ', '—', 'แผนนี้เกษียณทันที จึงไม่มีช่วงออมก่อนเกษียณ')
      : !finite
        ? stat('bad', 'เงินออมต่อเดือนที่ต้องการ', 'เกินขอบเขต', 'ลองเลื่อนอายุเกษียณหรือลดค่าใช้จ่ายหลังเกษียณต่อเดือน')
        : extra > 0
          ? stat('warn', 'เงินออมที่ต้องเพิ่มต่อเดือน', money(extra) + ' บาท', `เงินออมต่อเดือนที่ต้องการ ${money(needed)} บาท (ปัจจุบัน ${money(p.mon)} บาท)`)
          : stat('good', 'เงินออมต่อเดือนเพียงพอแล้ว', money(p.mon) + ' บาท', `เงินออมต่อเดือนที่ต้องการ ${money(needed)} บาท`);
  return (
    `<section class="card rw-hero lv${level.level}" aria-labelledby="result-brief-title">` +
    `<div class="rw-hero-head">${meter}` +
    `<h2 id="result-brief-title" class="hero-title">${title}</h2>` +
    `<p class="hero-sub">${sub}</p></div>` +
    `<div class="rw-hero-grid"><div class="rw-stats">${primary}</div>` +
    // เน้นส่วนที่ยังขาด (เงินที่ต้องมี − เงินที่คาดว่าจะสะสมได้) ยอดเต็มทั้ง 2 ตัวแสดงเป็นตัวเล็กด้านล่าง
    `<div class="rw-goal">` +
    `<span class="rw-goal-label">${c.gap < 0 ? 'เงินที่ยังขาด ณ วันเกษียณ' : 'มีเกินเงินที่ต้องมี ณ วันเกษียณ'}</span>` +
    `<b class="rw-goal-main ${c.gap < 0 ? 'short' : 'ok'}">${money(Math.abs(c.gap))} บาท</b>` +
    `<div class="rw-goal-bar lv${level.level}" role="img" aria-label="มีแล้ว ${fmt(coverage, 1)}% ของเงินที่ต้องมี">` +
    `<span style="width:${coverage.toFixed(1)}%"></span></div>` +
    `<dl class="rw-goal-parts"><div><dt>เงินที่คาดว่าจะสะสมได้ ณ วันเกษียณ</dt><dd>${money(c.projected)} บาท</dd></div>` +
    `<div><dt>เงินที่ต้องมีทั้งหมด ณ วันเกษียณ</dt><dd>${money(c.required)} บาท</dd></div></dl>` +
    `<p class="rw-goal-note">มีแล้ว <b>${c.coverage === null ? '—' : fmt(c.coverage, 1) + '%'}</b> ของเงินที่ต้องมี</p>` +
    `</div></div>` +
    formulaDetails(p, c, needed) +
    `</section>`
  );
}

function stat(tone, label, value, note) {
  return `<div class="rw-stat ${tone}"><span>${label}</span><strong>${value}</strong><small>${note}</small></div>`;
}

// วิธีคิดตัวเลข เปิดดูเมื่อต้องการ ใช้สมการเดียวกับหน้า "สูตรและแหล่งอ้างอิง" พร้อมแทนค่าจากแผนนี้
// แยกค่าออกเป็นส่วนตามสมการ (3) (4) (6) ส่วนรายการอื่นในแผนแสดงเป็นยอดปรับ เพื่อให้ผลรวมเท่ากับตัวเลขที่ระบบคำนวณ
function formulaParts(p, c) {
  const b = Finance.buildSchedule(p),
    s = b.schedule,
    R = b.R,
    m = b.N - b.R,
    step = Number(p.step) / 100;
  // ผลคูณของผลตอบแทนรายเดือนตั้งแต่เดือน k ถึงเดือนก่อนเกษียณ
  const growFrom = k => {
    let g = 1;
    for (let j = k; j < R; j++) g *= s[j].gross;
    return g;
  };
  // สมการ (4): เงินออมปัจจุบันเติบโตถึงวันเกษียณ + เงินออมแต่ละงวดเติบโตถึงวันเกษียณ
  const savGrown = Number(p.sav) * growFrom(0);
  let pmtGrown = 0,
    U = 0;
  for (const x of s) {
    if (x.m >= R || !x.saves) continue;
    pmtGrown += x.contribution * growFrom(x.m + 1);
    U += Math.pow(1 + step, Math.floor((x.m - b.S) / 12)) * growFrom(x.m + 1);
  }
  // สมการ (1) (2) (3): เงินงวดต้นงวด คิดเป็นรายเดือน
  const ci = Number(p.costInflation ?? p.inf) / 100,
    ER = Number(p.exp) * (p.expBasis === 'retire' ? 1 : Math.pow(1 + ci, R / 12)),
    i = s[R] ? s[R].gross / Math.pow(1 + ci, 1 / 12) - 1 : 0,
    annuity = Math.abs(i) < 1e-12 ? m : ((1 + i) * (1 - Math.pow(1 + i, -m))) / i,
    req3 = ER * annuity;
  // แผนที่มีรายจ่ายก่อนเกษียณ ยอดออมกับผลลัพธ์ไม่เป็นเส้นตรง จึงใช้สมการ (6) แบบปิดไม่ได้
  const linear = !s.some(x => x.m < R && x.expense > 0);
  return {
    savGrown,
    pmtGrown,
    haveOther: c.projected - savGrown - pmtGrown,
    ER,
    i,
    m,
    req3,
    reqOther: c.required - req3,
    U,
    linear
  };
}

function formulaDetails(p, c, needed) {
  const f = formulaParts(p, c),
    gap = c.required - c.projected,
    add = Number.isFinite(needed) ? Math.max(0, needed - Number(p.mon)) : null,
    other = (x, text) => (Math.abs(x) >= 0.5 ? ` ${x < 0 ? '−' : '+'} ${money(Math.abs(x))} <small>(${text})</small>` : '');
  const blocks = [
    `<b>(4) เงินที่คาดว่าจะมี ณ วันเกษียณ</b>` +
      `<div class="math-equation">F<sub>have</sub> = S<sub>0</sub> × (1 + r<sub>pre</sub>)<sup>n</sup> + Σ PMT<sub>k</sub> × (1 + r<sub>pre</sub>)<sup>n−k</sup></div>` +
      `<p>S<sub>0</sub> เงินออมปัจจุบัน ${money(p.sav)} บาท · PMT เงินออมต่อเดือน ${money(p.mon)} บาท${Number(p.step) ? ` เพิ่มปีละ ${fmt(p.step, 2)}%` : ''} · r<sub>pre</sub> ${fmt(p.rPre, 2)}% ต่อปี · n ${Math.max(0, (Number(p.ret) - Number(p.cur)) * 12)} เดือน</p>` +
      `<div class="math-substitution">${money(f.savGrown)} + ${money(f.pmtGrown)}${other(f.haveOther, 'นายจ้างสมทบ เงินก้อน และรายจ่ายก่อนเกษียณ')} = <strong>${money(c.projected)} บาท</strong></div>` +
      (c.prefixShortage > 1e-6
        ? `<p class="hint">มีรายจ่ายก่อนเกษียณที่เงินในแผนจ่ายไม่ได้ ${money(c.prefixShortage)} บาท ระบบหักออกแล้ว เพราะยังต้องหาเงินส่วนนี้มาเพิ่ม (เงินสดคงเหลือจริงในกราฟ ${money(c.cash)} บาท)</p>`
        : ''),
    `<b>(3) เงินที่ต้องมี ณ วันเกษียณ</b>` +
      `<div class="math-equation">F<sub>req</sub> = E<sub>R</sub> × (1 + i) × [1 − (1 + i)<sup>−m</sup>] ÷ i</div>` +
      `<p>E<sub>R</sub> ค่าใช้จ่ายเดือนแรกหลังเกษียณ ${money(f.ER)} บาท${p.expBasis === 'retire' ? ' (ไม่ปรับตามเงินเฟ้อถึงวันเกษียณ)' : ` = ${money(p.exp)} × (1 + ${fmt(p.costInflation ?? p.inf, 2)}%)<sup>n</sup>`} · i ผลตอบแทนแท้จริง ${fmt(f.i * 100, 4)}% ต่อเดือน · m ${f.m} เดือน</p>` +
      `<div class="math-substitution">${money(f.req3)}${other(f.reqOther, 'รายได้ เงินก้อน รายจ่ายอื่น และเงินคงเหลือเป้าหมายหลังเกษียณ')} = <strong>${money(c.required)} บาท</strong></div>`,
    `<b>${gap > 0 ? 'เงินที่ยังขาด' : 'มีเกินเป้าหมาย'}</b>` +
      `<div class="math-equation">${gap > 0 ? 'เงินที่ยังขาด = F<sub>req</sub> − F<sub>have</sub>' : 'ส่วนที่เกิน = F<sub>have</sub> − F<sub>req</sub>'}</div>` +
      `<p>(5) ความพร้อม = F<sub>have</sub> ÷ F<sub>req</sub> × 100 = ${c.coverage === null ? '—' : fmt(c.coverage, 2) + '%'}</p>` +
      `<div class="math-substitution">${gap > 0 ? money(c.required) + ' − ' + money(c.projected) : money(c.projected) + ' − ' + money(c.required)} = <strong>${money(Math.abs(gap))} บาท</strong></div>`,
    `<b>(6) เงินที่ต้องออมเพิ่มต่อเดือน</b>` +
      (add === null
        ? `<p>แผนนี้ไม่มีช่วงออมก่อนเกษียณ หรือยอดที่ต้องออมเกินขอบเขตที่ระบบรองรับ</p>`
        : f.linear && f.U > 0
          ? `<div class="math-equation">PMT<sub>add</sub> = (F<sub>req</sub> − F<sub>have</sub>) ÷ U</div>` +
            `<p>U มูลค่า ณ วันเกษียณของเงินออมเดือนละ 1 บาท${Number(p.step) ? ` ที่เพิ่มปีละ ${fmt(p.step, 2)}%` : ''} = ${fmt(f.U, 2)}</p>` +
            `<div class="math-substitution">${gap > 0 ? `(${money(c.required)} − ${money(c.projected)}) ÷ ${fmt(f.U, 2)} = ` : 'เงินออมเดิมเพียงพอแล้ว · '}<strong>${money(add)} บาท/เดือน</strong> · รวมเป็นเงินออม ${money(Number(p.mon) + add)} บาท/เดือน</div>`
          : `<p>แผนนี้มีรายจ่ายก่อนเกษียณ ยอดออมกับผลลัพธ์จึงไม่เป็นสัดส่วนตรง ระบบหาเงินออมต่อเดือนที่น้อยที่สุดที่ทำให้ไม่มีเดือนใดเงินไม่พอแทนสมการ (6)</p>` +
            `<div class="math-substitution">ต้องออมเพิ่ม <strong>${money(add)} บาท/เดือน</strong> · รวมเป็นเงินออม ${money(Number(p.mon) + add)} บาท/เดือน</div>`)
  ];
  return (
    `<details class="deep-box rw-formulas"><summary>ดูวิธีคิดตัวเลข เกณฑ์ 4 ระดับ และสมมติฐาน</summary>` +
    `<div class="rw-formula-grid">${blocks.map(b => `<div class="rw-formula">${b}</div>`).join('')}</div>` +
    `<p><b>เกณฑ์ 4 ระดับ</b> · ระดับ 4: เงินออมเพียงพอทุกเดือนและเหลือถึงเป้าหมาย · ระดับ 3: มีอย่างน้อย 80% ของเงินที่ต้องมี · ระดับ 2: 50–79% · ระดับ 1: ต่ำกว่า 50%</p>` +
    `<p><b>สมมติฐาน</b> · เงินเฟ้อ ${fmt(p.inf, 1)}% ต่อปี · ผลตอบแทนก่อน/หลังเกษียณ ${fmt(p.rPre, 2)}% / ${fmt(p.rPost, 2)}%${Number(p.fee) > 0 ? ` · ค่าธรรมเนียม ${fmt(p.fee, 2)}%` : ""} · ` +
    `เงินออม${Number(p.step) !== 0 ? 'เพิ่มปีละ ' + fmt(p.step, 2) + '%' : 'คงที่ทุกเดือน'} · ผลตอบแทนเป็นค่าคงที่ตามที่กรอก ไม่ใช่การทำนายผลลงทุนจริง</p>` +
    `</details>`
  );
}

// แนวทางปรับแผนทีละด้าน: เงินออมต่อเดือน / อายุเกษียณ / ค่าใช้จ่ายหลังเกษียณต่อเดือน
// ใช้สูตรเดิมทั้งหมด หาค่าที่ทำให้แผนถึงระดับ 4 เมื่อปรับเพียงด้านเดียว
const RET_SHIFT_MAX = 65;
// ลดค่าใช้จ่ายหลังเกษียณเกินนี้ถือว่าทำได้ยากในความเป็นจริง จึงไม่เสนอเป็นตัวเลข
const EXP_CUT_MAX = 0.3;
function planLevers(p, needed, budget) {
  const ok = lever => {
    const q = withLever(p, lever);
    return !Object.keys(Finance.validate(q)).length && Finance.calculate(q).success;
  };
  // ค่าน้อยที่สุดที่ทำให้แผนเพียงพอ (ค้นหาแบบแบ่งครึ่ง) ปัดขึ้นทีละ step
  const findMin = (key, hi, step, base = {}) => {
    if (!ok({ ...base, [key]: hi })) return null;
    let lo = 0;
    while (hi - lo > step) {
      const mid = Math.floor((lo + hi) / 2);
      if (ok({ ...base, [key]: mid })) hi = mid;
      else lo = mid;
    }
    return Math.ceil(hi / step) * step;
  };
  // ค่าใช้จ่ายสูงสุดที่ยังเพียงพอ ปัดลงทีละ 500 บาท (null = ลดเหลือ 0 ก็ไม่พอ)
  const findExp = (base = {}) => {
    if (!ok({ ...base, exp: 0 })) return null;
    let lo = 0,
      hi = Number(p.exp);
    while (hi - lo > 500) {
      const mid = Math.floor((lo + hi) / 2);
      if (ok({ ...base, exp: mid })) lo = mid;
      else hi = mid;
    }
    return Math.floor(lo / 500) * 500;
  };
  const mon = Number(p.mon),
    exp = Number(p.exp),
    room = budget && budget.known ? Math.max(0, budget.remaining) : null,
    maxRet = Math.min(RET_SHIFT_MAX, Number(p.end) - 1),
    out = [];
  // 1) เพิ่มเงินออมต่อเดือน: บอกด้วยว่าเงินคงเหลือแต่ละเดือนพอหรือไม่
  if (Number.isFinite(needed) && needed > mon) {
    const v = Math.ceil(needed),
      add = v - mon,
      fits = room === null ? null : add <= room;
    out.push({
      lever: { mon: v },
      text: `เพิ่มเงินออมต่อเดือนจาก ${money(mon)} เป็น <b>${money(v)} บาท/เดือน</b>`,
      meta:
        `ออมเพิ่มอีก ${money(add)} บาท/เดือน` +
        (fits === null ? '' : fits ? ` · มีเงินคงเหลือเดือนละ ${money(room)} บาท พอออมเพิ่มได้` : ` · เกินเงินคงเหลือเดือนละ ${money(room)} บาท`),
      warn: fits === false
    });
  }
  // 2) เพิ่มเงินต้น: เงินก้อนที่ต้องมีเพิ่มตอนนี้ ค้นหาไม่เกิน 100 ล้านบาท
  const add = findMin('savAdd', 1e8, 1000);
  if (add !== null)
    out.push({
      lever: { savAdd: add },
      text: `เพิ่มเงินต้น (เงินออมปัจจุบัน) อีก <b>${money(add)} บาท</b>`,
      meta: `จาก ${money(p.sav)} เป็น ${money(Number(p.sav || 0) + add)} บาท`
    });
  // 3) เลื่อนอายุเกษียณ ไม่เกิน 65 ปี
  let ret = null;
  for (let r = Number(p.ret) + 1; r <= maxRet; r++)
    if (ok({ ret: r })) {
      ret = r;
      break;
    }
  if (ret) out.push({ lever: { ret }, text: `เลื่อนอายุที่ต้องการเกษียณจาก ${p.ret} เป็น <b>${ret} ปี</b>`, meta: `ทำงานต่ออีก ${ret - Number(p.ret)} ปี` });
  else if (Number(p.ret) < maxRet) out.push({ text: `เลื่อนเกษียณถึงอายุ ${maxRet} ปี ก็ยังไม่เพียงพอ`, meta: `ระบบไม่แนะนำให้เลื่อนเกิน ${maxRet} ปี` });
  // 4) ลดค่าใช้จ่ายหลังเกษียณ: เสนอตัวเลขเฉพาะเมื่อลดไม่เกิน 30% ที่เหลือบอกว่าลดอย่างเดียวไม่พอ
  const v = findExp();
  if (v !== null && exp > 0 && 1 - v / exp <= EXP_CUT_MAX)
    out.push({ lever: { exp: v }, text: `ลดค่าใช้จ่ายหลังเกษียณจาก ${money(exp)} เหลือ <b>${money(v)} บาท/เดือน</b>`, meta: `ลดลง ${fmt((1 - v / exp) * 100, 0)}%` });
  else out.push({ text: 'ลดค่าใช้จ่ายหลังเกษียณอย่างเดียวไม่พอ', meta: `ต้องลดมากกว่า ${fmt(EXP_CUT_MAX * 100, 0)}% ซึ่งทำได้ยาก ลองใช้ทางเลือกผสมด้านล่าง` });
  // 5) ทางเลือกผสมที่ทำได้จริง: ออมเพิ่มเท่าเงินคงเหลือ + เลื่อนเกษียณไม่เกิน 65 + ลดค่าใช้จ่ายไม่เกิน 30%
  const single = out.some(x => x.lever && !x.warn && !x.lever.savAdd);
  if (!single) {
    const base = room ? { mon: mon + room } : {};
    let combo = null;
    for (let r = Number(p.ret); r <= Math.max(Number(p.ret), maxRet) && !combo; r++) if (ok({ ...base, ret: r })) combo = { ...base, ret: r };
    if (!combo) {
      const e = findExp({ ...base, ret: Math.max(Number(p.ret), maxRet) });
      if (e !== null && exp > 0 && 1 - e / exp <= EXP_CUT_MAX) combo = { ...base, ret: Math.max(Number(p.ret), maxRet), exp: e };
    }
    if (combo) {
      const parts = [];
      if (combo.mon) parts.push(`ออมเพิ่มเท่าเงินคงเหลือ เป็น <b>${money(combo.mon)} บาท/เดือน</b>`);
      if (combo.ret > Number(p.ret)) parts.push(`เกษียณอายุ <b>${combo.ret} ปี</b>`);
      if (combo.ret === Number(p.ret)) delete combo.ret;
      if (combo.exp !== undefined) parts.push(`ลดค่าใช้จ่ายหลังเกษียณเหลือ <b>${money(combo.exp)} บาท/เดือน</b>`);
      if (parts.length > 1) out.push({ lever: combo, combo: true, text: `ทางเลือกผสม: ${parts.join(' + ')}`, meta: 'ทำได้จริงกว่าการปรับด้านเดียว' });
    } else
      out.push({ text: 'ทางเลือกผสม (ออมเท่าเงินคงเหลือ + เกษียณ 65 ปี + ลดค่าใช้จ่าย 30%) ก็ยังไม่เพียงพอ', meta: 'ควรเพิ่มรายรับ หรือทบทวนค่าใช้จ่ายหลังเกษียณในขั้น 3' });
  }
  return out;
}

// การ์ด "ลองปรับแผน": แนวทางสำเร็จรูป + กรอกตัวเลขเอง แล้วดูผลทันที (ยังไม่บันทึก)
function planAdjustCard(p, needed) {
  const c = state.displayResult || Finance.calculate(p),
    budget = Finance.budget(p),
    extra = Number.isFinite(needed) ? Math.max(0, needed - Number(p.mon)) : 0;
  const levers = !c.success && Number(p.ret) > Number(p.cur) ? planLevers(p, needed, budget) : [];
  // สิ่งที่ควรทำควบคู่ (เงินสำรองฉุกเฉิน หนี้ ฯลฯ) ย้ายมาจากแท็บพฤติกรรมการเงิน และตัดข้อที่ซ้ำกับทางเลือกด้านบน
  const steps = RWBehaviourLens.nextSteps ? RWBehaviourLens.nextSteps(p, RW_BEHAVIOUR_MODEL, { needed }) : [];
  const cards = levers.length
    ? `<h3 class="lever-title">ทางเลือกที่ทำให้เงินพอใช้ถึงอายุ ${p.end} ปี</h3>` +
      `<p class="hint">เลือกทำข้อใดข้อหนึ่ง แต่ละข้อคิดจากการปรับเพียงด้านเดียว</p>` +
      `<ol class="lever-list">${levers
        .map(
          x =>
            `<li class="${x.lever ? '' : 'muted'} ${x.warn ? 'warn' : ''} ${x.combo ? 'combo' : ''}"><div class="lever-text"><p>${x.text}</p>${x.meta ? `<small>${x.meta}</small>` : ''}</div>` +
            (x.lever ? `<button type="button" class="button small" data-action="apply-lever" data-levers="${esc(JSON.stringify(x.lever))}">ลองใช้ค่านี้</button>` : '') +
            `</li>`
        )
        .join('')}</ol>` +
      `<p class="hint">ปรับหลายด้านร่วมกันได้ในช่อง "กำหนดตัวเลขเอง" ด้านล่าง</p>`
    : '';
  const todo = steps.length
    ? `<h3 class="lever-title">ควรทำควบคู่</h3><ul class="todo-list">${steps
        .map(a => `<li class="${a.warn ? 'warn' : ''}"><span>${esc(a.text)}</span>${RWBehaviourLens.goButton(a.go)}</li>`)
        .join('')}</ul>`
    : '';
  const fields = [
    ['mon', 'เงินออมต่อเดือน', 'บาท', 1000],
    ['savAdd', 'เพิ่มเงินต้นอีก', 'บาท', 1000],
    ['ret', 'อายุที่ต้องการเกษียณ', 'ปี', 1],
    ['exp', 'ค่าใช้จ่ายหลังเกษียณต่อเดือน', 'บาท', 1000]
  ]
    .map(
      ([key, label, unit, step]) =>
        `<div class="field"><label for="adjust-${key}">${label}</label>` +
        (unit === 'บาท'
          ? `<div class="input"><input id="adjust-${key}" type="text" class="money-input" inputmode="decimal" autocomplete="off" maxlength="20" value="${esc(moneyText(key === 'savAdd' ? state.lever?.savAdd || 0 : p[key]))}" data-adjust="${key}"><span>${unit}</span></div></div>`
          : `<div class="input"><input id="adjust-${key}" type="number" min="0" step="${step}" value="${esc(p[key])}" data-adjust="${key}"><span>${unit}</span></div></div>`)
    )
    .join('');
  return (
    `<section class="card rw-adjust" id="retirement-action">` +
    `<div class="rw-adjust-head"><div><h2>ลองปรับแผน</h2>` +
    `<p class="hint">ผลที่ทดลองจะยังไม่บันทึกลงแผน จนกว่าจะกด "บันทึกเป็นเวอร์ชันใหม่"</p></div>` +
    `${state.lever ? '<span class="tag neutral">กำลังทดลอง · ยังไม่บันทึก</span>' : ''}</div>` +
    cards +
    todo +
    `<h3 class="lever-title">กำหนดตัวเลขเอง</h3>` +
    `<div class="rw-adjust-form" id="plan-adjust">${fields}` +
    `<button class="button dark" type="button" data-action="apply-plan-adjust">ดูผล</button></div>` +
    `<p class="adjust-estimate" id="adjust-estimate" aria-live="polite"></p><p id="adjust-error" class="error" role="alert"></p>` +
    (state.lever
      ? '<div class="trial-buttons"><button class="button small" data-action="reset-levers">กลับไปใช้แผนที่บันทึก</button><button class="button small primary" data-action="save-levers">บันทึกเป็นเวอร์ชันใหม่</button></div>'
      : '') +
    `</section>`
  );
}
