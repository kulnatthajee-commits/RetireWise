// ปุ่มและช่องกรอกทั้งหมดของหน้าเว็บ: กดปุ่ม พิมพ์ค่า เปลี่ยนตัวเลือก แล้วส่งงานต่อให้แต่ละหน้า
'use strict';

document.addEventListener('submit', e => {
  if (e.target.id === 'quick-form') {
    e.preventDefault();
    return saveQuick();
  }
  if (e.target.id === 'plan-form') {
    e.preventDefault();
    if (state.step === 3) return saveDraft();
    readInputs();
    if (!checkStep(state.step)) {
      render();
      focusError();
      return;
    }
    state.step++;
    render();
    scrollToForm();
  }
});

// ช่องจำนวนเงิน: ใส่จุลภาคระหว่างพิมพ์ และคงตำแหน่งเคอร์เซอร์ไว้ที่เดิม
function formatMoneyInput(el) {
  const raw = el.value,
    caret = el.selectionStart ?? raw.length,
    kept = raw.slice(0, caret).replace(/[^\d.]/g, '').length;
  let clean = raw.replace(/[^\d.]/g, '');
  const dot = clean.indexOf('.');
  if (dot >= 0) clean = clean.slice(0, dot + 1) + clean.slice(dot + 1).replace(/\./g, '');
  const text = moneyText(clean);
  if (text === raw) return;
  el.value = text;
  let pos = 0,
    seen = 0;
  while (pos < text.length && seen < kept) {
    if (/[\d.]/.test(text[pos])) seen++;
    pos++;
  }
  el.setSelectionRange?.(pos, pos);
}

// ตัวเลขสายงานที่กรอกเกินช่วงที่เป็นไปได้: แสดงข้อความเตือนใต้ช่องทันทีระหว่างพิมพ์ (ช่องว่างไม่เตือน รอให้กดถัดไป)
function showLiveCareerError(el, message) {
  const box = el.closest('.field');
  if (!box) return;
  box.querySelector('.error')?.remove();
  box.classList.toggle('has-error', !!message);
  box.querySelectorAll('[aria-invalid]').forEach(x => x.removeAttribute('aria-invalid'));
  if (!message) return;
  box.querySelector('.input')?.setAttribute('aria-invalid', 'true');
  el.setAttribute('aria-invalid', 'true');
  const div = document.createElement('div');
  div.className = 'error';
  div.id = el.id + '_err';
  div.textContent = message;
  box.appendChild(div);
}

document.addEventListener('input', e => {
  if (['cur', 'ret', 'end'].includes(e.target.dataset?.field) && $('#age-timeline-wrap'))
    $('#age-timeline-wrap').innerHTML = ageTimeline({
      cur: $('#f_cur')?.value,
      ret: $('#f_ret')?.value,
      end: $('#f_end')?.value
    });
  if (e.target.classList?.contains('money-input')) formatMoneyInput(e.target);
  if (e.target.dataset?.adjust) adjustEstimate();
  const el = e.target;
  if (el.dataset.field === 'planMode') return;
  if (el.dataset.field) {
    delete state.errors[el.dataset.field];
    if (el.dataset.field === 'retirementExpenseBase') delete state.errors.exp;
    // กรอกแล้วให้กรอบแดงและข้อความเตือนของช่องนั้นหายทันที
    if (String(el.value).trim() !== '') {
      const box = el.closest('.field, .has-error');
      box?.classList.remove('has-error');
      box?.querySelectorAll('.error').forEach(x => x.remove());
      box?.querySelectorAll('[aria-invalid]').forEach(x => x.removeAttribute('aria-invalid'));
      el.removeAttribute('aria-invalid');
    }
    let value = inputValue(el);
    if (
      (el.type === 'number' || el.classList.contains('money-input')) &&
      el.dataset.field.startsWith('finance.') &&
      value === ''
    )
      value = null;
    set(state.draft, el.dataset.field, value);
    if (el.dataset.field.startsWith('career.') && el.type !== 'checkbox' && el.tagName !== 'SELECT')
      showLiveCareerError(el, String(value).trim() === '' ? '' : RWCareer.careerErrors(state.draft)[el.dataset.field]);
    if (el.dataset.field.endsWith('.customCategory')) refreshMonthlyFilter();
    // ช่องเงินเดือนก่อนเกษียณ (ไม่บังคับ) แสดงเงินเดือนปัจจุบันเป็นตัวเลขสีจาง
    const finalOf = { 'career.gov.salary': '#f_career_gov_finalSalary', 'career.sev.salary': '#f_career_sev_finalSalary' }[el.dataset.field];
    if (finalOf && $(finalOf)) $(finalOf).placeholder = moneyText(value);
    refreshAssetPreview();
    refreshConditionalFields();
    // ขั้นหลังเกษียณ: สร้างแถวจากสายงานและสมาชิกใหม่ เพื่อให้สรุปด้านข้างตรงกับที่กรอก
    if (state.step >= 2 && !state.quick) {
      RWPlanning.syncHousehold(state.draft);
      RWCareer.syncCareer(state.draft);
    }
    if ($('#form-summary')) $('#form-summary').innerHTML = formSummary();
    // ตัวเลขของสายอาชีพ: อัปเดตเฉพาะกล่องผลประมาณ ไม่วาดฟอร์มใหม่ (ไม่ให้เคอร์เซอร์หลุด)
    if (el.dataset.field.startsWith('career.') && $('#career-block')) {
      const tmp = document.createElement('div');
      tmp.innerHTML = careerForm(state.draft);
      const fresh = tmp.querySelectorAll('.career-card'),
        now = document.querySelectorAll('#career-block .career-card');
      now.forEach((card, i) => {
        const a = card.querySelector('.career-result'),
          b = fresh[i]?.querySelector('.career-result');
        if (a && b) a.innerHTML = b.innerHTML;
        else if (a) a.remove();
        else if (b) card.insertBefore(b, card.querySelector('.career-sources'));
      });
    }
  }
});

