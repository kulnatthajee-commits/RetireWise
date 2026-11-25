// หน้า 5 — สูตรและแหล่งอ้างอิง (#method)
// หน้าอ่านอย่างเดียว: อธิบายวิธีคำนวณ เกณฑ์ สมมติฐาน และที่มาของข้อมูล ไม่แสดงตัวเลขจากแผนของผู้ใช้
'use strict';

const METHOD_LINKS = {
  bot: 'https://www.bot.or.th/th/our-roles/monetary-policy/monetary-policy-target.html',
  set: 'https://media.set.or.th/set/Documents/2023/Dec/TSI_eBook_FL_004_Retirement_Planning.pdf',
  townsend: 'https://doi.org/10.7910/DVN/SJIYDT',
  ses: 'https://www.nso.go.th/nsoweb/nso/survey_detail/qC?set_lang=th',
  findex: 'https://microdata.worldbank.org/catalog/7985'
};

// ลิงก์ออกนอกเว็บ เปิดแท็บใหม่
const methodLink = (url, label) => `<a href="${url}" target="_blank" rel="noopener">${label} ↗</a>`;

// หัวข้อของแต่ละส่วน: เลข + ชื่อ + คำอธิบายสั้น 1 บรรทัด
const methodHead = (no, title, lead) =>
  `<div class="mp-head"><span class="mp-no">${no}</span><div><h2>${title}</h2>${lead ? `<p>${lead}</p>` : ''}</div></div>`;

function methodPage() {
  return (
    `<div class="method-page mp"><h1 class="mp-title">สูตรและแหล่งอ้างอิง</h1>` +
    methodFormula() +
    methodLevels() +
    methodAssumptions() +
    careerMethod() +
    methodData() +
    `</div>`
  );
}

