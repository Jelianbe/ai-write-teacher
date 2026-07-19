/**
 * STATUS: 待集成 — 尚未接入业务流程
 * TODO: 集成到 syndrome-scheduler.service.ts
 *
 * FSRS-lite: 简化版间隔重复调度引擎
 *
 * 参考 FSRS-5（Free Spaced Repetition Scheduler v5）的核心概念：
 * - 每个症候 = 一张「卡片」，有 difficulty（难度）和 stability（稳定度）
 * - 每轮诊断 = 一次 review，rating 由 severity 映射
 * - 调度输出：下次复习时间间隔（秒）
 *
 * 不做的事：
 * - 不做 21 参数的大规模优化（默认参数足够好）
 * - 不做 embedding / 语义检索（症候 ID 精确匹配即可）
 */

import { FSRS_PARAMS, TIME_CONSTANTS } from '@/config/shared-constants';

// ── 类型定义 ──

export type FsrsRating = 1 | 2 | 3 | 4;  // Again / Hard / Good / Easy
export type FsrsState = 'new' | 'learning' | 'review' | 'relearning';

export interface FsrsCard {
  syndromeId: string;
  state: FsrsState;
  difficulty: number;   // 0~1，越高越难
  stability: number;    // 以秒为单位的稳定度（间隔基准）
  due: number;          // 下次到期时间（unix 秒）
  lastReview: number;   // 上次复习时间（unix 秒）
  reps: number;         // 总复习次数
  lapses: number;       // 回退次数（Again 的次数）
}

export interface FsrsReviewLog {
  rating: FsrsRating;
  elapsedDays: number;
  scheduledDays: number;
  reviewTime: number;
}

// ── 默认参数（FSRS-5 典型值） ──

const DEFAULT_PARAMS = {
  w0: 0.4,
  w1: 0.6,
  w2: 3.0,
  w3: 0.1,
  w4: 0.5,
  w5: 1.0,
  w6: 1.5,
  w7: 0.5,
  w8: 0.002,
  w9: 1.0,
  w10: 0.6,
  w11: 4.0,
  w12: 0.4,
  w13: 0.003,
};

const SECONDS_PER_DAY = TIME_CONSTANTS.SECONDS_PER_DAY;
const MAX_DIFFICULTY = FSRS_PARAMS.MAX_DIFFICULTY;
const INITIAL_STABILITY_DAYS = FSRS_PARAMS.INITIAL_STABILITY_DAYS;

// ── 评级映射（Severity → Rating） ──

const SEVERITY_TO_RATING: Record<string, FsrsRating> = {
  L3: 1,  // Again — 严重，需要立即复习
  L2: 2,  // Hard — 中等，需要巩固
  L1: 3,  // Good — 轻微，做对了
};

export function severityToRating(severity: string): FsrsRating {
  return SEVERITY_TO_RATING[severity] ?? 3;
}

// ── 核心算法 ──

function clampDifficulty(d: number): number {
  return Math.max(1, Math.min(MAX_DIFFICULTY, d));
}

function initDifficulty(rating: FsrsRating): number {
  return clampDifficulty(DEFAULT_PARAMS.w2 + DEFAULT_PARAMS.w3 * (rating - 1));
}

function computeInitialStability(rating: FsrsRating): number {
  return DEFAULT_PARAMS.w0 + DEFAULT_PARAMS.w1 * (rating - 1);
}

function nextDifficulty(d: number, rating: FsrsRating): number {
  return clampDifficulty(
    DEFAULT_PARAMS.w4 + (d - DEFAULT_PARAMS.w4) * Math.exp(-DEFAULT_PARAMS.w5 * (rating - 1)),
  );
}

function nextStability(s: number, d: number, rating: FsrsRating): number {
  if (rating === 1) {
    return DEFAULT_PARAMS.w11 * Math.pow(d, -DEFAULT_PARAMS.w12) * (Math.pow(s + 1, DEFAULT_PARAMS.w13) - 1);
  }
  const factor = rating === 2 ? FSRS_PARAMS.FACTOR_HARD : rating === 3 ? FSRS_PARAMS.FACTOR_GOOD : FSRS_PARAMS.FACTOR_EASY;
  const base = 1 + DEFAULT_PARAMS.w6 * Math.exp(DEFAULT_PARAMS.w7) * (FSRS_PARAMS.STABILITY_FACTOR - s) * Math.pow(s / FSRS_PARAMS.STABILITY_FACTOR, DEFAULT_PARAMS.w8 - 1) * (factor - 1);
  return s * Math.max(FSRS_PARAMS.MIN_MULTIPLIER, base);
}

