import { getDb, uuid, nowSec } from '../index';
import type { CharacterCard } from '../../types/db';

/**
 * character_cards DAO —— 角色/世界观/势力/地点卡片 CRUD。
 *
 * 数据模型：
 *   character_cards       — 卡片元数据（id, book_id, template_id, name, sort_order, timestamps）
 *   character_card_fields — 键值对字段（id, card_id, field_key, field_value）
 *
 * 级联删除：character_cards ON DELETE CASCADE → character_card_fields 自动清理。
 * 自由补充（free_notes）也是一条字段记录，key = 'free_notes'，value = Markdown 文本。
 */

// ── 类型 ──

export interface CardWithFields {
  card: CharacterCard;
  fields: Record<string, string>;
}

export interface CreateCardInput {
  bookId: string;
  templateId: string;
  name: string;
  fields: Record<string, string>;
  sortOrder?: number;
}

export interface UpdateCardInput {
  name?: string;
  fields?: Record<string, string>;
  sortOrder?: number;
}

// ── 内部：行 → 对象 ──

function rowToCard(row: unknown): CharacterCard {
  const r = row as Record<string, unknown>;
  return {
    id: String(r.id),
    book_id: String(r.book_id),
    template_id: String(r.template_id),
    name: String(r.name),
    sort_order: Number(r.sort_order),
    created_at: Number(r.created_at),
    updated_at: Number(r.updated_at),
  };
}

function rowsToFields(rows: unknown[]): Record<string, string> {
  const result: Record<string, string> = {};
  for (const row of rows) {
    const r = row as Record<string, unknown>;
    result[String(r.field_key)] = String(r.field_value);
  }
  return result;
}

// ── 增 ──