// 1) สมการหลัก (สมการ 1–8) พร้อมความหมายของตัวแปร · ตัวอย่างและสูตรรายเดือนพับไว้
function methodFormula() {
  const vars = [
    ['E<sub>0</sub> / E<sub>R</sub>', 'ค่าใช้จ่ายหลังเกษียณ ค่าเงินปีนี้ / ณ วันเกษียณ'],
    ['π / i', 'อัตราเงินเฟ้อ / ผลตอบแทนแท้จริงหลังเกษียณ'],
    ['r<sub>pre</sub> / r<sub>post</sub>', 'ผลตอบแทนก่อน / หลังเกษียณ'],
    ['n / m', 'จำนวนงวดถึงวันเกษียณ / หลังเกษียณ'],
    ['S<sub>0</sub> / PMT', 'เงินออมปัจจุบัน / เงินออมต่องวด'],
    ['F<sub>req</sub> / F<sub>have</sub>', 'เงินที่ต้องมี / เงินที่คาดว่าจะมี ณ วันเกษียณ'],
    ['PMT<sub>add</sub> / s', 'เงินที่ต้องออมเพิ่มต่อเดือน / เงินออมเพิ่มขึ้นต่อปี'],
    ['PMT<sub>k</sub> / U', 'เงินออมงวดที่ k / มูลค่า ณ วันเกษียณของเงินออมเดือนละ 1 บาท'],
    ['B<sub>t</sub> / W<sub>t</sub>', 'เงินคงเหลือต้นงวด / ค่าใช้จ่ายงวดนั้นหลังหักรายได้']
  ];
  return (
    `<section class="card mp-card" id="mp-formula">${methodHead(1, 'สมการหลัก', 'หลักมูลค่าเงินตามเวลา (Time Value of Money) แปลงอัตรารายปีเป็นรายเดือนด้วยสมการ (8)')}` +
    `<div class="mp-eq-grid">` +
    [
      ['1', 'ค่าใช้จ่าย ณ วันเกษียณ', 'E<sub>R</sub> = E<sub>0</sub> × (1 + π)<sup>n</sup>'],
      ['2', 'ผลตอบแทนแท้จริงหลังเกษียณ', 'i = (1 + r<sub>post</sub>) ÷ (1 + π) − 1'],
      ['3', 'เงินที่ต้องมี ณ วันเกษียณ', 'F<sub>req</sub> = E<sub>R</sub> × (1 + i) × [1 − (1 + i)<sup>−m</sup>] ÷ i'],
      ['4', 'เงินที่คาดว่าจะมี ณ วันเกษียณ', 'F<sub>have</sub> = S<sub>0</sub> × (1 + r<sub>pre</sub>)<sup>n</sup> + Σ<sub>k=1…n</sub> PMT<sub>k</sub> × (1 + r<sub>pre</sub>)<sup>n−k</sup>' +
        '<small>PMT<sub>k</sub> = PMT × (1 + s)<sup>⌊(k−1)/12⌋</sup> · ถ้า s = 0 จะได้ PMT × [(1 + r<sub>pre</sub>)<sup>n</sup> − 1] ÷ r<sub>pre</sub></small>'],
      ['5', 'สัดส่วนความพร้อม', 'ความพร้อม (%) = F<sub>have</sub> ÷ F<sub>req</sub> × 100'],
      ['6', 'เงินที่ต้องออมเพิ่มต่อเดือน', 'PMT<sub>add</sub> = (F<sub>req</sub> − F<sub>have</sub>) ÷ U' +
        '<small>U = Σ<sub>k=1…n</sub> (1 + s)<sup>⌊(k−1)/12⌋</sup> × (1 + r<sub>pre</sub>)<sup>n−k</sup> · ถ้า s = 0 จะได้ U = [(1 + r<sub>pre</sub>)<sup>n</sup> − 1] ÷ r<sub>pre</sub></small>'],
      ['7', 'เงินคงเหลือหลังเกษียณ', 'B<sub>t+1</sub> = (B<sub>t</sub> − W<sub>t</sub>) × (1 + r<sub>post</sub>)'],
      ['8', 'อัตรารายเดือน', 'r<sub>m</sub> = (1 + r)<sup>1/12</sup> − 1']
    ]
      .map(([n, t, eq]) => `<div class="mp-eq"><span>(${n}) ${t}</span><div>${eq}</div></div>`)
      .join('') +
    `</div>` +
    `<dl class="mp-vars">${vars.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>` +
    `<p class="mp-note">อายุที่เงินคงเหลือ B<sub>t</sub> ไม่พอจ่าย W<sub>t</sub> เป็นครั้งแรก คืออายุที่เงินออมหมด · n, m นับเป็นเดือน และใช้อัตรารายเดือนจากสมการ (8) ทุกสมการ</p>` +
    `<p class="mp-note">ที่มาของสูตร: (1) มูลค่าในอนาคต · (2) สมการฟิชเชอร์ (Fisher, 1930) · (3) มูลค่าปัจจุบันของเงินงวดต้นงวด (annuity due) · (4) มูลค่าในอนาคตของเงินงวด และเงินงวดที่เพิ่มขึ้น (growing annuity) · (6) เงินงวดสะสมทุน (sinking fund) · (8) อัตราผลตอบแทนต่องวด · อ้างอิงตำรา Brealey, Myers &amp; Allen, <i>Principles of Corporate Finance</i></p>` +
    `<details class="mp-more"><summary>ตัวอย่างแทนค่า</summary>` +
    `<p>อายุ 30 ปี เกษียณ 60 ปี ใช้เงินถึง 85 ปี · E<sub>0</sub> = 20,000 บาท/เดือน · π = 3% · r<sub>pre</sub> = 5% · r<sub>post</sub> = 4% · S<sub>0</sub> = 100,000 บาท · PMT = 5,000 บาท/เดือน · s = 0</p>` +
    `<ul class="mp-result"><li>E<sub>R</sub> ≈ 48,545 บาท/เดือน</li><li>F<sub>req</sub> ≈ 12,943,349 บาท</li><li>F<sub>have</sub> ≈ 4,509,074 บาท</li>` +
    `<li>ความพร้อม ≈ 34.84%</li><li>PMT<sub>add</sub> ≈ 10,344 บาท/เดือน</li><li>เงินออมหมดเมื่ออายุ 68 ปี</li></ul></details>` +
    `<details class="mp-more"><summary>สูตรรายเดือนที่ใช้จำลองในระบบ</summary>` +
    `<div class="mp-eq-block">g<sub>m</sub> = (1 + r)<sup>1/12</sup>` +
    `<br>ก่อนเกษียณ: B<sub>m+1</sub> = max(0, (B<sub>m</sub> + L<sub>m</sub>) × g<sub>m</sub> + C<sub>m</sub> + M<sub>m</sub> + I<sub>m</sub> − E<sub>m</sub>)` +
    `<br>หลังเกษียณ: B<sub>m+1</sub> = max(0, B<sub>m</sub> + L<sub>m</sub> + I<sub>m</sub> − E<sub>m</sub>) × g<sub>m</sub>` +
    `<br>เงินที่ต้องมี: Q<sub>m</sub> = max(0, Q<sub>m+1</sub> ÷ g<sub>m</sub> + E<sub>m</sub> − I<sub>m</sub> − L<sub>m</sub>)</div>` +
    `<p>C = เงินออมต่อเดือน · M = นายจ้างสมทบ · I = รายได้ · L = เงินก้อน · E = ค่าใช้จ่ายของเดือน · เงินที่ต้องมีคือสมการ (3) คำนวณย้อนทีละเดือนจากอายุสิ้นสุดแผนถึงวันเกษียณ เพื่อรองรับรายรับรายจ่ายที่ไม่คงที่ ถ้าไม่มีรายการอื่นจะได้ผลเท่าสมการ (3) พอดี</p>` +
    `<p>เงินออมต่อเดือนที่ต้องการ คือยอดน้อยที่สุดที่ทำให้ไม่มีเดือนใดเงินไม่พอ และเงินปลายแผนถึงเป้าหมาย</p></details>` +
    `</section>`
  );
}