document.addEventListener('change', e => {
  const el = e.target;
  if (el.dataset.field === 'includeCurrentExpense') {
    readInputs();
    render();
    return;
  }
  // เปลี่ยนแผนส่วนบุคคล/ครัวเรือน หรือเปลี่ยนระยะเวลาที่ส่งเงินให้สมาชิก ต้องวาดฟอร์มใหม่
  if (
    el.dataset.field === 'scope' ||
    /^household\.members\.\d+\.mode$/.test(el.dataset.field) ||
    ['career.path', 'career.pvd', 'career.elderly', 'career.sso.wageMode'].includes(el.dataset.field)
  ) {
    const y = scrollY;
    readInputs();
    render();
    window.scrollTo(0, y);
    return;
  }
  if (el.dataset.field === 'ses.region') {
    readInputs();
    render();
    return;
  }
  if (el.dataset.field === 'planMode') {
    const previous = state.draft.planMode;
    readInputs();
    state.draft.planMode = previous;
    RWPlanning.setPlanMode(state.draft, el.value);
    state.errors = {};
    render();
    return;
  }
  if (el.dataset.field?.endsWith('.customCategory')) {
    readInputs();
    render();
    return;
  }

  if (el.dataset.retirementSource) {
    readInputs();
    const spec = RETIREMENT_SOURCES.find(x => x[0] === el.dataset.retirementSource);
    if (!spec) return;
    const [key, label, kind] = spec;
    if (el.checked) {
      if (state.draft[kind].length >= 20) {
        notice('เพิ่มได้ไม่เกิน 20 รายการ', 'error');
        render();
        return;
      }
      const start = Number(state.draft.ret),
        end = Number(state.draft.end);
      state.draft[kind].push(
        kind === 'lumps'
          ? { sourceKey: key, label, amount: '', age: start, type: 'income', basis: 'today' }
          : { sourceKey: key, label, amount: '', start, end, basis: 'today', index: true }
      );
    } else state.draft[kind] = state.draft[kind].filter(x => x.sourceKey !== key);
    render();
    return;
  }
  if (el.dataset.field?.endsWith('.category')) {
    readInputs();
    const i = Number(el.dataset.field.split('.')[1]),
      x = state.draft.monthlyItems[i];
    x.kind = ['family', 'retirement', 'saving', 'debt'].includes(x.category)
      ? x.category
      : 'expense';
    RWPlanning.syncMonthly(state.draft);
    render();
    return;
  }
  if (
    el.dataset.field &&
    (el.dataset.field === 'assetInventoryComplete' ||
      el.dataset.field.endsWith('.excludeFromRetirement') ||
      el.dataset.field === 'futureSavingOverride' ||
      el.dataset.field === 'monthlyConfirmed' ||
      el.dataset.field.endsWith('.kind') ||
      (el.dataset.field.startsWith('assetEntries.') && el.dataset.field.endsWith('.type')))
  ) {
    readInputs();
    render();
    return;
  }
  if (el.id === 'result-version') {
    state.version = Number(el.value);
    state.lever = null;
    render();
  }
  if (el.dataset.comparePlan !== undefined) {
    const i = Number(el.dataset.comparePlan);
    state.compare[i] = { id: el.value, v: last(state.plans.find(x => x.id === el.value)).v };
    render();
  }
  if (el.dataset.compareVersion !== undefined) {
    state.compare[Number(el.dataset.compareVersion)].v = Number(el.value);
    render();
  }
});

