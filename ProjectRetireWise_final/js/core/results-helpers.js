// ฟังก์ชันช่วยของหน้าผลลัพธ์: เลือกอายุที่จะแสดง และสรุปตารางเงินรายปี
(function () {
  'use strict';
  function ages(start, end, extras = []) {
    const all = [
      Number(start),
      Number(end),
      ...extras.filter(x => x !== null && x !== undefined).map(Number)
    ];
    for (let x = Math.ceil(start / 5) * 5; x <= end; x += 5) all.push(x);
    return [...new Set(all.filter(x => Number.isFinite(x) && x >= start && x <= end))].sort(
      (a, b) => a - b
    );
  }
  const api = { ages };

  if (typeof module !== 'undefined') module.exports = api;
  else globalThis.RWExperience = api;
})();