// 2) เกณฑ์ระดับความพร้อม 4 ระดับ + ตัวชี้วัดเพิ่มเติมในหน้าผล
function methodLevels() {
  const levels = [
    [1, 'ต้องปรับแผนอย่างมาก', 'เงินที่คาดว่าจะมี ต่ำกว่า 50% ของเงินที่ต้องมี'],
    [2, 'ยังมีเงินที่ขาด', '50% ถึงต่ำกว่า 80% ของเงินที่ต้องมี'],
    [3, 'ใกล้ถึงเป้าหมาย', 'อย่างน้อย 80% แต่ยังไม่ผ่านเงื่อนไขระดับ 4'],
    [4, 'เงินออมเพียงพอตามแผน', 'ไม่มีเดือนใดเงินไม่พอ และเงินปลายแผนถึงเป้าหมาย']
  ];
  return (
    `<section class="card mp-card" id="mp-levels">${methodHead(2, 'ระดับความพร้อม', 'เกณฑ์ที่โครงงานกำหนด คำนวณจากสูตร ไม่ใช่ผลจากโมเดล ML')}` +
    `<div class="mp-levels">${levels
      .map(([n, t, d]) => `<div class="mp-level lv${n}"><span>ระดับ ${n}</span><b>${t}</b><small>${d}</small></div>`)
      .join('')}</div>` +
    `<h3 class="mp-sub">ตัวชี้วัดเพิ่มเติมในหน้าผล</h3>` +
    `<dl class="mp-defs">` +
    `<div><dt>อัตราทดแทนรายได้หลังเกษียณ</dt><dd>รายได้หลังเกษียณเดือนแรก ÷ ค่าใช้จ่ายเดือนแรกหลังเกษียณ</dd></div>` +
    `<div><dt>ต้นทุนของการรอ</dt><dd>เงินออมต่อเดือนที่ต้องใช้ ถ้าเริ่มออมช้าลง 5 หรือ 10 ปี</dd></div>` +
    `</dl></section>`
  );
}

