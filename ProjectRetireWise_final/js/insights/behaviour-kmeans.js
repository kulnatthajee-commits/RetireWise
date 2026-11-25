// จัดกลุ่มพฤติกรรมการเงินด้วย K-Means (K=4) จากอัตราส่วนของข้อมูล Townsend
// กลุ่มนี้ใช้อธิบายพฤติกรรมเท่านั้น ไม่เปลี่ยนระดับความพร้อม 1–4 ที่คำนวณจากสูตร
(function () {
  'use strict';
  const FEATS = ['surplus_ratio', 'buffer_months', 'debt_income'];
  const tf = {
    surplus_ratio: x => Math.max(-1, Math.min(1, x)),
    buffer_months: x => Math.log1p(Math.max(0, x)),
    debt_income: x => Math.log1p(Math.max(0, x))
  };
  function z(model, raw) {
    return FEATS.map(f => {
      const v = Math.min(model.clip_hi[f], Math.max(model.clip_lo[f], tf[f](raw[f])));
      return (v - model.mean[f]) / model.sd[f];
    });
  }
  function predict(model, raw) {
    const missing = FEATS.filter(f => !(typeof raw?.[f] === 'number' && Number.isFinite(raw[f])));
    if (missing.length) return { status: 'needs_more_information', missing };
    const v = z(model, raw);
    const d = model.centroids.map(c => Math.sqrt(c.reduce((s, ci, i) => s + (v[i] - ci) ** 2, 0)));
    let best = 0;
    for (let i = 1; i < d.length; i++) if (d[i] < d[best]) best = i;
    const profile = model.profiles.find(p => p.cluster === best);
    const status = d[best] > model.ood_distance_p95 ? 'outside_reference' : 'ok';
    return {
      status,
      cluster: best,
      key: profile.key,
      name: profile.name_th,
      distance: d[best],
      distances: d,
      z: v,
      profile
    };
  }
  const api = { FEATS, predict };

  if (typeof module !== 'undefined') module.exports = api;
  else globalThis.RWBehaviour = api;
})();
