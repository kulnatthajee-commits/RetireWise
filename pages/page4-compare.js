// หน้า 4 — เปรียบเทียบแผน (#compare)
// เทียบสองแผน/สองเวอร์ชันแบบข้างกัน
'use strict';

function comparePage() {
  if (!state.plans.length)
    return '<section class="card"><h1>เปรียบเทียบแผน</h1><p>สร้างแผนหรือบันทึกหลายเวอร์ชันเพื่อลองทางเลือก</p><button class="button primary" data-action="new">สร้างแผน</button></section>';
  if (state.compare.length !== 2)
    state.compare = [
      { id: state.plans[0].id, v: last(state.plans[0]).v },
      { id: (state.plans[1] || state.plans[0]).id, v: last(state.plans[1] || state.plans[0]).v }
    ];
  const records = state.compare.map(x => {
    const p = state.plans.find(p => p.id === x.id) || state.plans[0],
      v = p.versions.find(v => v.v === x.v) || last(p);
    return { p, v };
  });
  const selectors =
    `<section class="card compare-selection"><div class="compare-selectors">${records.map(({ p, v }, i) => `<div class="compare-choice ${i ? 'choice-b' : 'choice-a'}"><div class="row"><span class="tag">แผน ${i ? 'B · ทางเลือก' : 'A · ตั้งต้น'}</span><span class="hint">เวอร์ชัน ${v.v}</span></div><div class="grid"><div><label for="compare-plan-${i}">เลือกแผน</label><select id="compare-plan-${i}" data-compare-plan="${i}">${state.plans.map(x => `<option value="${esc(x.id)}" ${x.id === p.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></div><div><label for="compare-version-${i}">เวอร์ชันข้อมูล</label><select id="compare-version-${i}" data-compare-version="${i}">${p.versions.map(x => `<option value="${x.v}" ${x.v === v.v ? 'selected' : ''}>เวอร์ชัน ${x.v} · ${new Date(x.at).toLocaleDateString('th-TH')}</option>`).join('')}</select></div></div><p class="hint">เกษียณ ${v.inp.ret} ปี · ออม ${money(v.inp.mon)} บาท/เดือน</p></div>`).join('<span class="versus">VS</span>')}</div>` +
    `</section>`;
  const heading =
    `<div class="result-top"><div>` +
    `<h1>เปรียบเทียบแผนเกษียณ</h1><p class="sub">เข้าใจความต่างของแผน เพื่อเลือกเส้นทางที่เข้ากับชีวิตคุณ</p>` +
    `</div></div>`;
  const invalid = records.map(x => Object.values(Finance.validate(x.v.inp)));
  if (invalid.some(x => x.length))
    return (
      heading +
      selectors +
      `<section class="card"><h2>ข้อมูลบางแผนยังไม่สมบูรณ์</h2>${invalid
        .map((errors, i) =>
          errors.length
            ? `<div class="notice error"><b>แผน ${i ? 'B' : 'A'}</b><ul>${errors
                .slice(0, 8)
                .map(e => `<li>${esc(e)}</li>`)
                .join(
                  ''
                )}</ul><button class="button small" data-edit="${esc(records[i].p.id)}">แก้ไขแผนนี้</button></div>`
            : ''
        )
        .join('')}</section>`
    );
  const results = records.map(x => ({
      ...x,
      c: Finance.calculate(x.v.inp),
      needed: neededSaving(x.v.inp)
    })),
    [a, b] = results;
  // แถวหลักที่คนส่วนใหญ่ใช้ตัดสินใจขึ้นก่อน ตามด้วยข้อมูลและสมมติฐานอื่น
  const rows = [
    ['อายุที่ต้องการเกษียณ', a.v.inp.ret, b.v.inp.ret, 'ปี', true],
    ['เงินออมปัจจุบัน', a.v.inp.sav, b.v.inp.sav, 'บาท', true],
    ['เงินออมต่อเดือน', a.v.inp.mon, b.v.inp.mon, 'บาท/เดือน', true],
    ['ค่าใช้จ่ายหลังเกษียณต่อเดือน', a.v.inp.exp, b.v.inp.exp, 'บาท/เดือน', true],
    ['เงินที่คาดว่าจะสะสมได้ ณ วันเกษียณ', a.c.projected, b.c.projected, 'บาท', true],
    ['เงินที่ต้องมี ณ วันเกษียณ', a.c.required, b.c.required, 'บาท', true],
    ['เงินที่ยังขาด ณ วันเกษียณ', Math.max(0, -a.c.gap), Math.max(0, -b.c.gap), 'บาท', true],
    [
      'ต้องออมเพิ่มเดือนละ',
      Number.isFinite(a.needed) ? Math.max(0, a.needed - a.v.inp.mon) : null,
      Number.isFinite(b.needed) ? Math.max(0, b.needed - b.v.inp.mon) : null,
      'บาท/เดือน',
      true
    ],
    ['เงินเริ่มไม่พอตอนอายุ', a.c.firstShortfall, b.c.firstShortfall, 'depletion', true],
    ['อายุปัจจุบัน', a.v.inp.cur, b.v.inp.cur, 'ปี'],
    ['อายุที่คาดว่าจะใช้เงินหลังเกษียณถึง', a.v.inp.end, b.v.inp.end, 'ปี'],
    ['จำนวนปีที่ออมก่อนเกษียณ', a.v.inp.ret - a.v.inp.cur, b.v.inp.ret - b.v.inp.cur, 'ปี'],
    ['นายจ้างสมทบต่อเดือน', a.v.inp.employer, b.v.inp.employer, 'บาท/เดือน'],
    ['อัตราเงินเฟ้อที่คาดการณ์', a.v.inp.inf, b.v.inp.inf, '%'],
    ['อัตราผลตอบแทนก่อนเกษียณ', a.v.inp.rPre, b.v.inp.rPre, '%'],
    ['อัตราผลตอบแทนหลังเกษียณ', a.v.inp.rPost, b.v.inp.rPost, '%'],
    ['เพิ่มเงินออมทุกปี', a.v.inp.step, b.v.inp.step, '%'],
    ['ต้องออมเดือนละ', a.needed, b.needed, 'บาท/เดือน'],
    ['เงินคงเหลือเมื่อสิ้นสุดแผน', a.c.balance, b.c.balance, 'บาท'],
    ['เงินที่ขาดรวมตลอดแผน', a.c.unfunded, b.c.unfunded, 'บาท'],
    ['เงินที่อยากเหลือเมื่อสิ้นสุดแผน', a.c.target, b.c.target, 'บาท']
  ];
  const cell = (n, unit) =>
    unit === 'depletion'
      ? n === null
        ? 'เงินพอตลอดแผน'
        : ageText(n)
      : n === null
        ? 'ไม่มีช่วงสะสม'
        : !Number.isFinite(Number(n))
          ? 'เกินขอบเขตที่ทดลอง'
          : fmt(n, unit === '%' ? 2 : 0) + ' ' + unit;
  const delta = (x, y, unit) => {
    if (unit === 'depletion')
      return x === null && y === null
        ? 'ไม่พบทั้งสองแผน'
        : x === null || y === null
          ? 'พบช่วงเงินขาดต่างกัน'
          : `${y - x > 0 ? '+' : ''}${fmt((y - x) * 12, 0)} เดือน`;
    if (x === null || y === null || !Number.isFinite(Number(x)) || !Number.isFinite(Number(y)))
      return 'เทียบส่วนต่างตรง ๆ ไม่ได้';
    const d = y - x;
    return (
      (d > 0 ? '+' : '') +
      fmt(d, unit === '%' ? 2 : 0) +
      (unit === '%' ? ' จุดเปอร์เซ็นต์' : ' ' + unit) +
      (unit !== '%' && x !== 0
        ? ' (' + (d > 0 ? '+' : '') + fmt((d / Math.abs(x)) * 100, 1) + '%)'
        : '')
    );
  };
  const differenceColor = (x, y) =>
    x === null || y === null || !Number.isFinite(Number(x)) || !Number.isFinite(Number(y))
      ? 'difference-neutral'
      : Number(y) > Number(x)
        ? 'difference-b'
        : 'difference-a';
  // ตารางเดียวแสดงทุกตัวแปร สีแยกตามคอลัมน์ (A ทอง / B น้ำเงิน) ให้มองไล่แนวดิ่งได้ทันที
  const tr = ([label, x, y, unit]) =>
    `<tr><th scope="row">${label}</th><td class="col-a">${cell(x, unit)}</td><td class="col-b">${cell(y, unit)}</td>` +
    `<td class="col-d">${x !== y ? `<span class="difference-chip ${differenceColor(x, y)}">${delta(x, y, unit)}</span>` : '<span class="same">เท่ากัน</span>'}</td></tr>`;
  const group = label => `<tr class="cmp-group"><th colspan="4" scope="rowgroup">${label}</th></tr>`;
  const head =
    `<thead><tr><th scope="col">รายการ</th>` +
    `<th scope="col" class="col-a"><b>แผน A</b><small>${esc(a.p.name)} · v${a.v.v}</small></th>` +
    `<th scope="col" class="col-b"><b>แผน B</b><small>${esc(b.p.name)} · v${b.v.v}</small></th>` +
    `<th scope="col" class="col-d"><b>ส่วนต่าง</b><small>B − A</small></th></tr></thead>`;
  const main = rows.filter(r => r[4]),
    rest = rows.filter(r => !r[4]);
  const table =
    `<section class="card comparison-detail cmp-v2"><div class="row"><div><h2>ตารางเปรียบเทียบ</h2>` +
    `<p class="hint">ส่วนต่างคือแผน B ลบแผน A</p></div></div>` +
    `<div class="table-wrap"><table class="cmp-table">${head}<tbody>${group('ตัวเลขหลัก')}${main.map(tr).join('')}` +
    `${group('ข้อมูลและสมมติฐานอื่น')}${rest.map(tr).join('')}</tbody></table></div>` +
    `<a href="#method" class="hint">ดูสูตรและนิยามตัวเลข →</a></section>`;
  return (
    heading +
    selectors +
    (`<section class="card compare-plot-card"><div class="row"><div><h2>เส้นทางเงินคงเหลือตามอายุ</h2>` +
      `<p class="hint">ค่าเงินในปีนั้น (ตั้งต้นจากค่าเงินปี ${new Date().getFullYear() + 543} แล้วเพิ่มตามอัตราเงินเฟ้อของแผน) · กราฟไม่แสดงยอดติดลบแทนเงินกู้</p>` +
      `</div><div class="legend"><span><i style="background:#8a5b12"></i>แผน A</span>` +
      `<span><i style="background:#385888"></i>แผน B</span></div></div>${comparisonChart(results)}<p class="hint">A · เงินที่คาดว่าจะสะสมได้ ณ วันเกษียณ ${money(a.c.projected)} บาท / B · ${money(b.c.projected)} บาท${Number(a.v.inp.cur) !== Number(b.v.inp.cur) ? ' · อายุปัจจุบันต่างกัน กราฟเรียงตามอายุ ไม่ใช่ปีปฏิทินเดียวกัน' : ''}</p>` +
      `</section>`) +
    table
  );
}

function comparisonChart(results) {
  const W = 960,
    H = 390,
    L = 80,
    R = 30,
    T = 40,
    B = 48,
    all = results.flatMap(x => x.c.points),
    start = Math.min(...all.map(x => x.age)),
    end = Math.max(...all.map(x => x.age)),
    max =
      Math.max(1, ...results.flatMap(x => x.c.points.map(p => p.balance))) * 1.14,
    X = a => L + ((a - start) / (end - start || 1)) * (W - L - R),
    Y = n => T + (1 - n / max) * (H - T - B),
    colors = ['#8A5B12', '#385888'];
  let svg =
    `<svg class="chart compare-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="เปรียบเทียบเส้นทางเงินคงเหลือ แผน A สีทอง แผน B สีน้ำเงิน">` +
    `<desc>อ่านตัวเลขและอายุเริ่มขาดได้จากตารางเปรียบเทียบด้านล่าง</desc>`;
  for (let i = 0; i <= 4; i++) {
    const n = (max * i) / 4;
    svg +=
      `<line x1="${L}" x2="${W - R}" y1="${Y(n)}" y2="${Y(n)}" stroke="#e8e8e2" stroke-dasharray="3 5"/>` +
      `<text x="${L - 10}" y="${Y(n) + 4}" text-anchor="end" font-size="12" fill="#677068">${n >= 1e6 ? fmt(n / 1e6, 1) + ' ล้าน' : money(n)}</text>`;
  }
  for (const age of RWExperience.ages(start, end))
    svg += `<text x="${X(age)}" y="${H - 22}" text-anchor="middle" font-size="12" fill="#677068">${age}</text>`;
  results.forEach((x, i) => {
    const points = x.c.points.map(p => [X(p.age), Y(p.balance)]),
      path = points.map((p, j) => (j ? 'L' : 'M') + p.map(v => v.toFixed(2)).join(',')).join(' '),
      ret = Number(x.v.inp.ret),
      retPoint = x.c.points.find(p => p.age === ret);
    svg +=
      `<path d="${path} L${points.at(-1)[0]},${H - B} L${points[0][0]},${H - B} Z" fill="${colors[i]}" fill-opacity=".06"/>` +
      `<path d="${path}" fill="none" stroke="${colors[i]}" stroke-width="3"/>`;
    if (retPoint) {
      const px = X(ret),
        py = Y(retPoint.balance);
      svg +=
        `<line x1="${px}" x2="${px}" y1="${py}" y2="${H - B}" stroke="${colors[i]}" stroke-dasharray="4 5"/>` +
        `<circle cx="${px}" cy="${py}" r="6" fill="${colors[i]}" stroke="white" stroke-width="2">` +
        `<title>${i ? 'B' : 'A'} เกษียณ ${ret} ปี · ${money(retPoint.balance)} บาท</title>` +
        `</circle><text x="${Math.min(W - 130, Math.max(L, px - 50))}" y="${Math.max(18, py - 16 - i * 2)}" font-size="12" fill="${colors[i]}">${i ? 'B' : 'A'} เกษียณ ${ret} ปี</text>`;
    }
    if (x.c.firstShortfall !== null) {
      const px = X(x.c.firstShortfall);
      svg +=
        `<circle cx="${px}" cy="${Y(0)}" r="5" fill="#AA4037" stroke="white" stroke-width="2"/>` +
        `<text x="${Math.min(W - 150, Math.max(L, px + 6))}" y="${Y(0) - 16 - i * 20}" font-size="11" fill="#AA4037">${i ? 'B' : 'A'} เริ่มขาด ${ageText(x.c.firstShortfall)}</text>`;
    }
  });
  return svg + '</svg>';
}
