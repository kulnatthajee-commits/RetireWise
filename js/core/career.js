// สายอาชีพและสวัสดิการเกษียณของไทย
// ผู้ใช้เลือกสาย → ระบบประมาณบำนาญตามสูตรของสายนั้น แล้วแปลงเป็นแถว "รายได้หลังเกษียณ" ในแผน
// เครื่องคำนวณไม่เปลี่ยน: แถวที่สร้างให้ผลเท่ากับกรอกเองด้วยมือ
// แหล่งอ้างอิงของแต่ละสูตรอยู่ใน SOURCES (แสดงในหน้าเว็บด้วย)
(function () {
  'use strict';
  // ใช้กฎตัวเลขเดียวกับ planning.js (ไม่รับ 1e5, 0x10)
  const Planning = typeof module !== 'undefined' ? require('./planning.js') : RWPlanning;
  const finite = Planning.isNumber;
  const isObject = x => x && typeof x === 'object' && !Array.isArray(x);
  // อายุเริ่มทำงานได้ตามกฎหมายแรงงาน 15 ปี ใช้ตรวจว่าจำนวนปีที่ทำงานไม่เกินอายุ
  const WORK_START_AGE = 15;
  const blank = v => v === '' || v === null || v === undefined || String(v).trim() === '';

  const PATHS = [
    { key: 'private', label: 'พนักงานบริษัท / ลูกจ้างเอกชน', sub: 'สลิปเงินเดือนมีหัก "ประกันสังคม" ทุกเดือน (มาตรา 33)' },
    { key: 'gov_gpf', label: 'ข้าราชการ (สมาชิก กบข.)', sub: 'บรรจุตั้งแต่ 27 มี.ค. 2540 เป็นสมาชิก กบข. ทุกคน · ถ้าไม่แน่ใจเลือกข้อนี้' },
    { key: 'gov_old', label: 'ข้าราชการ (ไม่ได้เป็นสมาชิก กบข.)', sub: 'บรรจุก่อน 27 มี.ค. 2540 และเลือกไม่สมัคร กบข. · ใช้บำนาญสูตรเดิม' },
    { key: 'self39', label: 'เคยทำงานประจำ แล้วส่งประกันสังคมต่อเอง', sub: 'ลาออกจากงานประจำแล้ว จ่ายประกันสังคมเองทุกเดือน (มาตรา 39)' },
    { key: 'freelance', label: 'อาชีพอิสระ / ฟรีแลนซ์ / ค้าขาย', sub: 'ไม่มีนายจ้าง · สมัครประกันสังคมมาตรา 40 หรือ กอช. เองได้' },
    { key: 'student', label: 'ยังเรียนอยู่ / ยังไม่ได้เริ่มทำงาน', sub: 'เลือกสายงานที่คาดว่าจะทำ หรือยังไม่ทราบก็ได้' },
    { key: 'none', label: 'ไม่มีสวัสดิการเกษียณ', sub: 'นับเฉพาะเบี้ยยังชีพผู้สูงอายุ ถ้าไม่แน่ใจเลือกข้อนี้ได้' }
  ];
  // นักศึกษา: สายงานที่คาดว่าจะทำหลังเรียนจบ
  const STUDENT_EXPECT = [
    ['unknown', 'ยังไม่ทราบ'],
    ['private', 'พนักงานบริษัท / ลูกจ้างเอกชน (ประกันสังคม มาตรา 33)'],
    ['freelance', 'อาชีพอิสระ / ฟรีแลนซ์ / ค้าขาย (ประกันสังคม มาตรา 40)']
  ];
  // มาตรา 40: ทางเลือกที่ 2 ได้เงินออมชราภาพเดือนละ 50 บาท ทางเลือกที่ 3 เดือนละ 150 บาท
  // และทางเลือกที่ 3 ได้เพิ่มอีก 10,000 บาทเมื่อส่งครบ 180 เดือน (ไม่รวมผลประโยชน์ตอบแทนรายปี)
  const M40_OPTIONS = [
    ['', 'ไม่ได้สมัคร / ไม่ทราบ'],
    ['1', 'ทางเลือกที่ 1 (70 บาท/เดือน) ไม่มีเงินชราภาพ'],
    ['2', 'ทางเลือกที่ 2 (100 บาท/เดือน)'],
    ['3', 'ทางเลือกที่ 3 (300 บาท/เดือน)']
  ];

  // แหล่งทางการอยู่บนสุดของแต่ละหัวข้อ ข่าวใช้เป็นแหล่งเสริม
  const SOURCES = {
    sso: [
      ['กรมประชาสัมพันธ์: ประกันสังคมแนะวิธีคำนวณบำนาญชราภาพ (20% + 1.5% ต่อทุก 12 เดือนที่เกิน 180 เดือน)', 'https://www.prd.go.th/th/content/category/detail/id/31/iid/303450'],
      ['ประชาชาติธุรกิจ: ราชกิจจานุเบกษาประกาศกฎกระทรวงเพดานค่าจ้าง ม.33 พ.ศ. 2568 (17,500 / 20,000 / 23,000 บาท)', 'https://www.prachachat.net/sd-plus/sdplus-hr/news-1936370'],
      ['KTC: เพดานค่าจ้างใหม่ 2569 และตัวอย่างคำนวณบำนาญ 17,500 × 27.5%', 'https://www.ktc.co.th/article/knowledge/age-range-retirement-funds'],
      ['กรุงศรี The Coach (ต.ค. 2569): สูตรเดิมเฉลี่ย 60 เดือน เทียบสูตร CARE', 'https://www.krungsri.com/th/krungsri-the-coach/life/retirement/calculate-money-social-security-retire'],
      ['กสิกรไทย K-Wealth: สูตร CARE ใครได้เพิ่ม ใครได้ลด', 'https://www.kasikornbank.com/th/kwealth/Pages/a747-t4-hyb-new-criteria-social-security-retirement-pension-kgth.aspx'],
      ['ไทยรัฐ: ครม. อนุมัติหลักการร่างกฎกระทรวงสูตร CARE 14 ก.ค. 2569 (มีผลหลังประกาศราชกิจจาฯ 180 วัน)', 'https://www.thairath.co.th/news/politic/2946249'],
      ['กรมประชาสัมพันธ์: ครม. เห็นชอบสูตร CARE (ยังไม่มีผลบังคับใช้)', 'https://region3.prd.go.th/th/content/category/detail/id/2438/iid/521961'],
      ['ไทยพีบีเอส Policy Watch: ผลประโยชน์ตอบแทนบำเหน็จชราภาพ ม.33/39 ปี 2568 = 2.97% ต่อปี', 'https://policywatch.thaipbs.or.th/article/life-283'],
      ['ฐานเศรษฐกิจ: สูตรบำนาญชราภาพ ม.33', 'https://www.thansettakij.com/business/economy/615918'],
      ['ไทยรัฐ: ส่ง 12–179 เดือน ได้บำเหน็จเท่าเงินสมทบชราภาพของลูกจ้างและนายจ้าง', 'https://www.thairath.co.th/money/economics/thai_economics/2495866'],
      ['PPTV: เงินชราภาพคิดเป็น 3% ของค่าจ้างที่ส่งเงินสมทบ', 'https://www.pptvhd36.com/news/%E0%B8%AA%E0%B8%B1%E0%B8%87%E0%B8%84%E0%B8%A1/168768'],
      ['ไทยพีบีเอส Policy Watch: สูตรบำนาญเดิมและสูตร CARE', 'https://policywatch.thaipbs.or.th/article/life-105'],
      ['กรุงเทพธุรกิจ: ปรับเพดานค่าจ้าง 17,500 / 20,000 / 23,000 บาท', 'https://www.bangkokbiznews.com/health/labour/1210657']
    ],
    sso39: [
      ['ไทยพีบีเอส Policy Watch: ม.39 ใช้ฐาน 4,800 บาท', 'https://policywatch.thaipbs.or.th/article/life-34'],
      ['KTC: ตัวอย่างคำนวณบำนาญ ม.39', 'https://www.ktc.co.th/article/knowledge/salary-man/money-security-retire']
    ],
    gov: [
      ['เดลินิวส์: สมาชิก กบข. ได้รับเงิน 2 ส่วน', 'https://www.dailynews.co.th/news/5085946/'],
      ['กรมส่งเสริมสหกรณ์: วิธีคำนวณบำเหน็จบำนาญ', 'https://www.cpd.go.th/images2/2021/document/earlycpd.pdf'],
      ['ม.สงขลานครินทร์: ตารางเปรียบเทียบ สมาชิก/ไม่เป็นสมาชิก กบข. และบำเหน็จดำรงชีพ 200,000 / 400,000 / 500,000 บาท', 'https://natres.psu.ac.th/nr/hr/wp-content/uploads/2024/05/ตารางเปรียบเทียบผลประโยขน์.pdf'],
      ['ไทยพีบีเอส: บำเหน็จดำรงชีพ 15 เท่าของบำนาญ แบ่งรับตามอายุ 60 / 65 / 70 ปี', 'https://www.thaipbs.or.th/now/content/1518']
    ],
    severance: [
      ['KTC: ค่าชดเชยตามอายุงาน 30–400 วัน', 'https://www.ktc.co.th/article/knowledge/salary-man/retire-benefits'],
      ['ฐานเศรษฐกิจ: ค่าชดเชยเมื่อเกษียณหรือเลิกจ้าง', 'https://www.thansettakij.com/general-news/532744']
    ],
    pvd: [
      ['ก.ล.ต.: อัตราเงินสะสมและเงินสมทบ 2–15%', 'https://www.sec.or.th/TH/Template3/Articles/2566/280666.pdf']
    ],
    freelance: [
      ['กอช. (เว็บไซต์ทางการ): รัฐสมทบ 50% / 80% / 100% ตามอายุ รวมไม่เกิน 1,800 บาทต่อปี', 'https://www.nsf.or.th/node/532'],
      ['กรมประชาสัมพันธ์: กอช. ออมได้ไม่เกิน 30,000 บาทต่อปี รัฐสมทบไม่เกิน 1,800 บาทต่อปี', 'https://www.prd.go.th/th/content/category/detail/id/33/iid/530734'],
      ['กรมประชาสัมพันธ์: ประกันสังคม ม.40 สามทางเลือก', 'https://www.prd.go.th/th/content/category/detail/id/31/iid/431017'],
      ['มติชน: ม.40 ทางเลือกที่ 2 บำเหน็จชราภาพ', 'https://www.matichon.co.th/publicize/news_1059683'],
      ['ผู้จัดการออนไลน์: ม.40 ทางเลือกที่ 3 เดือนละ 150 บาท และเพิ่ม 10,000 บาทเมื่อครบ 180 เดือน', 'https://mgronline.com/qol/detail/9660000001568'],
      ['ทำเนียบรัฐบาล: กอช. รัฐสมทบ 50% / 80% / 100% ตามอายุ ไม่เกิน 1,800 บาทต่อปี', 'https://media.thaigov.go.th/uploads/document/142/2024/03/pdf/Doc_20240301134347000000.pdf'],
      ['กรุงเทพธุรกิจ: กอช. บำนาญตลอดชีพเมื่ออายุ 60 ปี', 'https://www.bangkokbiznews.com/news/news-update/1239824']
    ],
    elderly: [
      ['กรมประชาสัมพันธ์: เบี้ยยังชีพผู้สูงอายุ 600–1,000 บาท', 'https://www.prd.go.th/th/content/category/detail/id/31/iid/484396']
    ]
  };

  function emptyCareer() {
    return {
      path: '',
      sso: { years: '', wage: '', wageMode: '' },
      pvd: false,
      gov: { salary: '', years: '', initial: '', finalSalary: '' },
      m39: { years: '' },
      sev: { salary: '', years: '', finalSalary: '' },
      m40: { option: '', years: '' },
      m40Lump: '',
      nsfYearly: '',
      nsfPension: '',
      student: { startAge: '', expect: 'unknown' },
      elderly: true
    };
  }
  function careerOf(p) {
    const base = emptyCareer(),
      c = isObject(p.career) ? p.career : base;
    for (const k of ['sso', 'gov', 'm39', 'sev', 'm40', 'student']) c[k] = { ...base[k], ...(isObject(c[k]) ? c[k] : {}) };
    for (const k of Object.keys(base)) if (c[k] === undefined) c[k] = base[k];
    p.career = c;
    return c;
  }

  // เพดานค่าจ้างประกันสังคม มาตรา 33 ตามปี ค.ศ. (ปรับขั้นบันไดตั้งแต่ 1 ม.ค. 2569)
  function ssoCeiling(year) {
    if (year < 2026) return 15000;
    if (year <= 2028) return 17500;
    if (year <= 2031) return 20000;
    return 23000;
  }
  // ค่าจ้างเฉลี่ย 60 เดือนสุดท้ายถูกจำกัดด้วยเพดานเฉลี่ยของ 5 ปีก่อนเกษียณ
  function ssoAverageCeiling(retireYear) {
    let s = 0;
    for (let y = retireYear - 5; y < retireYear; y++) s += ssoCeiling(y);
    return s / 5;
  }
  // อัตราบำนาญ: 20% เมื่อส่งครบ 180 เดือน + 1.5% ต่อทุก 12 เดือนที่เกิน
  function ssoRate(years) {
    const y = Math.floor(Number(years));
    return y < 15 ? 0 : 0.2 + 0.015 * (y - 15);
  }
  function ssoPension(years, wage, retireYear) {
    const cap = ssoAverageCeiling(retireYear),
      w = finite(wage) ? Math.min(Number(wage), cap) : cap;
    return { amount: Math.round(ssoRate(years) * w), wage: w, cap, rate: ssoRate(years) };
  }
  // ช่องเงินเดือนก่อนเกษียณของ ม.33: 'cap' = เงินเดือนถึงเพดาน (ไม่ต้องกรอก) · 'own' = ต่ำกว่าเพดาน กรอกเอง
  // แผนเก่าที่ไม่มี wageMode: ถ้ากรอกเงินเดือนไว้ถือว่าเป็น 'own'
  function ssoWageMode(c) {
    const m = c?.sso?.wageMode;
    if (m === 'cap' || m === 'own') return m;
    return blank(c?.sso?.wage) ? 'cap' : 'own';
  }
  const ssoWage = c => (ssoWageMode(c) === 'cap' ? '' : c.sso.wage);
  function sso39Pension(years) {
    return { amount: Math.round(ssoRate(years) * 4800), rate: ssoRate(years) };
  }
  // สมาชิก กบข.: เงินเดือนเฉลี่ย 60 เดือนสุดท้าย × อายุราชการ ÷ 50 ไม่เกิน 70% ของเงินเดือนเฉลี่ย
  function govGpfPension(salary, years) {
    const s = Number(salary),
      raw = (s * Number(years)) / 50;
    return { amount: Math.round(Math.min(raw, 0.7 * s)), capped: raw > 0.7 * s };
  }
  // ไม่เป็นสมาชิก กบข.: เงินเดือนเดือนสุดท้าย × อายุราชการ ÷ 50 ไม่เกินเงินเดือนเดือนสุดท้าย
  function govOldPension(salary, years) {
    const s = Number(salary),
      raw = (s * Number(years)) / 50;
    return { amount: Math.round(Math.min(raw, s)), capped: raw > s };
  }
  // บำเหน็จดำรงชีพ (ผู้รับบำนาญข้าราชการ): 15 เท่าของบำนาญรายเดือน รวมไม่เกิน 500,000 บาท
  // แบ่งรับ: อายุต่ำกว่า 65 ไม่เกิน 200,000 · ตั้งแต่ 65 รวมไม่เกิน 400,000 · ตั้งแต่ 70 รวมไม่เกิน 500,000
  // ไม่ลดบำนาญรายเดือน (หักจากบำเหน็จตกทอดที่ทายาทจะได้) เพดานเป็นยอดเงินจริง จึงคิดจากบำนาญ ณ วันเกษียณ
  const LIVING_LUMP_STEPS = [
    [0, 200000],
    [65, 400000],
    [70, 500000]
  ];
  function livingLump(monthlyPension, retireAge) {
    const total = Math.min(15 * Number(monthlyPension), 500000);
    if (!(total > 0)) return [];
    const out = [];
    let paid = 0;
    for (const [age, cap] of LIVING_LUMP_STEPS) {
      const amount = Math.min(total, cap) - paid;
      if (amount > 0) {
        const at = Math.max(age, Number(retireAge));
        const last = out[out.length - 1];
        if (last && last.age === at) last.amount += amount;
        else out.push({ age: at, amount: Math.round(amount) });
        paid += amount;
      }
    }
    return out;
  }
  // เงินบำเหน็จชราภาพ มาตรา 33 เมื่อส่งไม่ถึง 180 เดือน: เงินสมทบส่วนชราภาพ 3% ของค่าจ้าง
  // ส่ง 12 เดือนขึ้นไปได้ทั้งส่วนของลูกจ้างและนายจ้าง ไม่ถึง 12 เดือนได้เฉพาะส่วนของลูกจ้าง
  // ไม่รวมผลประโยชน์ตอบแทนรายปีที่ สปส. ประกาศ จึงเป็นค่าประมาณขั้นต่ำ
  function ssoLump(years, wage, retireYear) {
    const months = Math.round(Number(years) * 12);
    if (!(months > 0) || Number(years) >= 15) return { amount: 0, months: 0 };
    const w = ssoPension(15, wage, retireYear).wage,
      own = months * 0.03 * w;
    return { amount: Math.round(own * (months >= 12 ? 2 : 1)), months, wage: w };
  }
  // ค่าชดเชยเมื่อนายจ้างให้เกษียณ (กฎหมายคุ้มครองแรงงานถือเป็นการเลิกจ้าง)
  function severanceDays(years) {
    const y = Number(years);
    if (!(y > 0)) return 0;
    if (y >= 20) return 400;
    if (y >= 10) return 300;
    if (y >= 6) return 240;
    if (y >= 3) return 180;
    if (y >= 1) return 90;
    return y >= 120 / 365 ? 30 : 0;
  }
  function severancePay(salary, years) {
    const days = severanceDays(years);
    return { amount: Math.round((Number(salary) / 30) * days), days };
  }
  // มาตรา 40 ทางเลือกที่ 2 และ 3: เงินบำเหน็จชราภาพเมื่ออายุ 60 ปี
  function m40Lump(option, years) {
    const months = Math.round(Number(years) * 12);
    if (!(months > 0)) return 0;
    if (String(option) === '2') return 50 * months;
    if (String(option) === '3') return 150 * months + (months >= 180 ? 10000 : 0);
    return 0;
  }
  // กอช.: รัฐสมทบตามอายุ (ไม่เกิน 30 ปี 50% · 30–50 ปี 80% · เกิน 50 ปี 100%) ไม่เกิน 1,800 บาทต่อปี
  // นับเฉพาะส่วนที่รัฐสมทบ เงินที่ออมเองอยู่ในรายการ "ออมเพื่อเกษียณ" แล้ว ไม่รวมผลตอบแทน
  function nsfRate(age) {
    return age <= 30 ? 0.5 : age <= 50 ? 0.8 : 1;
  }
  function nsfMatch(yearly, fromAge, toAge) {
    const y = Math.min(30000, Math.max(0, Number(yearly) || 0));
    let total = 0;
    for (let a = Math.max(15, fromAge); a < Math.min(60, toAge); a++)
      total += Math.min(1800, nsfRate(a) * y);
    return Math.round(total);
  }
  const ELDERLY_TIERS = [
    [60, 70, 600],
    [70, 80, 700],
    [80, 90, 800],
    [90, 200, 1000]
  ];
  const hasEmployer = c => (c.path === 'private' && c.pvd === true) || c.path === 'gov_gpf';
  // นักศึกษา: จำนวนปีที่ทำงานตั้งแต่อายุเริ่มทำงานจนเกษียณ
  const studentYears = (c, ret) =>
    finite(c.student.startAge) ? Math.max(0, Number(ret) - Number(c.student.startAge)) : null;
  const elderlyAllowed = c => c.path && !['gov_gpf', 'gov_old'].includes(c.path);

  // เงินเดือนที่ใช้คิดบำนาญ/ค่าชดเชย: ถ้าผู้ใช้กรอก "เงินเดือนที่คาดว่าจะได้ก่อนเกษียณ" (ราคาวันนี้) ใช้ค่านั้น
  // ถ้าเว้นว่างใช้เงินเดือนปัจจุบัน (ไม่นับเงินเดือนที่เพิ่มตามอายุงาน)
  const useFinal = v => finite(v) && Number(v) > 0;
  const govSalary = c => (useFinal(c.gov.finalSalary) ? Number(c.gov.finalSalary) : Number(c.gov.salary));
  const sevSalary = c => (useFinal(c.sev.finalSalary) ? Number(c.sev.finalSalary) : Number(c.sev.salary));

  function careerErrors(p) {
    const e = {},
      c = careerOf(p);
    const num = (k, v, min, max, msg, optional = false) => {
      if (blank(v)) {
        if (!optional) e[k] = msg;
      } else if (!finite(v) || Number(v) < min || Number(v) > max) e[k] = `ใช้ค่า ${min.toLocaleString()}–${max.toLocaleString()}`;
    };
    if (c.path !== '' && !PATHS.some(x => x.key === c.path)) e['career.path'] = 'เลือกสายอาชีพจากรายการ';
    if (typeof c.pvd !== 'boolean') e['career.pvd'] = 'เลือกว่ามีกองทุนสำรองเลี้ยงชีพหรือไม่';
    if (typeof c.elderly !== 'boolean') e['career.elderly'] = 'เลือกว่าจะรวมเบี้ยยังชีพผู้สูงอายุหรือไม่';
    // จำนวนปีที่ทำงาน/ส่งสมทบ ต้องไม่เกิน (อายุเกษียณ − 15)
    const maxYears = Math.max(0, Math.min(50, Number(p.ret) - WORK_START_AGE)) || 0;
    const years = (k, v, msg) => {
      if (blank(v)) e[k] = msg;
      else if (!finite(v) || Number(v) < 0) e[k] = 'ใช้ตัวเลขตั้งแต่ 0 ขึ้นไป';
      else if (Number(v) > maxYears) e[k] = `จำนวนปีต้องไม่เกิน ${maxYears} ปี (อายุเกษียณ − ${WORK_START_AGE})`;
    };
    if (c.path === 'private') {
      years('career.sso.years', c.sso.years, 'กรอกจำนวนปีที่ส่งเงินสมทบ');
      if (ssoWageMode(c) === 'own') num('career.sso.wage', c.sso.wage, 1, 1e6, 'กรอกเงินเดือน หรือเลือกว่าเงินเดือนถึงเพดาน');
    }
    if (c.path === 'gov_gpf' || c.path === 'gov_old') {
      num('career.gov.salary', c.gov.salary, 1, 1e6, 'กรอกเงินเดือนปัจจุบัน');
      years('career.gov.years', c.gov.years, 'กรอกอายุราชการรวม');
      num('career.gov.initial', c.gov.initial, 0, 1e7, '', true);
      num('career.gov.finalSalary', c.gov.finalSalary, 1, 1e6, '', true);
    }
    if (c.path === 'private') {
      // ค่าชดเชยเกษียณ: กรอกทั้งสองช่อง หรือเว้นว่างทั้งคู่
      num('career.sev.salary', c.sev.salary, 0, 1e6, '', true);
      if (!blank(c.sev.years)) years('career.sev.years', c.sev.years, '');
      num('career.sev.finalSalary', c.sev.finalSalary, 1, 1e6, '', true);
      if (!e['career.sev.salary'] && !e['career.sev.years']) {
        if (blank(c.sev.salary) && !blank(c.sev.years)) e['career.sev.salary'] = 'กรอกเงินเดือน หรือเว้นว่างทั้งสองช่อง';
        if (!blank(c.sev.salary) && blank(c.sev.years)) e['career.sev.years'] = 'กรอกอายุงาน หรือเว้นว่างทั้งสองช่อง';
      }
    }
    if (c.path === 'self39') years('career.m39.years', c.m39.years, 'กรอกจำนวนปีที่ส่งเงินสมทบรวม');
    if (c.path === 'freelance') {
      if (!M40_OPTIONS.some(x => x[0] === String(c.m40.option ?? ''))) e['career.m40.option'] = 'เลือกทางเลือกจากรายการ';
      if (['2', '3'].includes(String(c.m40.option))) years('career.m40.years', c.m40.years, 'กรอกจำนวนปีที่ส่งเงินสมทบ');
      num('career.m40Lump', c.m40Lump, 0, 1e6, '', true);
      num('career.nsfYearly', c.nsfYearly, 0, 30000, '', true);
      num('career.nsfPension', c.nsfPension, 0, 1e5, '', true);
    }
    if (c.path === 'student') {
      const s = c.student.startAge;
      if (blank(s)) e['career.student.startAge'] = 'กรอกอายุที่คาดว่าจะเริ่มทำงาน';
      else if (!finite(s) || !Number.isInteger(Number(s)) || Number(s) < WORK_START_AGE || Number(s) > 99)
        e['career.student.startAge'] = `ใช้จำนวนเต็ม ${WORK_START_AGE}–99 ปี`;
      else if (finite(p.cur) && Number(s) < Number(p.cur))
        e['career.student.startAge'] = 'อายุเริ่มทำงานต้องไม่น้อยกว่าอายุปัจจุบัน';
      else if (finite(p.ret) && Number(s) >= Number(p.ret))
        e['career.student.startAge'] = 'อายุเริ่มทำงานต้องน้อยกว่าอายุเกษียณ';
      if (!STUDENT_EXPECT.some(x => x[0] === c.student.expect)) e['career.student.expect'] = 'เลือกจากรายการ';
    }
    return e;
  }

  function careerRows(p, year = new Date().getFullYear()) {
    const rows = { incomes: [], lumps: [] },
      c = careerOf(p),
      cur = Number(p.cur),
      ret = Number(p.ret),
      end = Number(p.end);
    if (!c.path || ![cur, ret, end].every(Number.isFinite) || end <= cur || ret < cur) return rows;
    // basis 'start' = ยอดเงินจริง ณ วันที่เริ่มรับ · basis 'today' = ยอดเป็นค่าเงินวันนี้ สูตรปรับตามเงินเฟ้อให้
    const income = (key, label, amount, start, basis = 'start') => {
      const s = Math.max(cur, start);
      if (amount > 0 && s < end)
        rows.incomes.push({ label, amount, start: s, end, basis, index: false, career: key });
    };
    const lump = (key, label, amount, age, basis = 'start') => {
      const a = Math.max(cur, age);
      if (amount > 0 && a < end) rows.lumps.push({ label, amount, age: a, type: 'income', basis, career: key });
    };
    // ช่องที่กรอกเกินช่วงที่เป็นไปได้ (เช่น 288888 ปี) ไม่นำมาคำนวณ ไม่งั้นสรุปด้านข้างจะโชว์ตัวเลขเกินจริง
    const bad = careerErrors(p),
      ok = (...keys) => keys.every(k => !bad[k]);
    const retireYear = year + (ret - cur);
    const ssoAge = Math.max(55, ret);
    // ส่งครบ 15 ปีได้บำนาญรายเดือน ไม่ถึง 15 ปีได้บำเหน็จเป็นเงินก้อน
    const sso33 = (years, wage) => {
      if (Number(years) >= 15)
        income('sso', 'เงินบำนาญชราภาพ ประกันสังคม มาตรา 33', ssoPension(years, wage, retireYear).amount, ssoAge);
      else lump('sso', 'เงินบำเหน็จชราภาพ ประกันสังคม มาตรา 33 (ประมาณ)', ssoLump(years, wage, retireYear).amount, ssoAge);
    };
    if (c.path === 'private' && finite(c.sso.years) && ok('career.sso.years', 'career.sso.wage')) sso33(c.sso.years, ssoWage(c));
    // ค่าชดเชยเกษียณ: เงินเดือนกรอกเป็นราคาวันนี้ ระบบปรับเงินเฟ้อถึงวันเกษียณ
    if (c.path === 'private' && finite(c.sev.salary) && finite(c.sev.years) && ok('career.sev.salary', 'career.sev.years', 'career.sev.finalSalary'))
      lump('severance', 'ค่าชดเชยเกษียณ (กฎหมายคุ้มครองแรงงาน)', severancePay(sevSalary(c), c.sev.years).amount, ret, 'today');
    if (c.path === 'self39' && finite(c.m39.years) && ok('career.m39.years'))
      income('sso39', 'เงินบำนาญชราภาพ ประกันสังคม มาตรา 39', sso39Pension(c.m39.years).amount, Math.max(55, ret));
    if ((c.path === 'gov_gpf' || c.path === 'gov_old') && finite(c.gov.salary) && finite(c.gov.years) && ok('career.gov.salary', 'career.gov.years', 'career.gov.finalSalary')) {
      const pension = c.path === 'gov_gpf' ? govGpfPension(govSalary(c), c.gov.years) : govOldPension(govSalary(c), c.gov.years);
      // ผู้ใช้กรอกเงินเดือนปัจจุบัน บำนาญที่ได้จึงเป็นค่าเงินวันนี้ (basis 'today')
      // สูตรปรับเป็นยอดเงินจริง ณ วันเกษียณด้วยอัตราเงินเฟ้อของแผน
      // รับราชการต่ำกว่า 10 ปี มีสิทธิบำเหน็จเท่านั้น (เงินเดือนสุดท้าย × อายุราชการ)
      if (Number(c.gov.years) >= 10) {
        income('gov', 'บำนาญข้าราชการ', pension.amount, ret, 'today');
        // บำเหน็จดำรงชีพ: เพดานเป็นยอดเงินจริง จึงแปลงบำนาญ (ค่าเงินวันนี้) เป็นยอด ณ วันเกษียณด้วยเงินเฟ้อของแผน
        const inf = Number.isFinite(Number(p.inf)) && p.inf !== '' && p.inf !== null ? Number(p.inf) / 100 : 0;
        for (const x of livingLump(pension.amount * Math.pow(1 + inf, ret - cur), ret))
          lump('gov_living', 'บำเหน็จดำรงชีพ (ข้าราชการบำนาญ)', x.amount, x.age);
      }
      else lump('gov', 'บำเหน็จข้าราชการ', Math.round(govSalary(c) * Number(c.gov.years)), ret, 'today');
      if (c.path === 'gov_gpf' && finite(c.gov.initial) && ok('career.gov.initial'))
        lump('gpf', 'เงินประเดิม / เงินชดเชย กบข.', Number(c.gov.initial), ret);
    }
    if (c.path === 'freelance') {
      // ยอดจากแอป SSO+ (ถ้ากรอก) ใช้แทนค่าที่ระบบประมาณจากทางเลือกและจำนวนปี
      const m40 = finite(c.m40Lump) && ok('career.m40Lump') ? Number(c.m40Lump) : ok('career.m40.years') ? m40Lump(c.m40.option, c.m40.years) : 0;
      lump('m40', 'เงินบำเหน็จชราภาพ ประกันสังคม มาตรา 40', m40, Math.max(60, ret));
      if (finite(c.nsfYearly) && ok('career.nsfYearly')) lump('nsf', 'เงินที่รัฐสมทบ กอช. (ประมาณ)', nsfMatch(c.nsfYearly, cur, ret), 60);
      // แผนเดิมที่กรอกบำนาญ กอช. ไว้ ยังนับต่อเหมือนเดิม
      if (finite(c.nsfPension) && ok('career.nsfPension')) income('nsf', 'บำนาญ กอช.', Number(c.nsfPension), 60);
    }
    if (c.path === 'student') {
      const y = studentYears(c, ret);
      if (y !== null && c.student.expect === 'private') sso33(Math.min(y, 50), '');
      if (y !== null && c.student.expect === 'freelance')
        lump('m40', 'เงินบำเหน็จชราภาพ ประกันสังคม มาตรา 40 ทางเลือกที่ 3 (ประมาณ)', m40Lump('3', Math.max(0, Math.min(60, ret) - Number(c.student.startAge))), Math.max(60, ret));
    }
    if (elderlyAllowed(c) && c.elderly !== false)
      for (const [a, b, amount] of ELDERLY_TIERS) {
        const s = Math.max(cur, a),
          e = Math.min(end, b);
        if (s < e) rows.incomes.push({ label: `เบี้ยยังชีพผู้สูงอายุ (อายุ ${a}${b < 200 ? '–' + (b - 1) : '+'})`, amount, start: s, end: e, basis: 'start', index: false, career: 'elderly' });
      }
    return rows;
  }

  // แทนที่แถวที่สร้างจากสายอาชีพ (แถวที่ผู้ใช้กรอกเองไม่ถูกแตะ)
  function syncCareer(p, year) {
    const c = careerOf(p);
    const rows = careerRows(p, year);
    for (const kind of ['incomes', 'lumps']) p[kind] = [...(p[kind] || []).filter(x => !x?.career), ...rows[kind]];
    // เงินสมทบจากนายจ้าง/รัฐ ใช้เฉพาะสายที่มี ถ้าเลือกสายอื่นให้เป็น 0
    if (c.path && !hasEmployer(c)) p.employer = 0;
    // นักศึกษาเริ่มออมเมื่อเริ่มทำงาน สายอื่นเริ่มออมตั้งแต่อายุปัจจุบัน
    // ตั้งค่าเฉพาะเมื่ออายุเริ่มทำงานถูกต้อง ถ้าไม่ถูก ข้อความเตือนแสดงที่ช่องอายุเริ่มทำงานช่องเดียว
    const start = Number(c.student.startAge);
    if (c.path === 'student' && finite(c.student.startAge) && Number.isInteger(start) && start >= Number(p.cur) && start < Number(p.ret))
      p.saveStart = start;
    else delete p.saveStart;
    return p;
  }

  const api = Object.freeze({
    PATHS,
    STUDENT_EXPECT,
    M40_OPTIONS,
    SOURCES,
    emptyCareer,
    careerOf,
    ssoCeiling,
    ssoAverageCeiling,
    ssoRate,
    ssoPension,
    ssoWageMode,
    ssoWage,
    sso39Pension,
    govGpfPension,
    govOldPension,
    ssoLump,
    severanceDays,
    severancePay,
    m40Lump,
    livingLump,
    nsfMatch,
    studentYears,
    elderlyAllowed,
    govSalary,
    careerErrors,
    careerRows,
    syncCareer
  });
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else globalThis.RWCareer = api;
})();