document.addEventListener('click', e => {
  const a = e.target.closest('a');
  if (a?.getAttribute('href')?.startsWith('#')) {
    const route = a.getAttribute('href').slice(1);
    if (ROUTES.some(x => x[0] === route)) {
      e.preventDefault();
      if (state.page === 'form') readInputs();
      go(route);
      return;
    }
  }
  const button = e.target.closest('button');
  if (!button) return;
  const d = button.dataset;
  if (d.open) {
    state.active = d.open;
    state.version = null;
    state.lever = null;
    return go('results');
  }
  if (d.edit) return editPlan(d.edit);
  if (d.copy) {
    if (!canAddPlans()) return notice(planLimitText(), 'error');
    const original = state.plans.find(x => x.id === d.copy),
      inp = clone(last(original).inp);
    inp.name = 'สำเนา · ' + original.name;
    state.plans.push({ id: uid(), name: inp.name, versions: [{ v: 1, at: Date.now(), inp }] });
    persist();
    return render();
  }
  if (d.delete) {
    state.trash = state.plans.find(x => x.id === d.delete);
    state.plans = state.plans.filter(x => x.id !== d.delete);
    persist();
    render();
    notice(
      'ย้ายแผนออกจากรายการแล้ว กู้คืนได้ก่อนปิดหน้านี้',
      'info',
      '<button class="button small" data-action="undo-delete">กู้คืน</button>'
    );
    return;
  }
  if (d.formStep !== undefined) {
    readInputs();
    const target = Number(d.formStep);
    if (target > state.step)
      for (let i = state.step; i < target; i++)
        if (!checkStep(i)) {
          state.step = i;
          render();
          focusError();
          return;
        }
    state.step = target;
    state.errors = {};
    render();
    scrollToForm();
    return;
  }
  const action = d.action;
  if (!action) return;
  if (action === 'remove-monthly') {
    readInputs();
    state.draft.monthlyItems.splice(Number(d.index), 1);
    RWPlanning.syncMonthly(state.draft);
    render();
    return;
  }
  if (action === 'convert-assets') {
    readInputs();
    const f = state.draft.finance,
      sav = Number(state.draft.sav) || 0,
      cash = Number(f.cashDeposits) || 0,
      total = Number(f.assets);
    state.draft.assetManualBackup = clone({ sav: state.draft.sav, finance: f });
    state.draft.assetEntryMode = 'items';
    state.draft.assetInventoryComplete = false;
    state.draft.assetEntries = [
      {
        label: 'เงินออมจากแผนเดิม',
        type: 'deposit',
        balance: cash,
        retirementAmount: Math.min(sav, cash)
      }
    ];
    if (sav > cash)
      state.draft.assetEntries.push({
        label: 'เงินเกษียณส่วนอื่นจากแผนเดิม',
        type: 'investment',
        balance: sav - cash,
        retirementAmount: sav - cash
      });
    const rest = total - Math.max(sav, cash);
    if (Number.isFinite(rest) && rest > 0)
      state.draft.assetEntries.push({
        label: 'ทรัพย์สินอื่นจากแผนเดิม (โปรดแจกแจง)',
        type: 'property',
        balance: rest,
        retirementAmount: 0
      });
    delete state.draft.assetAllocationMode;
    RWPlanning.enableSimpleSavings(state.draft);
    RWPlanning.syncAssets(state.draft);
    render();
    notice('สร้างรายการจากยอดเดิมแล้ว โปรดตรวจประเภทและยอดทั้งหมดก่อนยืนยันว่าครบ');
    return;
  }
  if (action === 'add-asset') {
    readInputs();
    if (state.draft.assetEntries.length >= 30) {
      notice('เพิ่มรายการได้ไม่เกิน 30 รายการ', 'error');
      return;
    }
    state.draft.assetEntries.push({
      label: '',
      type: 'deposit',
      balance: '',
      retirementAmount: 0,
      excludeFromRetirement: false
    });
    render();
    return;
  }
  if (action === 'remove-asset') {
    readInputs();
    state.draft.assetEntries.splice(Number(d.index), 1);
    RWPlanning.syncAssets(state.draft);
    render();
    return;
  }
  if (action === 'use-monthly-saving') {
    readInputs();
    state.draft.futureSavingOverride = false;
    RWPlanning.syncMonthly(state.draft);
    render();
    return;
  }
  if (action === 'undo-sample' && state.sampleBackup) {
    const backup = state.sampleBackup;
    state.draft = backup.draft;
    state.edit = backup.edit;
    state.step = backup.step;
    state.sampleBackup = null;
    state.errors = {};
    render();
    notice('คืนข้อมูลก่อนกรอกตัวอย่างแล้ว');
    return;
  }

  if (action === 'add-health') {
    readInputs();
    const bands = state.draft.healthPremiums || (state.draft.healthPremiums = []);
    if (bands.length >= 20) return notice('เพิ่มได้ไม่เกิน 20 ช่วง', 'error');
    const start = bands.length ? Number(bands.at(-1).end) : Number(state.draft.ret);
    if (start >= Number(state.draft.end))
      return notice(
        'หากต้องการเบี้ยหลายช่วง ให้ปรับอายุสิ้นสุดช่วงเดิมก่อน เช่น 60–65 แล้วเพิ่มช่วง 65–90',
        'info'
      );
    bands.push({
      amount: '',
      everyMonths: 12,
      start,
      end: Number(state.draft.end),
      basis: 'today',
      index: true
    });
    render();
    return;
  }
  if (action === 'remove-health') {
    readInputs();
    state.draft.healthPremiums.splice(Number(d.index), 1);
    render();
    return;
  }
  if (action === 'goto-adjust') {
    document.getElementById('retirement-action')?.scrollIntoView({ block: 'start', behavior: 'smooth' });
    return;
  }
  if (action === 'apply-lever') {
    // data-levers = ค่าที่ปรับ (อาจหลายด้านพร้อมกันสำหรับทางเลือกผสม)
    state.lever = { ...(state.lever || {}), ...JSON.parse(d.levers) };
    render();
    document.getElementById('retirement-action')?.scrollIntoView({ block: 'start' });
    return;
  }
  if (action === 'try-required-saving') {
    state.lever = { ...(state.lever || {}), mon: Number(d.amount) };
    state.adjustOpen = false;
    render();
    document.getElementById('retirement-action')?.scrollIntoView({ block: 'start' });
    return;
  }
  if (action === 'apply-plan-adjust') {
    const change = {};
    document
      .querySelectorAll('[data-adjust]')
      .forEach(el => (change[el.dataset.adjust] = inputValue(el)));
    const p = adjustedPlan(change),
      errors = Finance.validate(p);
    if (Object.keys(errors).length) {
      $('#adjust-error').textContent = Object.values(errors).join(' · ');
      return;
    }
    state.lever = {
      ...(state.lever || {}),
      ...Object.fromEntries(Object.entries(change).map(([k, v]) => [k, Number(v)]))
    };
    render();
    $('#retirement-action')?.scrollIntoView({ block: 'start' });
    return;
  }
  if (action === 'new') return newPlan();
  if (action === 'new-quick') return newQuickPlan();
  if (action === 'detail-from-quick') return editPlan(state.active, 0, true);
  if (action === 'sample') return samplePlan();
  if (action === 'cancel') return go('plans');
  if (action === 'back') {
    readInputs();
    state.step--;
    state.errors = {};
    render();
    scrollToForm();
    return;
  }
  if (action === 'edit-current') return editPlan(state.active, Number(d.step) || 0);
  if (action === 'add-item') {
    readInputs();
    const kind = d.kind;
    if (state.draft[kind].length >= 20) {
      notice('เพิ่มได้ไม่เกิน 20 รายการ', 'error');
      return;
    }
    const start = Math.max(Number(state.draft.cur) || 18, Number(state.draft.ret) || 60),
      end = Math.max(start + 1, Number(state.draft.end) || 90);
    state.draft[kind].push(
      kind === 'lumps'
        ? { label: '', amount: '', type: 'income', age: start, basis: 'today' }
        : { label: '', amount: '', start, end, basis: 'today', index: true }
    );
    const y = scrollY;
    render();
    window.scrollTo(0, y);
    return;
  }
  if (action === 'add-debt' || action === 'remove-debt') {
    readInputs();
    state.debtOpen = action === 'add-debt';
    if (action === 'remove-debt') {
      state.draft.finance.debts = null;
      state.draft.finance.debtEndAge = null;
      delete state.errors['finance.debts'];
      delete state.errors['finance.debtEndAge'];
    }
    const y = scrollY;
    render();
    window.scrollTo(0, y);
    if (action === 'add-debt') document.getElementById('f_finance_debts')?.focus({ preventScroll: true });
    return;
  }
  if (action === 'ses-on' || action === 'ses-off') {
    readInputs();
    const r = RWPlanning.applySesCategories(state.draft, action === 'ses-on');
    if (r.error) {
      state.draft.sesCategories = false;
      notice(r.error, 'error');
    }
    RWPlanning.syncMonthly(state.draft);
    const y = scrollY;
    render();
    window.scrollTo(0, y);
    return;
  }
  if (action === 'fill-ses') {
    readInputs();
    const p = state.draft,
      ref = sesReference(p);
    let n = 0;
    for (const x of p.monthlyItems || []) {
      const v = sesValue(p, x, ref);
      if (Number.isFinite(v) && String(x.amount ?? '').trim() === '') {
        x.amount = Math.round(v);
        n++;
      }
    }
    RWPlanning.syncMonthly(p);
    const y = scrollY;
    render();
    window.scrollTo(0, y);
    return notice(n ? `ใส่ค่าเฉลี่ย สสช. ${n} หมวดแล้ว ปรับให้ตรงกับของคุณได้` : 'ทุกหมวดมียอดอยู่แล้ว');
  }
  if (action === 'add-member') {
    readInputs();
    const h = (state.draft.household ||= RWPlanning.emptyHousehold());
    if (h.members.length >= RWPlanning.MAX_MEMBERS)
      return notice(`เพิ่มได้ไม่เกิน ${RWPlanning.MAX_MEMBERS} คน`, 'error');
    h.members.push(RWPlanning.emptyMember());
    const y = scrollY;
    render();
    window.scrollTo(0, y);
    document.getElementById(`f_household_members_${h.members.length - 1}_amount`)?.focus();
    return;
  }
  if (action === 'remove-member') {
    readInputs();
    state.draft.household.members.splice(Number(d.index), 1);
    RWPlanning.syncHousehold(state.draft);
    const y = scrollY;
    render();
    window.scrollTo(0, y);
    return;
  }
  if (action === 'remove-item') {
    readInputs();
    state.draft[d.kind].splice(Number(d.index), 1);
    const y = scrollY;
    render();
    window.scrollTo(0, y);
    return;
  }
  if (action === 'reset-levers') {
    state.lever = null;
    state.adjustOpen = false;
    render();
    return;
  }
  if (action === 'save-levers') {
    const pl = active(),
      inp = clone(currentPlan());
    if (Object.keys(Finance.validate(inp)).length) {
      notice('ตรวจค่าที่ปรับก่อนบันทึก', 'error');
      return;
    }
    addVersion(pl, inp);
    state.version = null;
    state.lever = null;
    persist();
    render();
    notice('บันทึกทางเลือกเป็นเวอร์ชันใหม่แล้ว');
    return;
  }
  if (action === 'export')
    return download(
      JSON.stringify(
        {
          app: 'RetireWise',
          schemaVersion: 2,
          exportedAt: new Date().toISOString(),
          plans: state.plans
        },
        null,
        2
      ),
      'RetireWise-backup.json',
      'application/json'
    );
  if (action === 'import') return $('#import-file').click();
  if (action === 'csv') {
    const p = currentPlan(),
      c = Finance.calculate(p),
      rows = RWLedger.rows(p, c, Finance.buildSchedule(p), new Date().getFullYear() + 543, {
        all: true
      }),
      headers = [
        'อายุ ณ วันเกิด',
        'ปี พ.ศ. (ประมาณ)',
        'ช่วงอายุ',
        'เงินสะสมต้นช่วง',
        'เงินออม',
        'นายจ้างสมทบ',
        'รายได้ประจำ',
        'เงินก้อนรับ',
        'ผลเติบโตสุทธิ',
        'ค่าใช้จ่าย',
        'เงินที่ขาดในปีนั้น',
        'เงินที่ขาดรวมถึงปีนั้น',
        'เงินคงเหลือปลายช่วง'
      ];
    const text =
      '\ufeff' +
      headers.join(',') +
      '\n' +
      rows
        .map(r =>
          [
            r.age,
            r.year,
            r.initial ? 'เริ่มแผน' : r.from + '–' + r.age,
            ...[
              'start',
              'contribution',
              'employer',
              'income',
              'lump',
              'growth',
              'expense',
              'unfunded',
              'cumulativeShortage',
              'end'
            ].map(k => Math.round(r[k]))
          ].join(',')
        )
        .join('\n');
    return download(text, 'RetireWise-cashflow.csv', 'text/csv;charset=utf-8');
  }
  if (action === 'result-tab') return selectResultTab(d.tab);
  if (action === 'download-raw-backup' && rawBackup) {
    storageLocked = false;
    return download(rawBackup, 'RetireWise-ข้อมูลเดิม.json', 'application/json');
  }
  if (action === 'undo-delete' && state.trash) {
    if (!canAddPlans()) return notice(planLimitText(), 'error');
    state.plans.push(state.trash);
    state.trash = null;
    persist();
    render();
    notice('กู้คืนแผนแล้ว');
  }
});

