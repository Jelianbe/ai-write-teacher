/**
 * card-op-parser 单元测试
 *
 * 覆盖：parseCardOp / getPendingCardOpMarkerPrefix
 */

import {
  parseCardOp,
  getPendingCardOpMarkerPrefix,
  CARD_OP_START,
  CARD_OP_END,
  type CardOp,
} from './card-op-parser';

// ── 辅助 ──

function wrap(display: string, json: string): string {
  return `${display}\n${CARD_OP_START}\n${json}\n${CARD_OP_END}`;
}

const VALID_OP: CardOp = {
  action: 'update_field',
  card_title: '林夕',
  card_type: 'character',
  field_key: 'age',
  value: '19',
};

const VALID_JSON = JSON.stringify({ ops: [VALID_OP] });

// ── parseCardOp ──

describe('parseCardOp', () => {
  it('无标记块时返回原文 + 空 ops', () => {
    const result = parseCardOp('你好，这是一条普通回复');
    expect(result.displayContent).toBe('你好，这是一条普通回复');
    expect(result.ops).toEqual([]);
  });

  it('正确解析单个 update_field 操作', () => {
    const result = parseCardOp(wrap('好的，我帮你更新', VALID_JSON));
    expect(result.displayContent).toBe('好的，我帮你更新');
    expect(result.ops).toHaveLength(1);
    expect(result.ops[0]).toEqual(VALID_OP);
  });

  it('正确解析多个操作', () => {
    const json = JSON.stringify({
      ops: [
        { action: 'update_field', card_title: '林夕', card_type: 'character', field_key: 'age', value: '19' },
        { action: 'update_field', card_title: '双线叙事', card_type: 'worldview', field_key: 'core_rule', value: '时间双线交错' },
      ],
    });
    const result = parseCardOp(wrap('已更新', json));
    expect(result.ops).toHaveLength(2);
    expect(result.ops[0].card_title).toBe('林夕');
    expect(result.ops[1].card_title).toBe('双线叙事');
  });

  it('缺少结束标记时降级', () => {
    const raw = `display\n${CARD_OP_START}\n${VALID_JSON}`;
    const result = parseCardOp(raw);
    expect(result.displayContent).toBe('display');
    expect(result.ops).toEqual([]);
  });

  it('JSON 不合法时降级', () => {
    const result = parseCardOp(wrap('display', '{not valid json}'));
    expect(result.displayContent).toBe('display');
    expect(result.ops).toEqual([]);
  });

  it('ops 不是数组时降级', () => {
    const result = parseCardOp(wrap('display', '{"ops": "not array"}'));
    expect(result.displayContent).toBe('display');
    expect(result.ops).toEqual([]);
  });

  it('action 不是 update_field 时跳过', () => {
    const json = JSON.stringify({
      ops: [
        { action: 'delete_card', card_title: '林夕', card_type: 'character' },
      ],
    });
    const result = parseCardOp(wrap('display', json));
    expect(result.ops).toEqual([]);
  });

  it('card_title 为空时跳过', () => {
    const json = JSON.stringify({
      ops: [
        { action: 'update_field', card_title: '', card_type: 'character', field_key: 'age', value: '19' },
      ],
    });
    const result = parseCardOp(wrap('display', json));
    expect(result.ops).toEqual([]);
  });

  it('card_type 无效时跳过', () => {
    const json = JSON.stringify({
      ops: [
        { action: 'update_field', card_title: '林夕', card_type: 'invalid_type', field_key: 'age', value: '19' },
      ],
    });
    const result = parseCardOp(wrap('display', json));
    expect(result.ops).toEqual([]);
  });

  it('field_key 为空时跳过', () => {
    const json = JSON.stringify({
      ops: [
        { action: 'update_field', card_title: '林夕', card_type: 'character', field_key: '', value: '19' },
      ],
    });
    const result = parseCardOp(wrap('display', json));
    expect(result.ops).toEqual([]);
  });

  it('value 不是 string 时跳过', () => {
    const json = JSON.stringify({
      ops: [
        { action: 'update_field', card_title: '林夕', card_type: 'character', field_key: 'age', value: 19 },
      ],
    });
    const result = parseCardOp(wrap('display', json));
    expect(result.ops).toEqual([]);
  });

  it('value 为空字符串时保留（表示清空字段）', () => {
    const json = JSON.stringify({
      ops: [
        { action: 'update_field', card_title: '林夕', card_type: 'character', field_key: 'age', value: '' },
      ],
    });
    const result = parseCardOp(wrap('display', json));
    expect(result.ops).toHaveLength(1);
    expect(result.ops[0].value).toBe('');
  });

  it('混合有效和无效操作时只保留有效的', () => {
    const json = JSON.stringify({
      ops: [
        { action: 'update_field', card_title: '林夕', card_type: 'character', field_key: 'age', value: '19' },
        { action: 'delete_card', card_title: '张三', card_type: 'character' },
        { action: 'update_field', card_title: '', card_type: 'character', field_key: 'x', value: 'y' },
        { action: 'update_field', card_title: '双线叙事', card_type: 'worldview', field_key: 'core_rule', value: '时间交错' },
      ],
    });
    const result = parseCardOp(wrap('display', json));
    expect(result.ops).toHaveLength(2);
    expect(result.ops[0].card_title).toBe('林夕');
    expect(result.ops[1].card_title).toBe('双线叙事');
  });

  it('displayContent 正确去除标记块后的尾部空白', () => {
    const result = parseCardOp(wrap('display text   ', VALID_JSON));
    expect(result.displayContent).toBe('display text');
  });

  it('标记块在开头时 displayContent 为空', () => {
    const result = parseCardOp(`${CARD_OP_START}\n${VALID_JSON}\n${CARD_OP_END}`);
    expect(result.displayContent).toBe('');
    expect(result.ops).toHaveLength(1);
  });

  it('中文引号容错', () => {
    // LLM 偶发用中文引号替代结构性引号，parseJsonLenient 应容错
    const json = `{\u201Cops\u201D: [{\u201Caction\u201D: \u201Cupdate_field\u201D, \u201Ccard_title\u201D: \u201C林夕\u201D, \u201Ccard_type\u201D: \u201Ccharacter\u201D, \u201Cfield_key\u201D: \u201Cnickname\u201D, \u201Cvalue\u201D: \u201C夕晚\u201D}]}`;
    const result = parseCardOp(wrap('display', json));
    expect(result.ops).toHaveLength(1);
    expect(result.ops[0].value).toBe('夕晚');
  });
});

// ── getPendingCardOpMarkerPrefix ──

describe('getPendingCardOpMarkerPrefix', () => {
  it('不匹配时返回 0', () => {
    expect(getPendingCardOpMarkerPrefix('普通文本')).toBe(0);
  });

  it('完整标记已到达时返回 0', () => {
    expect(getPendingCardOpMarkerPrefix(`text ${CARD_OP_START}`)).toBe(0);
  });

  it('部分前缀匹配时返回长度', () => {
    // [YS_CARD_O (10 of 12 chars, CARD_OP_START = '[YS_CARD_OP]')
    expect(getPendingCardOpMarkerPrefix('text [YS_CARD_O')).toBe(10);
  });

  it('单个 [ 匹配', () => {
    expect(getPendingCardOpMarkerPrefix('text [')).toBe(1);
  });

  it('标记出现在文本中间不影响尾部检测', () => {
    expect(getPendingCardOpMarkerPrefix(`${CARD_OP_START} text after`)).toBe(0);
  });
});
