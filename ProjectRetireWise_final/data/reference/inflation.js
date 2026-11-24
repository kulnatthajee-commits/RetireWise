// สมมติฐานเงินเฟ้อ (กรอบเป้าหมาย ธปท. 1–3%)
// ที่มา: ตั้งค่าเอง
var RW_INFLATION = {
 "version": "inflation-sensitivity-1",
 "base_default_pct": 2,
 "delta_pp": 1,
 "floor_pct": 0,
 "ceiling_pct": 15,
 "method": "deterministic sensitivity of expenses and today-value end target; base income assumptions held fixed",
 "statistically_calibrated_spread": false,
 "sources": [
  {
   "publisher": "BOT",
   "url": "https://www.bot.or.th/th/our-roles/monetary-policy/monetary-policy-target.html",
   "use": "2% base and ±1 percentage point sensitivity chosen from 1–3% medium-term target range; not a forecast or confidence interval"
  },
  {
   "publisher": "TPSO",
   "url": "https://uploads.tpso.go.th/4.1%20CPI%20Report%20Dec_2566%20Final.pdf",
   "annual_cpi_pct": {
    "2022": 6.08,
    "2023": 1.23
   },
   "use": "historical examples demonstrating variation, not spread fitting or latest data"
  },
  {
   "publisher": "SET",
   "url": "https://media.set.or.th/set/Documents/2023/Dec/TSI_eBook_FL_004_Retirement_Planning.pdf",
   "use": "example of inflating retirement spending to future value, not adoption of investment assumptions"
  }
 ]
};
if (typeof module !== 'undefined') module.exports = RW_INFLATION;