// 3) สมมติฐานเริ่มต้นของระบบ (ผู้ใช้ปรับได้ในขั้นที่ 4)
function methodAssumptions() {
  const rows = [
    ['อัตราเงินเฟ้อ', '2% ต่อปี', `กึ่งกลางกรอบเป้าหมาย 1–3% ของ ${methodLink(METHOD_LINKS.bot, 'ธปท.')}`],
    ['เงินออมเพิ่มขึ้นต่อปี', '2% ต่อปี', 'เท่ากับเงินเฟ้อเริ่มต้น ผู้ใช้ปรับได้ ใส่ 0 ถ้าไม่ออมเพิ่ม'],
    ['ผลตอบแทนก่อน / หลังเกษียณ', '3% / 2% ต่อปี', 'ค่าตั้งต้นของโครงงาน ปรับได้ หรือเลือกไม่คิดผลตอบแทน'],
    ['ค่าใช้จ่ายหลังเกษียณ', 'ปรับตามเงินเฟ้อถึงวันเกษียณ', 'เลือก "ไม่ปรับ" ได้ในขั้นที่ 3 หลังเกษียณยังเพิ่มตามเงินเฟ้อทั้ง 2 แบบ'],
    ['แผนแบบเบื้องต้น', 'เกษียณ 60 ปี · ใช้เงินถึง 90 ปี', 'นับสวัสดิการเฉพาะเบี้ยยังชีพผู้สูงอายุ'],
    ['กรณีเงินเฟ้อ', '±1% จากแผน', 'ทดสอบความไว ไม่ใช่การพยากรณ์'],
    ['กรณีอายุยืน', 'ใช้เงินถึง 95 ปี', 'ตัวเลขอื่นในแผนเท่าเดิม'],
    ['ทางเลือกปรับแผน', 'เกษียณไม่เกิน 65 ปี', 'และไม่เสนอให้ลดค่าใช้จ่ายหลังเกษียณเกิน 30%']
  ];
  return (
    `<section class="card mp-card" id="mp-assumptions">${methodHead(3, 'สมมติฐานเริ่มต้น', 'ค่าที่ระบบใช้เมื่อผู้ใช้ไม่ได้เปลี่ยน ไม่ใช่การรับประกันผลจริง')}` +
    `<div class="table-wrap"><table class="mp-table"><thead><tr><th scope="col">รายการ</th><th scope="col">ค่าที่ใช้</th><th scope="col">ที่มา / หมายเหตุ</th></tr></thead><tbody>${rows
      .map(([a, b, c]) => `<tr><th scope="row">${a}</th><td><b>${b}</b></td><td>${c}</td></tr>`)
      .join('')}</tbody></table></div>` +
    `<p class="mp-note">หลักการปรับค่าใช้จ่ายตามเงินเฟ้อ อ้างอิง ${methodLink(METHOD_LINKS.set + '#page=19', 'คู่มือเงินเก็บหลังเกษียณ ตลาดหลักทรัพย์ฯ')}</p>` +
    `</section>`
  );
}

