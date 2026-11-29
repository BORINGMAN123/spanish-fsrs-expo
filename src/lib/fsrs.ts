import { CardState, FSRSState, Rating, SchedulingMap } from '../types/card';

export const STATE_LABELS: Record<CardState, string> = {
  [CardState.New]: 'New',
  [CardState.Learning]: 'Learning',
  [CardState.Review]: 'Review',
  [CardState.Relearning]: 'Relearning',
};

export const RATING_LABELS: Record<Rating, string> = {
  [Rating.Again]: 'Again',
  [Rating.Hard]: 'Hard',
  [Rating.Good]: 'Good',
  [Rating.Easy]: 'Easy',
};

const DEFAULT_WEIGHTS = [
  0.4072, 1.1829, 3.1262, 15.4722,
  7.2102, 0.5316, 1.0651, 0.0234,
  1.616, 0.1544, 1.0824, 1.9813,
  0.0953, 0.2975, 2.2042, 0.2407,
  2.9466,
];

const DECAY = -0.5;
const FACTOR = 19 / 81;
const MS_PER_MIN = 60 * 1000;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

function clamp(val: number, min: number, max: number): number {
  return Math.min(Math.max(val, min), max);
}

function round4(val: number): number {
  return Math.round(val * 10000) / 10000;
}

export function formatInterval(ms: number): string {
  const mins = Math.round(ms / MS_PER_MIN);
  if (mins < 60) return `${Math.max(1, mins)}m`;
  const hours = ms / (60 * MS_PER_MIN);
  if (hours < 24) return `${Math.round(hours)}h`;
  const days = ms / MS_PER_DAY;
  if (days < 30) return `${Math.round(days)}d`;
  if (days < 365) return `${(days / 30).toFixed(1).replace(/\.0$/, '')}mo`;
  return `${(days / 365).toFixed(1).replace(/\.0$/, '')}y`;
}

