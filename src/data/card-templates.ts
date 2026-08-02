/**
 * 卡片模板定义库
 *
 * 预置高频模板（角色/世界观/势力/地点），用户可自建自定义模板。
 * 模板 = 模板元数据 + 字段定义列表（每个字段：key/label/placeholder/type）
 *
 * 自由补充（free_notes）是所有模板的默认字段，用于 Markdown 形式的长文本补充。
 * 预置模板 template_id 为 snake_case，保留 'custom' 给用户自建模板。
 */

export type CardFieldType = 'text' | 'textarea' | 'list';

export interface CardFieldDef {
  key: string;
  label: string;
  placeholder: string;
  type: CardFieldType;
}

export interface CardTemplate {
  templateId: string;
  label: string;
  description: string;
  fields: CardFieldDef[];
}

/** 所有模板通用：自由补充 Markdown 字段 */
const FREE_NOTES_FIELD: CardFieldDef = {
  key: 'free_notes',
  label: '自由补充',
  placeholder: '用 Markdown 写任何补充内容…',
  type: 'textarea',
};

export const PRESET_TEMPLATES: CardTemplate[] = [
  {
    templateId: 'character',
    label: '角色卡',
    description: '记录角色的基本信息、性格、动机与背景',
    fields: [
      { key: 'name', label: '姓名', placeholder: '角色全名或代号', type: 'text' },
      { key: 'age', label: '年龄', placeholder: '例如：17岁 / 未知', type: 'text' },
      { key: 'appearance', label: '外貌特征', placeholder: '显著的外貌标志（发型/眼睛/伤疤等）', type: 'textarea' },
      { key: 'personality', label: '性格', placeholder: '3-5 个关键词 + 一句话描述', type: 'textarea' },
      { key: 'background', label: '背景故事', placeholder: '出身/经历/形成性格的关键事件', type: 'textarea' },
      { key: 'motivation', label: '核心动机', placeholder: '这个角色最想要的是什么？', type: 'textarea' },
      { key: 'relationships', label: '关键关系', placeholder: '与重要角色的关系简述（每人一行）', type: 'textarea' },
      { key: 'role', label: '在故事中的角色', placeholder: '主角/反派/导师/盟友…', type: 'text' },
      FREE_NOTES_FIELD,
    ],
  },
  {
    templateId: 'worldview',
    label: '世界观卡',
    description: '记录作品世界的核心差异、规则与禁忌',
    fields: [
      { key: 'core_difference', label: '核心差异', placeholder: '这个世界与现实最大的不同（一句话）', type: 'text' },
      { key: 'operating_rules', label: '运作规则', placeholder: '核心差异如何影响日常生活？', type: 'textarea' },
      { key: 'time_setting', label: '时代背景', placeholder: '历史时期、架空纪年或未来年份', type: 'text' },
      { key: 'power_system', label: '力量体系', placeholder: '魔法/超能力/功法/科技 — 规则与限制', type: 'textarea' },
      { key: 'taboos', label: '社会禁忌', placeholder: '在这个世界绝对不能说/做/想的事', type: 'textarea' },
      { key: 'key_locations', label: '关键地点', placeholder: '列出 3-5 个对世界格局有影响的地点', type: 'textarea' },
      FREE_NOTES_FIELD,
    ],
  },
  {
    templateId: 'faction',
    label: '势力卡',
    description: '记录组织、势力或阵营的信息与立场',
    fields: [
      { key: 'name', label: '名称', placeholder: '势力/组织/门派/阵营全名', type: 'text' },
      { key: 'type', label: '类型', placeholder: '门派/国家/公司/秘密结社…', type: 'text' },
      { key: 'leader', label: '领袖', placeholder: '领导者姓名及性格简述', type: 'text' },
      { key: 'ideology', label: '核心理念', placeholder: '这个势力追求什么？反对什么？', type: 'textarea' },
      { key: 'strengths', label: '优势与资源', placeholder: '武力/财富/情报/独特技术…', type: 'textarea' },
      { key: 'weaknesses', label: '弱点与隐患', placeholder: '内部矛盾/外部威胁/资源枯竭…', type: 'textarea' },
      { key: 'relationships', label: '势力关系', placeholder: '与其他势力的关系（盟友/敌对/中立）', type: 'textarea' },
      FREE_NOTES_FIELD,
    ],
  },
  {
    templateId: 'location',
    label: '地点卡',
    description: '记录关键地点的环境、氛围与情节功能',
    fields: [
      { key: 'name', label: '名称', placeholder: '地点全称（包括别称）', type: 'text' },
      { key: 'type', label: '类型', placeholder: '城市/村庄/建筑/自然景观/异空间…', type: 'text' },
      { key: 'atmosphere', label: '氛围', placeholder: '给人的整体感觉（阴郁/繁华/荒凉/神秘…）', type: 'textarea' },
      { key: 'environment', label: '环境描述', placeholder: '视觉、听觉、嗅觉等感官细节', type: 'textarea' },
      { key: 'function', label: '情节功能', placeholder: '这个地点在故事中起什么作用？', type: 'textarea' },
      { key: 'secrets', label: '隐藏秘密', placeholder: '普通访客不知道的隐秘信息', type: 'textarea' },
      FREE_NOTES_FIELD,
    ],
  },
];

/** 所有预置模板 ID 集合（用于快速判断） */
export const PRESET_TEMPLATE_IDS = new Set(PRESET_TEMPLATES.map((t) => t.templateId));

/** 通过 templateId 查找预置模板 */
export function getPresetTemplate(templateId: string): CardTemplate | undefined {
  return PRESET_TEMPLATES.find((t) => t.templateId === templateId);
}

/** 合并预置模板与用户自建模板 */
export function getAllTemplates(
  customTemplates: CardTemplate[],
): CardTemplate[] {
  return [...PRESET_TEMPLATES, ...customTemplates];
}
