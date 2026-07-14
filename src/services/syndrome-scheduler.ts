/**
 * 症候调度服务
 *
 * 桥接 FSRS 核心算法与应用层：
 * - 读取诊断历史，为每个症候维护一张 FSRS 卡片
 * - 每次新诊断到来时更新卡片状态
 * - 生成调度文本注入 prompt
 */
import { getDb } from '../db/index';
import {
  type FsrsCard,
  type FsrsRating,
  createNewCard,
  scheduleReview,
  severityToRating,
  isDue,
  daysUntilDue,
  serializeCard,
  deserializeCard,
  formatRetrievability,
  formatFsrsInterval,
} from './fsrs-scheduler';

const CARD_STORAGE_KEY = 'fsrs_cards';

function nowSec(): number {
  return Math.floor(Date.now() / 1000);
}

// ── 卡片持久化 ──

async function loadCards(): Promise<Map<string, FsrsCard>> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ value: string }>(
    `SELECT value FROM app_state WHERE key = ? LIMIT 1`,
    [CARD_STORAGE_KEY],
  );
  if (!row) return new Map();

  try {
    const parsed = JSON.parse(row.value);
    const map = new Map<string, FsrsCard>();
    for (const [k, v] of Object.entries(parsed)) {
      map.set(k, deserializeCard(v as Record<string, unknown>));
    }
    return map;
  } catch {
    return new Map();
  }
}

async function saveCards(cards: Map<string, FsrsCard>): Promise<void> {
  const db = await getDb();
  const raw: Record<string, unknown> = {};
  for (const [k, v] of cards) {
    raw[k] = serializeCard(v);
  }
  await db.runAsync(
    `INSERT OR REPLACE INTO app_state (key, value, updated_at) VALUES (?, ?, ?)`,
    [CARD_STORAGE_KEY, JSON.stringify(raw), nowSec()],
  );
}

// ── 主逻辑 ──

export async function processNewDiagnosis(
  syndromes: Array<{ syndromeId: string; severity: string }>,
): Promise<void> {
  const now = nowSec();
  const cards = await loadCards();

  for (const s of syndromes) {
    let card = cards.get(s.syndromeId);
    if (!card) {
      card = createNewCard(s.syndromeId, now);
    }
    const rating: FsrsRating = severityToRating(s.severity);
    const result = scheduleReview(card, rating, now);
    cards.set(s.syndromeId, result.card);
  }

  await saveCards(cards);
}

export interface SchedulingInfo {
  dueSyndromes: Array<{ syndromeId: string; retrievability: string; interval: string }>;
  upcomingSyndromes: Array<{ syndromeId: string; daysUntilDue: number; interval: string }>;
}

export async function getSchedulingInfo(): Promise<SchedulingInfo> {
  const now = nowSec();
  const cards = await loadCards();

  const dueSyndromes: SchedulingInfo['dueSyndromes'] = [];
  const upcomingSyndromes: SchedulingInfo['upcomingSyndromes'] = [];

  for (const [, card] of cards) {
    const elapsed = Math.max(0, (now - card.lastReview) / 86400);
    const retrievability = card.stability > 0 ? formatRetrievability(card.stability, elapsed) : '未知';
    const interval = formatFsrsInterval(card.stability * 86400);

    if (isDue(card, now)) {
      dueSyndromes.push({ syndromeId: card.syndromeId, retrievability, interval });
    } else {
      upcomingSyndromes.push({
        syndromeId: card.syndromeId,
        daysUntilDue: daysUntilDue(card, now),
        interval,
      });
    }
  }

  dueSyndromes.sort((a, b) => a.retrievability.localeCompare(b.retrievability));
  upcomingSyndromes.sort((a, b) => a.daysUntilDue - b.daysUntilDue);

  return { dueSyndromes, upcomingSyndromes };
}

export async function buildSchedulingText(syndromeNames: Record<string, string>): Promise<string> {
  const info = await getSchedulingInfo();

  if (info.dueSyndromes.length === 0 && info.upcomingSyndromes.length === 0) {
    return '';
  }

  const lines: string[] = [];
  lines.push('# 症候复习调度（FSRS 间隔重复，内部使用）');
  lines.push('');

  if (info.dueSyndromes.length > 0) {
    lines.push('## 到期需要复习的症候');
    for (const s of info.dueSyndromes) {
      const name = syndromeNames[s.syndromeId] ?? s.syndromeId;
      lines.push(`  - ${name}（可提取性：${s.retrievability}，稳定度间隔：${s.interval}）`);
    }
    lines.push('');
  }

  if (info.upcomingSyndromes.length > 0) {
    lines.push('## 即将到期的症候');
    for (const s of info.upcomingSyndromes.slice(0, 5)) {
      const name = syndromeNames[s.syndromeId] ?? s.syndromeId;
      lines.push(`  - ${name}（${s.daysUntilDue} 天后到期，稳定度间隔：${s.interval}）`);
    }
    lines.push('');
  }

  lines.push('指引：到期症候应在本轮对话中优先复习。可提取性为「低」的症候即使未到期也建议提前介入。');

  return lines.join('\n');
}