// 4) สวัสดิการตามสายงาน: สูตรเดียวกับ js/core/career.js และแหล่งอ้างอิงจาก RWCareer.SOURCES
function careerMethod() {
  const links = key => RWCareer.SOURCES[key].map(([label, url]) => `<li>${methodLink(url, esc(label))}</li>`).join('');
  const rows = [
    ['บำนาญชราภาพ ประกันสังคม ม.33', 'ค่าจ้างเฉลี่ย 60 เดือนสุดท้าย × (20% + 1.5% × ปีที่ส่งเกิน 15 ปี)', 'ส่งครบ 15 ปี · ค่าจ้างไม่เกินเพดาน · ส่งไม่ถึง 15 ปีได้บำเหน็จ'],
    ['บำนาญชราภาพ ประกันสังคม ม.39', '4,800 × (20% + 1.5% × ปีที่ส่งเกิน 15 ปี)', 'ใช้ค่าจ้างฐาน 4,800 บาท'],
    ['บำเหน็จชราภาพ ประกันสังคม ม.40', 'ทางเลือก 2: 50 × เดือน · ทางเลือก 3: 150 × เดือน', 'รับเป็นเงินก้อนเมื่ออายุ 60 ปี'],
    ['บำนาญข้าราชการ (สมาชิก กบข.)', 'เงินเดือนเฉลี่ย 60 เดือนสุดท้าย × อายุราชการ ÷ 50', 'ไม่เกิน 70% ของเงินเดือนเฉลี่ย'],
    ['บำนาญข้าราชการ (ไม่เป็นสมาชิก กบข.)', 'เงินเดือนเดือนสุดท้าย × อายุราชการ ÷ 50', 'ไม่เกินเงินเดือนเดือนสุดท้าย'],
    ['ค่าชดเชยเกษียณ', 'เงินเดือน ÷ 30 × จำนวนวันตามอายุงาน', '30–400 วัน ตาม พ.ร.บ.คุ้มครองแรงงาน มาตรา 118'],
    ['กองทุนการออมแห่งชาติ (กอช.)', 'ยอดออมต่อปี × อัตราที่รัฐสมทบ', '50% / 80% / 100% ตามอายุ ไม่เกิน 1,800 บาทต่อปี'],
    ['เบี้ยยังชีพผู้สูงอายุ', 'ตามช่วงอายุ', '600–1,000 บาทต่อเดือน (ไม่นับให้ข้าราชการที่ได้บำนาญ)']
  ];
  return (
    `<section class="card mp-card" id="mp-career">${methodHead(4, 'สวัสดิการตามสายงาน', 'เลือกสายงานในขั้นที่ 1 ระบบประมาณเงินที่จะได้รับ และเพิ่มเป็นรายการให้อัตโนมัติ')}` +
    `<div class="table-wrap"><table class="mp-table"><thead><tr><th scope="col">สวัสดิการ</th><th scope="col">สูตร</th><th scope="col">เงื่อนไข</th></tr></thead><tbody>${rows
      .map(([a, b, c]) => `<tr><th scope="row">${a}</th><td>${b}</td><td>${c}</td></tr>`)
      .join('')}</tbody></table></div>` +
    `<p class="mp-note">ตัวอย่าง: ส่งประกันสังคม ม.33 ครบ 25 ปี ค่าจ้างเฉลี่ย 15,000 บาท → 15,000 × (20% + 1.5% × 10) = 5,250 บาท/เดือน</p>` +
    `<details class="mp-more"><summary>แหล่งอ้างอิงของสูตรสวัสดิการ</summary><div class="mp-sources">` +
    [
      ['ประกันสังคม ม.33', 'sso'],
      ['ประกันสังคม ม.39', 'sso39'],
      ['บำนาญข้าราชการ', 'gov'],
      ['ค่าชดเชยเกษียณ', 'severance'],
      ['กองทุนสำรองเลี้ยงชีพ', 'pvd'],
      ['ประกันสังคม ม.40 และ กอช.', 'freelance'],
      ['เบี้ยยังชีพผู้สูงอายุ', 'elderly']
    ]
      .map(([t, k]) => `<div><b>${t}</b><ul>${links(k)}</ul></div>`)
      .join('') +
    `</div></details></section>`
  );
}

// 5) ข้อมูลอ้างอิงที่แสดงในหน้าผล (ใช้เปรียบเทียบเท่านั้น ไม่เปลี่ยนผลคำนวณ)
function methodData() {
  const items = [
    ['Townsend Thai Monthly Survey', 'แท็บพฤติกรรมการเงิน', 'จัดกลุ่มพฤติกรรมการเงินของครัวเรือนไทยด้วย K-Means 4 กลุ่ม จาก 3 ตัวชี้วัด: เงินเหลือต่อรายได้ · เดือนที่เงินฝากรองรับรายจ่าย · หนี้ต่อรายได้ทั้งปี', methodLink(METHOD_LINKS.townsend, 'Harvard Dataverse (Month 0–160)')],
    ['SES 2568 · สำนักงานสถิติแห่งชาติ', 'แท็บเทียบครัวเรือนไทย', 'ค่าใช้จ่ายเฉลี่ยของครัวเรือนไทยรายหมวด แยกตามภาค', methodLink(METHOD_LINKS.ses, 'หน้าโครงการ สสช.')],
    ['World Bank Global Findex 2025', 'แท็บเทียบครัวเรือนไทย', 'สัดส่วนคนไทยแต่ละช่วงอายุที่ออมเงินไว้ใช้ยามชรา (ข้อมูลประเทศไทย 1,000 คน)', methodLink(METHOD_LINKS.findex, 'World Bank Microdata')]
  ];
  return (
    `<section class="card mp-card" id="mp-data">${methodHead(5, 'ข้อมูลอ้างอิง', 'ใช้เปรียบเทียบในหน้าผลเท่านั้น ไม่เปลี่ยนผลคำนวณ และข้อมูลผู้ใช้ไม่ถูกนำไปฝึกโมเดล')}` +
    `<div class="mp-data">${items
      .map(([t, tab, d, link]) => `<div class="mp-source"><span class="tag neutral">${tab}</span><b>${t}</b><p>${d}</p>${link}</div>`)
      .join('')}</div></section>`
  );
}