export async function createCard(input: CreateCardInput): Promise<CharacterCard> {
  const db = await getDb();
  const id = uuid();
  const now = nowSec();

  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `INSERT INTO character_cards (id, book_id, template_id, name, sort_order, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [id, input.bookId, input.templateId, input.name, input.sortOrder ?? 0, now, now],
    );

    for (const [fieldKey, fieldValue] of Object.entries(input.fields)) {
      const fieldId = uuid();
      await db.runAsync(
        `INSERT INTO character_card_fields (id, card_id, field_key, field_value)
         VALUES (?, ?, ?, ?)`,
        [fieldId, id, fieldKey, fieldValue],
      );
    }
  });

  return {
    id,
    book_id: input.bookId,
    template_id: input.templateId,
    name: input.name,
    sort_order: input.sortOrder ?? 0,
    created_at: now,
    updated_at: now,
  };
}

// ── 删 ──

export async function deleteCard(cardId: string): Promise<void> {
  const db = await getDb();
  await db.runAsync(`DELETE FROM character_cards WHERE id = ?`, [cardId]);
}

// ── 改 ──

export async function updateCard(
  cardId: string,
  input: UpdateCardInput,
): Promise<CharacterCard> {
  const db = await getDb();
  const now = nowSec();

  await db.withTransactionAsync(async () => {
    const sets: string[] = ['updated_at = ?'];
    const params: (string | number)[] = [now];

    if (input.name !== undefined) {
      sets.push('name = ?');
      params.push(input.name);
    }
    if (input.sortOrder !== undefined) {
      sets.push('sort_order = ?');
      params.push(input.sortOrder);
    }

    if (sets.length > 1) {
      params.push(cardId);
      await db.runAsync(
        `UPDATE character_cards SET ${sets.join(', ')} WHERE id = ?`,
        params,
      );
    }

    if (input.fields !== undefined) {
      // 策略：删除旧字段 + 插入新字段（简单可靠，字段数量通常 < 20）
      await db.runAsync(`DELETE FROM character_card_fields WHERE card_id = ?`, [cardId]);
      for (const [fieldKey, fieldValue] of Object.entries(input.fields)) {
        const fieldId = uuid();
        await db.runAsync(
          `INSERT INTO character_card_fields (id, card_id, field_key, field_value)
           VALUES (?, ?, ?, ?)`,
          [fieldId, cardId, fieldKey, fieldValue],
        );
      }
    }
  });

  const row = await db.getFirstAsync<unknown>(
    `SELECT * FROM character_cards WHERE id = ?`,
    [cardId],
  );
  if (!row) throw new Error(`卡片不存在: ${cardId}`);
  return rowToCard(row);
}

// ── 查 ──

export async function getCard(cardId: string): Promise<CardWithFields | null> {
  const db = await getDb();

  const cardRow = await db.getFirstAsync<unknown>(
    `SELECT * FROM character_cards WHERE id = ?`,
    [cardId],
  );
  if (!cardRow) return null;

  const fieldRows = await db.getAllAsync<unknown>(
    `SELECT * FROM character_card_fields WHERE card_id = ?`,
    [cardId],
  );

  return {
    card: rowToCard(cardRow),
    fields: rowsToFields(fieldRows),
  };
}

/**
 * 按标题 + 模板类型查找卡片（模糊匹配标题）。
 * 用于 AI 卡片操作指令的 card_title → card_id 解析。
 */
export async function findCardByTitleAndType(
  bookId: string,
  cardTitle: string,
  templateId: string,
): Promise<CharacterCard | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<unknown>(
    `SELECT * FROM character_cards
     WHERE book_id = ? AND template_id = ? AND name LIKE ?
     ORDER BY created_at DESC LIMIT 1`,
    [bookId, templateId, `%${cardTitle}%`],
  );
  return row ? rowToCard(row) : null;
}

/**
 * 更新卡片单个字段值（不存在则创建）。
 */
export async function upsertCardField(
  cardId: string,
  fieldKey: string,
  fieldValue: string,
): Promise<void> {
  const db = await getDb();
  const now = nowSec();

  await db.withTransactionAsync(async () => {
    // 尝试更新已有字段
    const existing = await db.getFirstAsync<{ id: string }>(
      `SELECT id FROM character_card_fields WHERE card_id = ? AND field_key = ?`,
      [cardId, fieldKey],
    );

    if (existing) {
      await db.runAsync(
        `UPDATE character_card_fields SET field_value = ? WHERE id = ?`,
        [fieldValue, existing.id],
      );
    } else {
      const fieldId = uuid();
      await db.runAsync(
        `INSERT INTO character_card_fields (id, card_id, field_key, field_value) VALUES (?, ?, ?, ?)`,
        [fieldId, cardId, fieldKey, fieldValue],
      );
    }

    await db.runAsync(
      `UPDATE character_cards SET updated_at = ? WHERE id = ?`,
      [now, cardId],
    );
  });
}

export async function listCardsByBook(
  bookId: string,
  templateId?: string,
): Promise<CharacterCard[]> {
  const db = await getDb();

  const rows = templateId
    ? await db.getAllAsync<unknown>(
        `SELECT * FROM character_cards WHERE book_id = ? AND template_id = ? ORDER BY sort_order, created_at DESC`,
        [bookId, templateId],
      )
    : await db.getAllAsync<unknown>(
        `SELECT * FROM character_cards WHERE book_id = ? ORDER BY sort_order, created_at DESC`,
        [bookId],
      );

  return rows.map(rowToCard);
}

// ── AI 上下文注入：摘要 ──

/**
 * 生成作品下所有卡片的摘要文本，用于注入 L2/L3 上下文。
 * 格式：
 *   - 角色：林夕（17岁，安静偏执）
 *   - 世界观：双线叙事（现代/1923年民国）
 *
 * 每个卡片最多占 2 行，总 token 估算限制（按中文字符近似）。
 */
export async function getCardsSummary(
  bookId: string,
  maxChars: number = 300,
): Promise<string> {
  const db = await getDb();

  const rows = await db.getAllAsync<unknown>(
    `SELECT c.id, c.template_id, c.name, f.field_key, f.field_value
     FROM character_cards c
     LEFT JOIN character_card_fields f ON f.card_id = c.id
     WHERE c.book_id = ?
     ORDER BY c.sort_order, c.created_at DESC`,
    [bookId],
  );

  // 按卡片分组
  const cardMap = new Map<string, { name: string; templateId: string; fields: Record<string, string> }>();
  for (const row of rows) {
    const r = row as Record<string, unknown>;
    const id = String(r.id);
    if (!cardMap.has(id)) {
      cardMap.set(id, {
        name: String(r.name),
        templateId: String(r.template_id),
        fields: {},
      });
    }
    const card = cardMap.get(id)!;
    const key = r.field_key ? String(r.field_key) : '';
    if (key) card.fields[key] = String(r.field_value);
  }

  const labelMap: Record<string, string> = {
    character: '角色',
    worldview: '世界观',
    faction: '势力',
    location: '地点',
  };

  let summary = '';
  let remaining = maxChars;
  let count = 0;

  for (const [, card] of cardMap) {
    const label = labelMap[card.templateId] ?? '卡片';
    // 提取前 2-3 个非空核心字段作为摘要
    const coreFields: string[] = [];
    for (const [k, v] of Object.entries(card.fields)) {
      if (!v.trim() || k === 'free_notes') continue;
      coreFields.push(v.trim().replace(/\n/g, ' '));
      if (coreFields.length >= 2) break;
    }
    const snippet = coreFields.length > 0 ? `（${coreFields.join('，')}）` : '';
    const line = `- ${label}：${card.name}${snippet}\n`;

    if (line.length > remaining) break;
    summary += line;
    remaining -= line.length;
    count++;
  }

  if (count === 0) return '';

  const total = cardMap.size;
  if (total > count) {
    summary += `…还有 ${total - count} 张卡片\n`;
  }

  return summary.trim();
}
