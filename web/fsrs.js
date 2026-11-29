/**
 * FSRS-4.5 Spaced Repetition Scheduler
 */
window.FSRS = (function () {
  const State = { New: 0, Learning: 1, Review: 2, Relearning: 3 };
  const Rating = { Again: 1, Hard: 2, Good: 3, Easy: 4 };
  const STATE_LABELS = ['New', 'Learning', 'Review', 'Relearning'];
  const DEFAULT_W = [
    0.4072, 1.1829, 3.1262, 15.4722,
    7.2102, 0.5316, 1.0651, 0.0234,
    1.616, 0.1544, 1.0824, 1.9813,
    0.0953, 0.2975, 2.2042, 0.2407,
    2.9466,
  ];
  const DECAY = -0.5;
  const FACTOR = 19 / 81;
  const MS_MIN = 60000;
  const MS_DAY = 86400000;
  const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi);
  const r4 = (v) => Math.round(v * 10000) / 10000;

  function formatInterval(ms) {
    const mins = Math.round(ms / MS_MIN);
    if (mins < 60) return `${Math.max(1, mins)}m`;
    const hrs = ms / (60 * MS_MIN);
    if (hrs < 24) return `${Math.round(hrs)}h`;
    const days = ms / MS_DAY;
    if (days < 30) return `${Math.round(days)}d`;
    if (days < 365) return `${(days / 30).toFixed(1).replace(/\.0$/, '')}mo`;
    return `${(days / 365).toFixed(1).replace(/\.0$/, '')}y`;
  }

  class FSRSScheduler {
    constructor(retention = 0.9) {
      this.retention = clamp(retention, 0.7, 0.99);
      this.maxInterval = 36500;
      this.w = DEFAULT_W;
    }
    initS(g) { return Math.max(this.w[g - 1], 0.1); }
    initD(g) { return clamp(this.w[4] - Math.exp(this.w[5] * (g - 1)) + 1, 1, 10); }
    forgettingCurve(t, s) { return s <= 0 ? 0 : Math.pow(1 + (FACTOR * t) / s, DECAY); }
    nextInterval(s) {
      return clamp(Math.round((s / FACTOR) * (Math.pow(this.retention, 1 / DECAY) - 1)), 1, this.maxInterval);
    }
    nextD(d, g) {
      const nd = d - this.w[6] * (g - 3);
      return clamp(this.w[7] * this.initD(3) + (1 - this.w[7]) * nd, 1, 10);
    }
    nextRecallS(d, s, r, g) {
      const w = this.w;
      const hp = g === 2 ? w[15] : 1;
      const eb = g === 4 ? w[16] : 1;
      const gf = Math.exp(w[8]) * (11 - d) * Math.pow(s, -w[9]) * (Math.exp((1 - r) * w[10]) - 1) * hp * eb;
      return Math.max(s * (1 + gf), 0.1);
    }
    nextForgetS(d, s, r) {
      const w = this.w;
      const ns = w[11] * Math.pow(d, -w[12]) * (Math.pow(s + 1, w[13]) - 1) * Math.exp((1 - r) * w[14]);
      return Math.max(Math.min(ns, s), 0.1);
    }
    repeat(fsrs, now = new Date()) {
      const c = { ...fsrs };
      const nowMs = now.getTime();
      const elapsed = c.state === 0 || !c.last_review ? 0 : Math.max(0, (nowMs - new Date(c.last_review).getTime()) / MS_DAY);
      const base = { ...c, elapsed_days: Math.floor(elapsed), reps: (c.reps || 0) + 1, last_review: now.toISOString() };

      if (c.state === 0) {
        const sE = this.initS(4);
        const eD = this.nextInterval(sE);
        return {
          1: { card: { ...base, state: 1, stability: r4(this.initS(1)), difficulty: r4(this.initD(1)), scheduled_days: 0, due: new Date(nowMs + 1 * MS_MIN).toISOString() }, label: '1m' },
          2: { card: { ...base, state: 1, stability: r4(this.initS(2)), difficulty: r4(this.initD(2)), scheduled_days: 0, due: new Date(nowMs + 5 * MS_MIN).toISOString() }, label: '5m' },
          3: { card: { ...base, state: 1, stability: r4(this.initS(3)), difficulty: r4(this.initD(3)), scheduled_days: 0, due: new Date(nowMs + 10 * MS_MIN).toISOString() }, label: '10m' },
          4: { card: { ...base, state: 2, stability: r4(sE), difficulty: r4(this.initD(4)), scheduled_days: eD, due: new Date(nowMs + eD * MS_DAY).toISOString() }, label: formatInterval(eD * MS_DAY) },
        };
      }
      if (c.state === 1 || c.state === 3) {
        const s = Math.max(c.stability || this.initS(3), 0.1);
        const d = clamp(c.difficulty || this.initD(3), 1, 10);
        const gD = this.nextInterval(s);
        const sE = Math.max(s * 1.3, this.initS(4));
        const eD = Math.max(gD + 1, this.nextInterval(sE));
        return {
          1: { card: { ...base, state: c.state, stability: r4(s), difficulty: r4(d), scheduled_days: 0, due: new Date(nowMs + 5 * MS_MIN).toISOString() }, label: '5m' },
          2: { card: { ...base, state: c.state, stability: r4(s), difficulty: r4(d), scheduled_days: 0, due: new Date(nowMs + 10 * MS_MIN).toISOString() }, label: '10m' },
          3: { card: { ...base, state: 2, stability: r4(s), difficulty: r4(d), scheduled_days: gD, due: new Date(nowMs + gD * MS_DAY).toISOString() }, label: formatInterval(gD * MS_DAY) },
          4: { card: { ...base, state: 2, stability: r4(sE), difficulty: r4(this.nextD(d, 4)), scheduled_days: eD, due: new Date(nowMs + eD * MS_DAY).toISOString() }, label: formatInterval(eD * MS_DAY) },
        };
      }
      const s = Math.max(c.stability || 1, 0.1);
      const d = clamp(c.difficulty || 5, 1, 10);
      const r = this.forgettingCurve(elapsed, s);
      const sA = this.nextForgetS(d, s, r);
      const sH = this.nextRecallS(d, s, r, 2);
      const sG = this.nextRecallS(d, s, r, 3);
      const sE = this.nextRecallS(d, s, r, 4);
      let hD = this.nextInterval(sH);
      let gD = this.nextInterval(sG);
      hD = Math.min(hD, gD);
      gD = Math.max(gD, hD + (hD === gD && sG > sH ? 1 : 0));
      const eD = Math.max(this.nextInterval(sE), gD + 1);
      return {
        1: { card: { ...base, state: 3, lapses: (c.lapses || 0) + 1, stability: r4(sA), difficulty: r4(this.nextD(d, 1)), scheduled_days: 0, due: new Date(nowMs + 5 * MS_MIN).toISOString() }, label: '5m' },
        2: { card: { ...base, state: 2, stability: r4(sH), difficulty: r4(this.nextD(d, 2)), scheduled_days: hD, due: new Date(nowMs + hD * MS_DAY).toISOString() }, label: formatInterval(hD * MS_DAY) },
        3: { card: { ...base, state: 2, stability: r4(sG), difficulty: r4(this.nextD(d, 3)), scheduled_days: gD, due: new Date(nowMs + gD * MS_DAY).toISOString() }, label: formatInterval(gD * MS_DAY) },
        4: { card: { ...base, state: 2, stability: r4(sE), difficulty: r4(this.nextD(d, 4)), scheduled_days: eD, due: new Date(nowMs + eD * MS_DAY).toISOString() }, label: formatInterval(eD * MS_DAY) },
      };
    }
  }
  return { State, Rating, STATE_LABELS, FSRSScheduler, formatInterval };
})();