$('#import-file').addEventListener('change', async e => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try {
    if (file.size > 5e6) throw Error('ไฟล์ใหญ่เกิน 5 MB');
    let data;
    try {
      data = JSON.parse(await file.text());
    } catch (_) {
      throw Error('ไฟล์ไม่ใช่ JSON ที่ถูกต้อง');
    }
    const { plans, skipped } = parsePlans(data);
    if (!plans.length) throw Error('ไม่พบแผนที่ใช้ได้ในไฟล์');
    if (!canAddPlans(plans.length))
      throw Error(
        `ไฟล์มี ${plans.length} แผน แต่เพิ่มได้อีก ${MAX_PLANS - state.plans.length} แผน (สูงสุด ${MAX_PLANS} แผน) กรุณาลบแผนที่ไม่ใช้ก่อน`
      );
    // ตรวจครบแล้วจึงเพิ่มและบันทึก ถ้าผิดตรงไหนจะไม่มีอะไรถูกบันทึก
    for (const p of plans) p.id = uid();
    state.plans.push(...plans);
    persist();
    state.compare = [];
    go('plans');
    notice(
      `นำเข้า ${plans.length} แผนเป็นสำเนาแล้ว${skipped ? ` (ข้าม ${skipped} แผนรุ่นเก่าหรือแผนที่ข้อมูลไม่ถูกต้อง)` : ''} ข้อมูลเดิมยังอยู่ ตรวจรายการและผลคำนวณรุ่นใหม่ก่อนใช้`
    );
  } catch (error) {
    notice('นำเข้าไม่สำเร็จ: ' + error.message, 'error');
  }
});

// ช่องตัวเลข: ห้ามพิมพ์ e, + (เลขยกกำลัง) และห้ามพิมพ์เครื่องหมายลบในช่องที่ไม่รับค่าติดลบ
// ช่องจำนวนเงินรับเฉพาะตัวเลข จุดทศนิยม และจุลภาค
document.addEventListener('keydown', e => {
  const el = e.target;
  if (el?.classList?.contains('money-input')) {
    if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !/[\d.,]/.test(e.key)) e.preventDefault();
    return;
  }
  if (el?.type !== 'number') return;
  if (['e', 'E', '+'].includes(e.key) || (e.key === '-' && !(Number(el.min) < 0)))
    e.preventDefault();
});