export function stripAccents(str: string): string {
  return str.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

export class FSRSScheduler {
  private readonly retention: number;
  private readonly maxInterval: number;
  private readonly w: number[];

  constructor(retention = 0.9, maxInterval = 36500, weights = DEFAULT_WEIGHTS) {
    this.retention = clamp(retention, 0.7, 0.99);
    this.maxInterval = maxInterval;
    this.w = [...weights];
  }

  private initStability(rating: Rating): number {
    return Math.max(this.w[rating - 1], 0.1);
  }

  private initDifficulty(rating: Rating): number {
    return clamp(this.w[4] - Math.exp(this.w[5] * (rating - 1)) + 1, 1, 10);
  }

  public forgettingCurve(elapsedDays: number, stability: number): number {
    if (stability <= 0) return 0;
    return Math.pow(1 + (FACTOR * elapsedDays) / stability, DECAY);
  }

  private nextInterval(stability: number): number {
    const raw = (stability / FACTOR) * (Math.pow(this.retention, 1 / DECAY) - 1);
    return clamp(Math.round(raw), 1, this.maxInterval);
  }

  private nextDifficulty(d: number, rating: Rating): number {
    const nextD = d - this.w[6] * (rating - 3);
    const reverted = this.w[7] * this.initDifficulty(Rating.Good) + (1 - this.w[7]) * nextD;
    return clamp(reverted, 1, 10);
  }

  private nextRecallStability(d: number, s: number, r: number, rating: Rating): number {
    const w = this.w;
    const hardPenalty = rating === Rating.Hard ? w[15] : 1;
    const easyBonus = rating === Rating.Easy ? w[16] : 1;
    const growth =
      Math.exp(w[8]) *
      (11 - d) *
      Math.pow(s, -w[9]) *
      (Math.exp((1 - r) * w[10]) - 1) *
      hardPenalty *
      easyBonus;
    return Math.max(s * (1 + growth), 0.1);
  }

  private nextForgetStability(d: number, s: number, r: number): number {
    const w = this.w;
    const nextS =
      w[11] *
      Math.pow(d, -w[12]) *
      (Math.pow(s + 1, w[13]) - 1) *
      Math.exp((1 - r) * w[14]);
    return Math.max(Math.min(nextS, s), 0.1);
  }

  public repeat(fsrsState: FSRSState, now: Date = new Date()): SchedulingMap {
    const c = { ...fsrsState };
    const nowMs = now.getTime();
    const elapsedDays =
      c.state === CardState.New || !c.last_review
        ? 0
        : Math.max(0, (nowMs - new Date(c.last_review).getTime()) / MS_PER_DAY);

    const base = {
      ...c,
      elapsed_days: Math.floor(elapsedDays),
      reps: (c.reps || 0) + 1,
      last_review: now.toISOString(),
    };

    if (c.state === CardState.New) {
      const sEasy = this.initStability(Rating.Easy);
      const easyDays = this.nextInterval(sEasy);
      return {
        [Rating.Again]: {
          card: {
            ...base,
            state: CardState.Learning,
            stability: round4(this.initStability(Rating.Again)),
            difficulty: round4(this.initDifficulty(Rating.Again)),
            scheduled_days: 0,
            due: new Date(nowMs + 1 * MS_PER_MIN).toISOString(),
          },
          intervalMs: 1 * MS_PER_MIN,
          label: '1m',
        },
        [Rating.Hard]: {
          card: {
            ...base,
            state: CardState.Learning,
            stability: round4(this.initStability(Rating.Hard)),
            difficulty: round4(this.initDifficulty(Rating.Hard)),
            scheduled_days: 0,
            due: new Date(nowMs + 5 * MS_PER_MIN).toISOString(),
          },
          intervalMs: 5 * MS_PER_MIN,
          label: '5m',
        },
        [Rating.Good]: {
          card: {
            ...base,
            state: CardState.Learning,
            stability: round4(this.initStability(Rating.Good)),
            difficulty: round4(this.initDifficulty(Rating.Good)),
            scheduled_days: 0,
            due: new Date(nowMs + 10 * MS_PER_MIN).toISOString(),
          },
          intervalMs: 10 * MS_PER_MIN,
          label: '10m',
        },
        [Rating.Easy]: {
          card: {
            ...base,
            state: CardState.Review,
            stability: round4(sEasy),
            difficulty: round4(this.initDifficulty(Rating.Easy)),
            scheduled_days: easyDays,
            due: new Date(nowMs + easyDays * MS_PER_DAY).toISOString(),
          },
          intervalMs: easyDays * MS_PER_DAY,
          label: formatInterval(easyDays * MS_PER_DAY),
        },
      };
    }

    if (c.state === CardState.Learning || c.state === CardState.Relearning) {
      const s = Math.max(c.stability || this.initStability(Rating.Good), 0.1);
      const d = clamp(c.difficulty || this.initDifficulty(Rating.Good), 1, 10);
      const goodDays = this.nextInterval(s);
      const sEasy = Math.max(s * 1.3, this.initStability(Rating.Easy));
      const easyDays = Math.max(goodDays + 1, this.nextInterval(sEasy));

      return {
        [Rating.Again]: {
          card: {
            ...base,
            state: c.state,
            stability: round4(s),
            difficulty: round4(d),
            scheduled_days: 0,
            due: new Date(nowMs + 5 * MS_PER_MIN).toISOString(),
          },
          intervalMs: 5 * MS_PER_MIN,
          label: '5m',
        },
        [Rating.Hard]: {
          card: {
            ...base,
            state: c.state,
            stability: round4(s),
            difficulty: round4(d),
            scheduled_days: 0,
            due: new Date(nowMs + 10 * MS_PER_MIN).toISOString(),
          },
          intervalMs: 10 * MS_PER_MIN,
          label: '10m',
        },
        [Rating.Good]: {
          card: {
            ...base,
            state: CardState.Review,
            stability: round4(s),
            difficulty: round4(d),
            scheduled_days: goodDays,
            due: new Date(nowMs + goodDays * MS_PER_DAY).toISOString(),
          },
          intervalMs: goodDays * MS_PER_DAY,
          label: formatInterval(goodDays * MS_PER_DAY),
        },
        [Rating.Easy]: {
          card: {
            ...base,
            state: CardState.Review,
            stability: round4(sEasy),
            difficulty: round4(this.nextDifficulty(d, Rating.Easy)),
            scheduled_days: easyDays,
            due: new Date(nowMs + easyDays * MS_PER_DAY).toISOString(),
          },
          intervalMs: easyDays * MS_PER_DAY,
          label: formatInterval(easyDays * MS_PER_DAY),
        },
      };
    }

    // CardState.Review
    const s = Math.max(c.stability || 1, 0.1);
    const d = clamp(c.difficulty || 5, 1, 10);
    const r = this.forgettingCurve(elapsedDays, s);

    const sAgain = this.nextForgetStability(d, s, r);
    const sHard = this.nextRecallStability(d, s, r, Rating.Hard);
    const sGood = this.nextRecallStability(d, s, r, Rating.Good);
    const sEasy = this.nextRecallStability(d, s, r, Rating.Easy);

    let hardDays = this.nextInterval(sHard);
    let goodDays = this.nextInterval(sGood);
    hardDays = Math.min(hardDays, goodDays);
    goodDays = Math.max(goodDays, hardDays + (hardDays === goodDays && sGood > sHard ? 1 : 0));
    const easyDays = Math.max(this.nextInterval(sEasy), goodDays + 1);

    return {
      [Rating.Again]: {
        card: {
          ...base,
          state: CardState.Relearning,
          lapses: (c.lapses || 0) + 1,
          stability: round4(sAgain),
          difficulty: round4(this.nextDifficulty(d, Rating.Again)),
          scheduled_days: 0,
          due: new Date(nowMs + 5 * MS_PER_MIN).toISOString(),
        },
        intervalMs: 5 * MS_PER_MIN,
        label: '5m',
      },
      [Rating.Hard]: {
        card: {
          ...base,
          state: CardState.Review,
          stability: round4(sHard),
          difficulty: round4(this.nextDifficulty(d, Rating.Hard)),
          scheduled_days: hardDays,
          due: new Date(nowMs + hardDays * MS_PER_DAY).toISOString(),
        },
        intervalMs: hardDays * MS_PER_DAY,
        label: formatInterval(hardDays * MS_PER_DAY),
      },
      [Rating.Good]: {
        card: {
          ...base,
          state: CardState.Review,
          stability: round4(sGood),
          difficulty: round4(this.nextDifficulty(d, Rating.Good)),
          scheduled_days: goodDays,
          due: new Date(nowMs + goodDays * MS_PER_DAY).toISOString(),
        },
        intervalMs: goodDays * MS_PER_DAY,
        label: formatInterval(goodDays * MS_PER_DAY),
      },
      [Rating.Easy]: {
        card: {
          ...base,
          state: CardState.Review,
          stability: round4(sEasy),
          difficulty: round4(this.nextDifficulty(d, Rating.Easy)),
          scheduled_days: easyDays,
          due: new Date(nowMs + easyDays * MS_PER_DAY).toISOString(),
        },
        intervalMs: easyDays * MS_PER_DAY,
        label: formatInterval(easyDays * MS_PER_DAY),
      },
    };
  }
}
