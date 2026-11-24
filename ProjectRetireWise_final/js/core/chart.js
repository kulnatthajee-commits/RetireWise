// วาดกราฟเงินสะสมตามอายุเป็น SVG
(function () {
  'use strict';
  let nextId = 0;
  const fmt = x => Number(x).toLocaleString('th-TH', { maximumFractionDigits: 0 });
  function rows(p, c, today = false) {
    return c.points.map(pt => ({
      age: Number(pt.age),
      balance: today
        ? pt.balance / Math.pow(1 + Number(p.inf) / 100, pt.age - Number(p.cur))
        : pt.balance,
      retirement: Number(pt.age) === Number(p.ret)
    }));
  }
  function render(p, c, { today = false, target = null } = {}) {
    const data = rows(p, c, today),
      goal = target ? rows(p, target, today) : null;
    if (!data.length) return '';
    const id = 'balance-area-' + ++nextId,
      // จอมือถือใช้กราฟแคบลงและตัวอักษรใหญ่ขึ้น ให้ยังอ่านออกเมื่อย่อเหลือความกว้างจอ
      narrow = typeof window !== 'undefined' && window.innerWidth < 700,
      W = narrow ? 600 : 1100,
      H = narrow ? 460 : 400,
      L = narrow ? 112 : 78,
      R = 24,
      T = 34,
      B = c.firstShortfall !== null ? (narrow ? 110 : 74) : narrow ? 72 : 46,
      start = data[0].age,
      end = data.at(-1).age,
      max = Math.max(1, ...data.map(x => x.balance), ...(goal || []).map(x => x.balance)) * 1.15;
    const fs = size => (narrow ? Math.round(size * 1.7) : size);
    const X = age => L + ((age - start) / (end - start || 1)) * (W - L - R),
      Y = v => T + (1 - v / max) * (H - T - B),
      axis = v =>
        v >= 1e6
          ? (v / 1e6).toLocaleString('th-TH', { maximumFractionDigits: 1 }) + ' ล้าน'
          : v >= 1000
            ? fmt(v / 1000) + ' พัน'
            : fmt(v);
    const path = data
        .map((x, i) => (i ? 'L' : 'M') + X(x.age).toFixed(2) + ',' + Y(x.balance).toFixed(2))
        .join(' '),
      ret = data.find(x => x.retirement),
      basis = today ? `ค่าเงินปี ${new Date().getFullYear() + 543}` : 'ค่าเงินในปีนั้น';
    let svg =
      `<svg class="chart balance-chart" viewBox="0 0 ${W} ${H}" role="group" aria-label="กราฟเงินคงเหลือรายปี ใช้ปุ่มลูกศรซ้ายขวาเพื่อเลือกอายุ">` +
      `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#D4AF5A" stop-opacity=".22"/>` +
      `<stop offset="100%" stop-color="#E2D1C3" stop-opacity=".04"/></linearGradient>` +
      `</defs><desc>แต่ละจุดคือเงินคงเหลือ ณ วันเกิดอายุนั้น รวมเงินก้อนรับต้นเดือนตามแผนแล้ว ชี้ แตะ หรือเลือกอายุเพื่ออ่านจำนวนเงิน เมื่อเงินไม่พอกราฟหยุดที่ศูนย์และแสดงส่วนขาดแยก</desc>`;
    for (let i = 0; i <= 4; i++) {
      const v = (max * i) / 4,
        y = Y(v);
      svg +=
        `<line x1="${L}" x2="${W - R}" y1="${y}" y2="${y}" stroke="#e9e6e1" stroke-dasharray="3 6"/>` +
        `<text x="${L - 12}" y="${y + 4}" text-anchor="end" font-size="${fs(14)}" fill="#6a706a">${axis(v)}</text>`;
    }
    svg +=
      `<path d="${path} L${X(end)},${H - B} L${X(start)},${H - B} Z" fill="url(#${id})"/>` +
      `<path d="${path}" fill="none" stroke="#C6AA68" stroke-width="3" stroke-linejoin="round"/>`;
    // เส้นประ: หากออมตามเงินออมต่อเดือนที่ต้องการ
    if (goal)
      svg += `<path class="goal-line" d="${goal.map((x, i) => (i ? 'L' : 'M') + X(x.age).toFixed(2) + ',' + Y(x.balance).toFixed(2)).join(' ')}" fill="none" stroke="#385888" stroke-width="2" stroke-dasharray="7 6"/>`;
    if (ret)
      svg +=
        `<line x1="${X(ret.age)}" x2="${X(ret.age)}" y1="${T - 4}" y2="${H - B}" stroke="#A27B5C" stroke-dasharray="4 6"/>` +
        `<text x="${Math.max(L + 5, Math.min(W - (narrow ? 210 : 150), X(ret.age) + 9))}" y="${T - 12}" fill="#795639" font-size="${fs(14)}">เกษียณอายุ ${ret.age} ปี</text>`;
    const ticks = [
      ...new Set([
        start,
        end,
        ...Array.from(
          { length: Math.max(0, Math.floor(end / 5) - Math.ceil(start / 5) + 1) },
          (_, i) => Math.ceil(start / 5) * 5 + i * 5
        )
      ])
    ].sort((a, b) => a - b);
    for (const age of ticks)
      svg += `<text x="${X(age)}" y="${H - B + 28}" text-anchor="middle" font-size="${fs(12)}" fill="#6a706a">${age}</text>`;
    if (c.firstShortfall !== null) {
      const pill = narrow ? 330 : 200,
        age = c.firstShortfall,
        x = X(age),
        y = Y(0);
      // แถบช่วงที่เงินออมไม่เพียงพอ ใต้แกนศูนย์
      svg +=
        `<rect x="${x}" y="${y + 6}" width="${Math.max(0, X(end) - x)}" height="${narrow ? 14 : 10}" fill="#F2C9C3"/>` +
        `<text x="${Math.min(x + 6, W - R - (narrow ? 420 : 260))}" y="${y + (narrow ? 84 : 54)}" font-size="${fs(11)}" fill="#8E3B32">ช่วงที่เงินออมไม่เพียงพอ อายุ ${Math.floor(age)}–${end - 1} ปี</text>`;
      for (let i = 1; i < data.length; i++)
        if (data[i - 1].age >= age && data[i - 1].balance === 0 && data[i].balance === 0)
          svg += `<path d="M${X(data[i - 1].age)} ${y}H${X(data[i].age)}" stroke="#AA4037" stroke-width="3"/>`;
      svg +=
        `<circle cx="${x}" cy="${y}" r="7" fill="#AA4037" stroke="#f2d8d4" stroke-width="4"/>` +
        `<rect x="${Math.max(L, Math.min(W - R - pill, x - pill / 2))}" y="${y - (narrow ? 50 : 37)}" width="${pill}" height="${narrow ? 36 : 24}" rx="${narrow ? 18 : 12}" fill="#AA4037"/>` +
        `<text x="${Math.max(L, Math.min(W - R - pill, x - pill / 2)) + pill / 2}" y="${y - (narrow ? 26 : 21)}" font-size="${fs(11)}" fill="white" text-anchor="middle">เงินออมหมดเมื่ออายุ ${Math.floor(age)} ปี</text>`;
    }
    const width = (W - L - R) / (end - start || 1);
    for (const d of data) {
      const x = X(d.age),
        y = Y(d.balance),
        label =
          'อายุ ' +
          d.age +
          ' ปี' +
          (d.retirement ? ' วันเกษียณ' : '') +
          ' เงินคงเหลือ ' +
          fmt(d.balance) +
          ' บาท';
      svg +=
        `<g class="year-point ${d.retirement ? 'retirement-point' : ''}" role="button" tabindex="${d.retirement ? 0 : -1}" aria-label="${label}" data-age="${d.age}" data-balance="${d.balance}" data-retirement="${d.retirement}" data-basis="${basis}" data-x="${(x / W) * 100}" data-y="${(y / H) * 100}">` +
        `<rect x="${Math.max(L - 8, x - width / 2)}" y="${T - 3}" width="${Math.max(8, width)}" height="${H - T - B + 11}" fill="transparent"/>` +
        `<circle class="point-halo" cx="${x}" cy="${y}" r="12" fill="#A27B5C" fill-opacity=".18"/>` +
        `<circle class="point-dot" cx="${x}" cy="${y}" r="${d.retirement ? 6 : 3}" fill="${d.retirement ? '#A27B5C' : '#8F6B3A'}" stroke="white" stroke-width="${d.retirement ? 3 : 1}"/>` +
        `</g>`;
    }
    svg += `<text x="${W - R}" y="${H - 1}" text-anchor="end" font-size="${fs(11)}" fill="#6a706a">อายุ (ปี)</text></svg>`;
    return (
      `<div class="interactive-chart">` +
      `<div class="chart-plot">${svg}<div class="chart-tooltip" role="status" hidden>` +
      `<span data-tip-age>อายุ ${p.ret} ปี · เกษียณ</span><strong data-tip-balance>${fmt(ret?.balance ?? 0)} บาท</strong>` +
      `<small data-tip-basis>${basis}</small></div></div></div>`
    );
  }
  const api = { rows, render };

  if (typeof module !== 'undefined') module.exports = api;
  else globalThis.RWChart = api;
})();