function computeRetrievability(s: number, elapsed: number): number {
  return Math.pow(1 + elapsed / (s * SECONDS_PER_DAY), -1);
}

// ── 主调度函数 ──

export function scheduleReview(
  card: FsrsCard,
  rating: FsrsRating,
  reviewTime: number,
): { card: FsrsCard; log: FsrsReviewLog } {
  const elapsedSec = reviewTime - card.lastReview;
  const elapsedDays = elapsedSec / SECONDS_PER_DAY;

  let newCard: FsrsCard;
  let scheduledDays: number;

  if (card.state === 'new') {
    const initStab = computeInitialStability(rating);
    const initDiff = initDifficulty(rating);
    const interval = Math.max(SECONDS_PER_DAY, initStab * SECONDS_PER_DAY);

    newCard = {
      ...card,
      state: rating === 1 ? 'learning' : 'review',
      difficulty: initDiff,
      stability: initStab,
      due: reviewTime + interval,
      lastReview: reviewTime,
      reps: card.reps + 1,
      lapses: rating === 1 ? card.lapses + 1 : card.lapses,
    };
    scheduledDays = initStab;
  } else {
    const d = nextDifficulty(card.difficulty, rating);
    const s = nextStability(card.stability, card.difficulty, rating);
    const interval = Math.max(SECONDS_PER_DAY, s * SECONDS_PER_DAY);

    const newState = rating === 1 ? 'relearning' : 'review';
    newCard = {
      ...card,
      state: newState,
      difficulty: d,
      stability: s,
      due: reviewTime + interval,
      lastReview: reviewTime,
      reps: card.reps + 1,
      lapses: rating === 1 ? card.lapses + 1 : card.lapses,
    };
    scheduledDays = s;
  }

  const log: FsrsReviewLog = {
    rating,
    elapsedDays,
    scheduledDays,
    reviewTime,
  };

  return { card: newCard, log };
}

export function createNewCard(syndromeId: string, now: number): FsrsCard {
  return {
    syndromeId,
    state: 'new',
    difficulty: MAX_DIFFICULTY / 2,
    stability: INITIAL_STABILITY_DAYS,
    due: now,
    lastReview: now,
    reps: 0,
    lapses: 0,
  };
}

// ── 调度查询 ──

export function isDue(card: FsrsCard, now: number): boolean {
  return card.due <= now;
}

export function daysUntilDue(card: FsrsCard, now: number): number {
  return Math.max(0, Math.ceil((card.due - now) / SECONDS_PER_DAY));
}

export function formatRetrievability(s: number, elapsed: number): string {
  const r = computeRetrievability(s, elapsed);
  if (r >= FSRS_PARAMS.RETRIEVABILITY_HIGH) return '高';
  if (r >= FSRS_PARAMS.RETRIEVABILITY_MEDIUM) return '中';
  return '低';
}

export function formatFsrsInterval(seconds: number): string {
  const days = Math.round(seconds / SECONDS_PER_DAY);
  if (days <= 0) return '今天';
  if (days === 1) return '明天';
  if (days < TIME_CONSTANTS.DAYS_PER_WEEK) return `${days} 天后`;
  if (days < TIME_CONSTANTS.DAYS_TO_WEEKS_THRESHOLD) return `${Math.round(days / TIME_CONSTANTS.DAYS_PER_WEEK)} 周后`;
  if (days < TIME_CONSTANTS.DAYS_TO_MONTHS_THRESHOLD) return `${Math.round(days / 30)} 个月后`;
  return `${Math.round(days / TIME_CONSTANTS.DAYS_TO_MONTHS_THRESHOLD)} 年后`;
}

// ── 序列化/反序列化（用于 JSON 存储） ──

export function serializeCard(card: FsrsCard): Record<string, unknown> {
  return {
    syndromeId: card.syndromeId,
    state: card.state,
    difficulty: card.difficulty,
    stability: card.stability,
    due: card.due,
    lastReview: card.lastReview,
    reps: card.reps,
    lapses: card.lapses,
  };
}

export function deserializeCard(data: Record<string, unknown>): FsrsCard {
  return {
    syndromeId: String(data.syndromeId ?? ''),
    state: (data.state as FsrsState) ?? 'new',
    difficulty: Number(data.difficulty ?? MAX_DIFFICULTY / 2),
    stability: Number(data.stability ?? INITIAL_STABILITY_DAYS),
    due: Number(data.due ?? 0),
    lastReview: Number(data.lastReview ?? 0),
    reps: Number(data.reps ?? 0),
    lapses: Number(data.lapses ?? 0),
  };
}
