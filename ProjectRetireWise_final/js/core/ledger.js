// สร้างตารางเงินรายปีและตัวเลขสรุปสำหรับหน้าผลลัพธ์
(function () {
  'use strict';
  // แถวอายุ 60 = ยอดเงิน ณ วันเกิดปีที่ 60 ก่อนเริ่มใช้จ่ายช่วงอายุ 60–61
  // เงินที่ได้รับในวันนั้นนับรวมในแถวอายุ 60
  function rows(p, c, built, year, { all = false } = {}) {
    const cur = Number(p.cur),
      ret = Number(p.ret),
      end = Number(p.end),
      first = c.firstShortfall === null ? null : Math.ceil(c.firstShortfall - 1e-7),
      wanted = new Set([cur, cur + 1, ret, ret + 1, first, end]);
    for (let age = Math.ceil(cur / 5) * 5; age <= end; age += 5) wanted.add(age);
    let cumulative = 0;
    return c.points
      .map((point, i) => {
        const previous = c.annual[i - 1],
          startAge = cur + i - 1,
          nextLump = built.schedule[i * 12]?.lump || 0,
          initialLump = built.schedule[0]?.lump || 0;
        if (previous) cumulative += previous.unfunded;
        const lump =
          i === 0
            ? initialLump
            : previous.lump - (built.schedule[(i - 1) * 12]?.lump || 0) + nextLump;
        const row = {
          age: point.age,
          year: year + i,
          initial: i === 0,
          terminal: point.age === end,
          retirement: point.age === ret,
          depletion: point.age === first,
          from: i ? startAge : null,
          start: i ? c.points[i - 1].balance : Number(p.sav),
          contribution: previous?.contribution || 0,
          employer: previous?.employer || 0,
          income: previous?.income || 0,
          lump,
          expense: previous?.expense || 0,
          unfunded: previous?.unfunded || 0,
          cumulativeShortage: cumulative,
          end: point.balance
        };
        row.receipt = row.contribution + row.employer + row.income + row.lump;
        row.displayEnd =
          row.terminal && row.end < 1e-6 && cumulative > 1e-6 ? -cumulative : row.end;
        row.growth = row.end - row.start - row.receipt + row.expense - row.unfunded;
        return row;
      })
      .filter(x => all || wanted.has(x.age));
  }
  function metrics(p, c, needed, built) {
    const R = built.R,
      pre = built.schedule.slice(0, R),
      lumps = pre.reduce((s, x) => s + x.lump, 0) + (built.schedule[R]?.lump || 0),
      employer = pre.reduce((s, x) => s + x.employer, 0),
      saving = pre.reduce((s, x) => s + x.contribution, 0),
      expenses = pre.reduce((s, x) => s + x.expense, 0),
      prefixShortage = c.prefixShortage;
    // ผลตอบแทนคิดจากเงินสดจริง (c.cash) ส่วน c.projected หักส่วนขาดก่อนเกษียณออกแล้ว
    const growth = c.cash - Number(p.sav) - saving - employer - lumps + expenses - prefixShortage;
    return {
      growth,
      months: R,
      start: Number(p.sav),
      saving,
      employer,
      lumps,
      expenses,
      prefixShortage,
      projected: c.projected,
      required: c.required,
      gap: Math.max(0, c.required - c.projected),
      surplus: Math.max(0, c.projected - c.required),
      needed,
      additional: Number.isFinite(needed) ? Math.max(0, needed - Number(p.mon)) : null,
      simpleContribution:
        R > 0 &&
        expenses === 0 &&
        Number(p.step) === 0 &&
        pre.every(x => Math.abs(x.gross - 1) < 1e-12)
          ? Math.max(0, (c.required - Number(p.sav) - employer - lumps) / R)
          : null
    };
  }
  const api = { rows, metrics };

  if (typeof module !== 'undefined') module.exports = api;
  else globalThis.RWLedger = api;
})();
