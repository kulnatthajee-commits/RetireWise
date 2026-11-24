// เทียบค่าใช้จ่ายกับตารางสำรวจ SES ของสำนักงานสถิติฯ (ข้อมูลสรุป ไม่เปลี่ยนเป้าหมายของแผน)
(function () {
  'use strict';
  const REGION_KEYS = ['national', 'greater_bangkok', 'central', 'north', 'northeast', 'south'];
  const METRICS = [
    'total_expenditure',
    'consumption_expenditure',
    'food_non_alcoholic_beverages',
    'housing_total',
    'imputed_rent',
    'actual_rent',
    'utilities',
    'communication',
    'transport_excluding_communication',
    'healthcare',
    'family_transfers'
  ];
  const CATEGORIES = [
    {
      key: 'food',
      label: 'อาหารและเครื่องดื่ม',
      metric: 'food_non_alcoholic_beverages',
      note: 'SES ไม่รวมแอลกอฮอล์/ยาสูบ และรวมอาหารที่ได้มาโดยไม่ซื้อ'
    },
    {
      key: 'home',
      label: 'บ้านและค่าน้ำไฟ',
      metric: 'housing_total',
      note: 'SES รวมค่าเช่าประเมินบ้านที่ไม่ได้จ่ายเงินจริงและของใช้ในบ้าน'
    },
    {
      key: 'travel',
      label: 'เดินทาง',
      metric: 'transport_excluding_communication',
      note: 'SES รวมค่าซื้อยานพาหนะและการเดินทางพิเศษเฉลี่ยต่อเดือน'
    },
    {
      key: 'internet',
      label: 'สื่อสาร / โทรศัพท์',
      metric: 'communication',
      note: 'ข้อมูล SES เป็นมูลค่าการบริโภคของทั้งครัวเรือน'
    },
    {
      key: 'health',
      label: 'สุขภาพ / ประกัน',
      metric: 'healthcare',
      note: 'คนละขอบเขต: หมวดของคุณรวมประกัน แต่ตัวเลข SES นี้เป็นเวชภัณฑ์และค่ารักษา'
    },
    {
      key: 'family',
      label: 'ส่งให้ครอบครัว',
      metric: 'family_transfers',
      note: 'SES รวมทั้งเงินและสิ่งของที่ส่งให้บุคคลนอกครัวเรือน'
    }
  ];
  const finite = x =>
    (typeof x === 'number' || typeof x === 'string') &&
    String(x).trim() !== '' &&
    Number.isFinite(Number(x));
  const amount = x => (finite(x) && Number(x) >= 0 ? Number(x) : null);
  function validateData(data) {
    const fail = () => {
      throw new TypeError('ข้อมูลตาราง SES ไม่พร้อม');
    };
    if (
      !data ||
      data.schema_version !== 1 ||
      !data.source ||
      !Number.isInteger(data.source.survey_year) ||
      typeof data.source.title !== 'string' ||
      !data.groups
    )
      fail();
    for (const key of REGION_KEYS) {
      const g = data.groups[key];
      if (
        !g ||
        typeof g.label_th !== 'string' ||
        !g.metrics ||
        !METRICS.every(
          k =>
            typeof g.metrics[k] === 'number' && Number.isFinite(g.metrics[k]) && g.metrics[k] >= 0
        ) ||
        g.metrics.total_expenditure <= 0
      )
        fail();
      if (
        g.metrics.consumption_expenditure > g.metrics.total_expenditure + 1 ||
        g.metrics.imputed_rent > g.metrics.housing_total + 1
      )
        fail();
    }
    return data;
  }
  function regionOptions(data) {
    try {
      validateData(data);
    } catch (_) {
      return [['national', 'ทั่วประเทศ (ข้อมูลพื้นที่ยังไม่พร้อม)']];
    }
    // สสช. แบ่งข้อมูลเป็น 5 พื้นที่ (ภาคตะวันออกและตะวันตกรวมอยู่ในภาคกลาง) จึงบอกให้ชัดในตัวเลือก
    const SHORT = {
      national: 'ทั่วประเทศ (ยังไม่เลือกพื้นที่)',
      greater_bangkok: 'กรุงเทพฯ และปริมณฑล 3 จังหวัด',
      central: 'ภาคกลาง ตะวันออก และตะวันตก',
      north: 'ภาคเหนือ',
      northeast: 'ภาคตะวันออกเฉียงเหนือ',
      south: 'ภาคใต้'
    };
    return REGION_KEYS.map(key => [key, SHORT[key] || data.groups[key].label_th]);
  }
  function analyze(plan, data) {
    try {
      validateData(data);
    } catch (_) {
      return {
        status: 'unavailable',
        message: 'ข้อมูลอ้างอิง SES ยังไม่พร้อม ผลคำนวณแผนเกษียณยังใช้ได้ตามปกติ'
      };
    }
    const p = plan && typeof plan === 'object' ? plan : {},
      chosen = p.ses?.region;
    const region = REGION_KEYS.includes(chosen) ? chosen : 'national',
      group = data.groups[region];
    const hasPlan = !!plan && typeof plan === 'object',
      household = p.scope === 'household',
      detailed = p.monthlyMode === 'items' && Array.isArray(p.monthlyItems);
    const items = detailed ? p.monthlyItems : [],
      categories = CATEGORIES.map(c => ({
        ...c,
        own: null,
        entries: 0,
        incomplete: false,
        reference: group.metrics[c.metric]
      }));
    let currentCashLiving = 0,
      expense = 0,
      family = 0,
      incomplete = false,
      unmapped = 0,
      unmappedEntries = 0;
    if (detailed) {
      if (!items.length) incomplete = true;
      for (const item of items) {
        if (!item || !['expense', 'family', 'debt', 'retirement', 'saving'].includes(item.kind)) {
          incomplete = true;
          continue;
        }
        if (!['expense', 'family'].includes(item.kind)) continue;
        const n = amount(item.amount),
          category = item.kind === 'family' ? 'family' : item.category;
        const c = categories.find(c => c.key === category);
        if (c) {
          c.entries++;
          if (n === null) c.incomplete = true;
          else c.own = (c.own ?? 0) + n;
        } else {
          unmappedEntries++;
          if (n !== null) unmapped += n;
        }
        if (n === null) {
          incomplete = true;
          continue;
        }
        if (item.kind === 'family') family += n;
        else expense += n;
        currentCashLiving += n;
      }
      if (incomplete) currentCashLiving = null;
    } else {
      expense = amount(p.finance?.cashExpense);
      family = null;
      currentCashLiving = null;
    }
    for (const c of categories) if (c.incomplete) c.own = null;
    return {
      status: !hasPlan ? 'no_plan' : household ? 'household' : 'personal',
      household,
      region,
      group,
      source: data.source,
      selection: region === 'national' ? 'national_default' : 'region',
      detailed,
      incomplete,
      currentCashLiving,
      expense,
      family,
      target: amount(p.exp),
      categories,
      unmapped,
      unmappedEntries,
      comparability: 'cash_vs_economic_partial',
      missingCategories: categories.filter(c => !c.entries).map(c => c.key)
    };
  }
  function expenseDistribution(data, region) {
    const d = data?.expense_bands_by_region,
      g = d?.groups?.[region];
    if (
      !d ||
      d.source?.table !== 'ค.9' ||
      !Array.isArray(d.bands) ||
      d.bands.length !== 8 ||
      !g ||
      !Array.isArray(g.percentages) ||
      g.percentages.length !== d.bands.length
    )
      throw new TypeError('ตารางช่วงรายจ่ายไม่พร้อม');
    let cumulative = 0,
      previous = -1;
    const rows = d.bands.map((band, i) => {
      const share = g.percentages[i],
        lower = band.lower_inclusive ?? band.lower_exclusive + 1,
        upper = band.upper_inclusive;
      if (
        typeof share !== 'number' ||
        !Number.isFinite(share) ||
        share < 0 ||
        share > 100 ||
        !Number.isInteger(lower) ||
        lower !== previous + 1 ||
        typeof band.label_th !== 'string' ||
        (i < d.bands.length - 1 ? !Number.isInteger(upper) || upper < lower : upper !== null)
      )
        throw new TypeError('ช่วงรายจ่ายไม่ต่อเนื่อง');
      const rawLower = cumulative;
      cumulative += share;
      previous = upper;
      return {
        ...band,
        lower,
        share,
        rawLower,
        rawUpper: cumulative,
        cumulativeLower: Math.min(100, rawLower),
        cumulativeUpper: Math.min(100, cumulative),
        marker: g.printed_zero_markers?.[band.id] || null
      };
    });
    if (Math.abs(cumulative - 100) > 0.5) throw new TypeError('ผลรวมตารางช่วงรายจ่ายไม่ถูกต้อง');
    return { rows, total: cumulative, source: d.source };
  }
  function expensePosition(plan, data) {
    const a = analyze(plan, data);
    if (a.status === 'unavailable') return { status: 'unavailable' };
    let distribution;
    try {
      distribution = expenseDistribution(data, a.region);
    } catch (_) {
      return { status: 'unavailable', region: a.region };
    }
    const common = { region: a.region, groupLabel: a.group.label_th, ...distribution };
    if (a.status === 'no_plan' || !a.household) return { ...common, status: a.status };
    if (a.target === null) return { ...common, status: 'missing_amount' };
    // ตาราง SES ใช้หลักบาทเต็ม จึงปัดเฉพาะตอนค้นหา ไม่ปัดค่าในแผน
    const lookupAmount = Math.round(a.target),
      band = distribution.rows.find(
        r =>
          lookupAmount >= r.lower &&
          (r.upper_inclusive === null || lookupAmount <= r.upper_inclusive)
      );
    if (!band) return { ...common, status: 'unavailable' };
    return {
      ...common,
      status: band.share === 0 ? 'rounded_zero_band' : 'contextual_interval',
      amount: a.target,
      lookupAmount,
      band
    };
  }
  const api = Object.freeze({
    validateData,
    regionOptions,
    analyze,
    expensePosition
  });

  if (typeof module !== 'undefined') module.exports = api;
  else globalThis.RWSES = api;
})();
