/**
 * 素材 / 头像 / 时间格式化 等跨组件共享常量
 */

/** ── 素材类型配置 ── */
export const MATERIAL_TYPE_CONFIG = {
  pdf:     { icon: 'document', bgColor: '#D2CCFF' },
  image:   { icon: 'image', bgColor: '#CCFFCC' },
  bookmark:{ icon: 'bookmark', bgColor: '#CCE6FF' },
  text:    { icon: 'create', bgColor: '#FFECCC' },
} as const;

export type MaterialType = keyof typeof MATERIAL_TYPE_CONFIG;

/** ── 会话头像色板 ── */
export const AVATAR_COLORS = ['#D2CCFF', '#CCE6FF', '#E5EAFF', '#FFECCC', '#E0E1E6'] as const;

export function getAvatarColor(index: number): string {
  return AVATAR_COLORS[index % AVATAR_COLORS.length];
}

/** ── 时间格式化常量 ── */
export const TIME_CONSTANTS = {
  MS_PER_MINUTE: 60_000,
  MINUTES_PER_HOUR: 60,
  HOURS_PER_DAY: 24,
  DAYS_PER_WEEK: 7,
  /** 超过此天数显示具体日期 */
  SHOW_DATE_THRESHOLD_DAYS: 7,
  /** 秒/天转换（86400）*/
  SECONDS_PER_DAY: 86_400,
  /** 月/年格式化阈值 */
  DAYS_TO_WEEKS_THRESHOLD: 30,
  DAYS_TO_MONTHS_THRESHOLD: 365,
} as const;

/** ── UI 限制常量 ── */
export const UI_LIMITS = {
  /** PhaseSummaryCard 症候变化列表最大展示条数 */
  MAX_SYNDROME_CHANGES: 5,
  /** DiagnosisFailedCard 显示额外提示的失败次数阈值 */
  FAILURE_WARNING_THRESHOLD: 2,
  /** 章节选择器初始显示章节数（性能优化，避免一次性渲染大量章节） */
  CHAPTER_LIST_INITIAL: 50,
  /** 章节选择器每次加载更多章节数 */
  CHAPTER_LIST_LOAD_MORE: 50,
} as const;

// ════════════════════════════════════════════════════════════
// ── LLM 客户端配置 ──
// ════════════════════════════════════════════════════════════

export const LLM_CONFIG = {
  /** 测试连接：最大 token */
  TEST_MAX_TOKENS: 5,
  /** 测试连接：超时（ms） */
  TEST_TIMEOUT_MS: 15_000,
  /** 非流式对话：温度 */
  CHAT_TEMPERATURE: 0.3,
  /** 非流式对话：最大 token */
  CHAT_MAX_TOKENS: 4_096,
  /** 非流式对话：超时（ms） */
  CHAT_TIMEOUT_MS: 60_000,
  /** 流式对话：温度 */
  STREAM_TEMPERATURE: 0.7,
  /** 错误信息预览长度（短） */
  ERROR_PREVIEW_LENGTH: 100,
  /** 错误信息预览长度（长，流式 HTTP 错误） */
  ERROR_PREVIEW_LENGTH_LONG: 200,
} as const;

// ════════════════════════════════════════════════════════════
// ── 上下文预算（chat-service 引用注入） ──
// ════════════════════════════════════════════════════════════

export const CONTEXT_BUDGET = {
  /** 上下文总字符预算 */
  TOTAL_BUDGET: 15_000,
  /** 主引用占比 */
  PRIMARY_RATIO: 0.75,
  /** 次引用占比 */
  SECONDARY_RATIO: 0.25,
  /** smartTruncate 触发最小阈值（低于此值直接截断不加省略号） */
  SMART_TRUNCATE_MIN_THRESHOLD: 60,
  /** smartTruncate 前部内容占比 */
  TRUNCATE_FRONT_RATIO: 0.6,
  /** 单文件最小字符预算 */
  MIN_PER_FILE_BUDGET: 200,
  /** 作品引用预览章节数 */
  MANUSCRIPT_PREVIEW_CHAPTER_COUNT: 2,
  /** 作品引用预览预算阈值（低于则不展示章节内容） */
  MIN_PREVIEW_BUDGET: 200,
} as const;

// ════════════════════════════════════════════════════════════
// ── 态度切换阈值（attitude-advisor） ──
// ════════════════════════════════════════════════════════════

export const ATTITUDE_THRESHOLDS = {
  /** 态度建议冷却时间（ms） */
  SUGGESTION_COOLDOWN_MS: 10 * 60 * 1000,
  /** 触发建议的最少消息数 */
  MIN_MESSAGE_COUNT: 5,
  // 升级阈值
  UPGRADE_SEVERITY_THRESHOLD: 2.2,
  UPGRADE_SEVERITY_THRESHOLD_HIGH: 1.8,
  UPGRADE_SYNDROME_COUNT: 2,
  UPGRADE_NEGATIVE_FEEDBACK_COUNT: 3,
  UPGRADE_MESSAGE_COUNT_HIGH: 15,
  // 降级阈值
  DOWNGRADE_POSITIVE_FEEDBACK_COUNT: 4,
  DOWNGRADE_MESSAGE_COUNT: 10,
  DOWNGRADE_SEVERITY_THRESHOLD: 1.2,
  DOWNGRADE_SYNDROME_COUNT: 1,
} as const;

// ════════════════════════════════════════════════════════════
// ── 学员画像阈值（student-profile） ──
// ════════════════════════════════════════════════════════════

export const PROFICIENCY_THRESHOLDS = {
  // 初级判定
  BEGINNER_L3_COUNT_THRESHOLD: 3,
  BEGINNER_L2_COUNT_THRESHOLD: 5,
  MAX_BEGINNER_L3_CONFIDENCE: 0.9,
  BASE_BEGINNER_L3_CONFIDENCE: 0.4,
  MAX_BEGINNER_L2_CONFIDENCE: 0.8,
  BASE_BEGINNER_L2_CONFIDENCE: 0.3,
  // 高级判定
  ADVANCED_RECENT_WINDOW: 5,
  ADVANCED_RECENT_MIN: 3,
  ADVANCED_CONFIDENCE: 0.8,
  // 中级判定（样本数 → 置信度）
  INTERMEDIATE_LOW_SAMPLE_THRESHOLD: 3,
  INTERMEDIATE_MID_SAMPLE_THRESHOLD: 10,
  LOW_SAMPLE_CONFIDENCE: 0.4,
  MID_SAMPLE_CONFIDENCE: 0.7,
  HIGH_SAMPLE_CONFIDENCE: 0.9,
  // 停滞检测
  STAGNATION_MIN_SESSIONS: 3,
  STAGNATION_MIN_DIAGNOSES: 5,
  STAGNATION_MIN_SEVERITY_HISTORY: 4,
} as const;

/** 学员画像：症候优先级评分权重 */
export const SYNDROME_PRIORITY_WEIGHTS = {
  FREQUENCY_FACTOR: 1.5,
  SEVERITY_FACTOR: 3,
  TREND_WORSENING: 2,
  TREND_IMPROVING: -1,
  STATE_IN_PROGRESS: 3,
  STATE_IDENTIFIED: 1,
  STATE_MASTERED: -5,
} as const;

/** 认知风格阈值 */
export const COGNITIVE_STYLE_THRESHOLDS = {
  ANALYTICAL_RATIO: 2,
  INTUITIVE_RATIO: 0.5,
  ANALYTICAL_MAX_CONFIDENCE: 0.9,
  ANALYTICAL_BASE_CONFIDENCE: 0.4,
  ANALYTICAL_STEP_FACTOR: 0.05,
  MIXED_MAX_CONFIDENCE: 0.6,
  MIXED_BASE_CONFIDENCE: 0.3,
  MIXED_STEP_FACTOR: 0.03,
} as const;

// ════════════════════════════════════════════════════════════
// ── 训练调度阈值（training-evaluator） ──
// ════════════════════════════════════════════════════════════

export const TRAINING_THRESHOLDS = {
  /** 训练冷却小时数 */
  COOLDOWN_HOURS: 24,
  /** 卡点判定：训练次数阈值 */
  STUCK_TRAINING_COUNT: 3,
  /** 强制升级所需连续达标次数 */
  FORCE_UPGRADE_CONSECUTIVE_PASSES: 3,
  /** 尝试升级所需连续达标次数 */
  TRY_UPGRADE_CONSECUTIVE_PASSES: 2,
  /** 最高难度等级 */
  MAX_DIFFICULTY_LEVEL: 3,
  /** 达标率趋势阈值 */
  PASS_RATE_IMPROVING: 0.8,
  PASS_RATE_STABLE: 0.4,
} as const;

// ════════════════════════════════════════════════════════════
// ── 评估阈值（evaluation-service / training-evaluator 共享） ──
// ════════════════════════════════════════════════════════════

export const EVALUATION_THRESHOLDS = {
  /** 通过率：判定为 improving 的阈值 */
  PASS_RATE_IMPROVING: 0.7,
  /** 通过率：判定为 worsening 的阈值 */
  PASS_RATE_WORSENING: 0.4,
  /** 阶段总结：通过阈值 */
  PHASE_PASS_RATE: 0.7,
  /** 阶段总结：失败阈值 */
  PHASE_FAIL_RATE: 0.4,
  /** stable 趋势下的细分阈值（>= 0.5 表现稳定） */
  STABLE_SUBDIVIDE: 0.5,
} as const;

// ════════════════════════════════════════════════════════════
// ── FSRS 间隔重复算法参数 ──
// ════════════════════════════════════════════════════════════

export const FSRS_PARAMS = {
  /** 评级因子：Hard / Good / Easy */
  FACTOR_HARD: 1,
  FACTOR_GOOD: 1.5,
  FACTOR_EASY: 2.0,
  /** 稳定度计算常数 */
  STABILITY_FACTOR: 11,
  /** 稳定度乘数下限 */
  MIN_MULTIPLIER: 0.1,
  /** 检索性等级阈值 */
  RETRIEVABILITY_HIGH: 0.9,
  RETRIEVABILITY_MEDIUM: 0.7,
  /** 最高难度（与算法内部 MAX_DIFFICULTY 同步） */
  MAX_DIFFICULTY: 10,
  /** 初始稳定度（天） */
  INITIAL_STABILITY_DAYS: 1,
} as const;

// ════════════════════════════════════════════════════════════
// ── 诊断分块参数（progressive-diagnosis） ──
// ════════════════════════════════════════════════════════════

export const DIAGNOSIS_CHUNK = {
  /** 触发分块诊断的字符阈值 */
  THRESHOLD: 4_000,
  /** 单块字符大小 */
  SIZE: 3_000,
  /** 块间重叠字符数 */
  OVERLAP: 200,
  /** 末块最小字符数 */
  MIN_LAST_CHUNK: 500,
} as const;

// ════════════════════════════════════════════════════════════
// ── 诊断锁定阈值（diagnosis-lock） ──
// ════════════════════════════════════════════════════════════

export const DIAGNOSIS_LOCK = {
  /** 锁定最小置信度 */
  MIN_CONFIDENCE: 0.7,
  /** 锁定最小证据数 */
  MIN_EVIDENCE_COUNT: 2,
  /** 解锁：连续失败训练次数阈值 */
  CONSECUTIVE_FAIL_THRESHOLD: 2,
  /** 解锁：质疑次数阈值 */
  DISPUTE_THRESHOLD: 2,
} as const;

// ════════════════════════════════════════════════════════════
// ── 诊断相关阈值 ──
// ════════════════════════════════════════════════════════════

export const DIAGNOSIS_LIMITS = {
  /** 重复症候判定阈值（同一症候历史记录 >= 此值才比较趋势） */
  REPEAT_SYNDROME_THRESHOLD: 2,
  /** 改写检测预览长度 */
  REWRITE_PREVIEW_LENGTH: 60,
  /** 双重拒绝阈值（confirmation-state） */
  DOUBLE_REJECT_THRESHOLD: 2,
  /** 发现阶段追问数阈值（attitude-rhythm-validator） */
  DISCOVERY_QUESTION_THRESHOLD: 2,
} as const;

// ════════════════════════════════════════════════════════════
// ── 文件解析阈值（file-parser） ──
// ════════════════════════════════════════════════════════════

export const FILE_PARSER_LIMITS = {
  /** 章节标题最大长度（正则匹配模式） */
  CHAPTER_TITLE_MAX_LENGTH: 50,
  /** 一级标题最大长度（markdown # 模式） */
  HEADING1_MAX_LENGTH: 80,
} as const;

// ════════════════════════════════════════════════════════════
// ── 章节编辑器限制 ──
// ════════════════════════════════════════════════════════════

export const CHAPTER_LIMITS = {
  /** 章节内容最大字符数 */
  MAX_CONTENT_LENGTH: 10_000,
  /** 提交诊断所需最小字数 */
  MIN_DIAGNOSIS_LENGTH: 100,
} as const;

// ════════════════════════════════════════════════════════════
// ── Token 估算与预算（skill-dispatcher / skill-lifecycle） ──
// ════════════════════════════════════════════════════════════

export const TOKEN_ESTIMATE = {
  /** 默认 token 预算上限 */
  MAX_BUDGET: 50_000,
  /** 中文 token/char 估算比例 */
  CHAR_TO_TOKEN_RATIO: 0.4,
  /** 预算紧张告警比例（已用 / 上限） */
  WARNING_RATIO: 0.8,
} as const;

// ════════════════════════════════════════════════════════════
// ── 防抖时间（ms） ──
// ════════════════════════════════════════════════════════════

export const DEBOUNCE = {
  /** 章节内容自动保存防抖 */
  SAVE_MS: 2_000,
  /** 草稿防抖 */
  DRAFT_MS: 1_000,
  /** 撤销/重做历史防抖 */
  UNDO_REDO_MS: 500,
  /** 引用变更提示显示时长 */
  CHANGE_HINT_DISPLAY_MS: 2_000,
} as const;

// ════════════════════════════════════════════════════════════
// ── 撤销/重做历史 ──
// ════════════════════════════════════════════════════════════

export const UNDO_REDO = {
  /** 历史记录最大长度 */
  MAX_HISTORY: 10,
} as const;

// ════════════════════════════════════════════════════════════
// ── 性能埋点 ──
// ════════════════════════════════════════════════════════════

export const PERFORMANCE_LIMITS = {
  /** 性能指标最大缓存数 */
  MAX_METRICS: 200,
} as const;

// ════════════════════════════════════════════════════════════
// ── 错误日志清理 ──
// ════════════════════════════════════════════════════════════

export const ERROR_LOG_DEFAULTS = {
  /** 默认清理超过此天数的日志 */
  DEFAULT_OLD_DAYS: 30,
} as const;

// ════════════════════════════════════════════════════════════
// ── 字数格式化 ──
// ════════════════════════════════════════════════════════════

export const WORD_COUNT_FORMAT = {
  /** 触发"万"字格式化的字数阈值 */
  WAN_THRESHOLD: 10_000,
  /** 万字保留小数位 */
  WAN_DECIMALS: 1,
} as const;

/** 格式化字数显示（复用 WORD_COUNT_FORMAT 配置） */
export function formatWordCount(n: number): string {
  return n >= WORD_COUNT_FORMAT.WAN_THRESHOLD
    ? `${(n / WORD_COUNT_FORMAT.WAN_THRESHOLD).toFixed(WORD_COUNT_FORMAT.WAN_DECIMALS)}万字`
    : `${n.toLocaleString()}字`;
}

// ════════════════════════════════════════════════════════════
// ── 自动化延迟（chat 页面定时器） ──
// ════════════════════════════════════════════════════════════

export const CHAT_DELAYS = {
  /** 诊断消息自动发送延迟 */
  DIAGNOSIS_AUTO_SEND_MS: 500,
  /** 章节诊断刷新延迟 */
  DIAGNOSIS_REFRESH_MS: 1_000,
  /** 态度建议检查延迟 */
  ATTITUDE_CHECK_MS: 500,
} as const;

// ════════════════════════════════════════════════════════════
// ── Reviewer 门控配置（chat-service 批 1 MVP） ──
// ════════════════════════════════════════════════════════════

export const REVIEWER_GATE = {
  /** 是否启用 Reviewer 门控（默认 false，确保零回归） */
  ENABLED: false,
  /** 章节内容最短长度（字），低于此值不触发审稿 */
  MIN_TEXT_LENGTH: 500,
  /** Reviewer 阶段温度（低，求稳定） */
  REVIEWER_TEMPERATURE: 0.2,
  /** Reviewer 输出 token 上限 */
  REVIEWER_MAX_TOKENS: 800,
} as const;

// ════════════════════════════════════════════════════════════
// ── Teacher 门控配置（chat-service 批 5 MVP） ──
// ════════════════════════════════════════════════════════════

export const TEACHER_GATE = {
  /** 是否启用 Teacher 门控（默认 false，确保零回归） */
  ENABLED: false,
  /** Teacher 阶段温度（低，求稳定） */
  TEACHER_TEMPERATURE: 0.2,
  /** Teacher 输出 token 上限 */
  TEACHER_MAX_TOKENS: 1500,
  /** Editor 分支触发：pronounced visibility 观察数阈值 */
  EDITOR_PRONOUNCED_THRESHOLD: 1,
  /** Editor 分支触发：against alignment 观察数阈值 */
  EDITOR_AGAINST_THRESHOLD: 2,
  /** Diagnosis 分支触发：症候总数阈值 */
  DIAGNOSIS_SYNDROME_COUNT_THRESHOLD: 3,
} as const;

// ════════════════════════════════════════════════════════════
// ── 判决词黑名单（R9：editor-validator / teacher-validator 共享） ──
// ════════════════════════════════════════════════════════════

/**
 * 判决词黑名单（R9：从 editor-validator 和 teacher-validator 提取共享）
 *
 * 这些词几乎只出现在"评判/命令"语境，与"教练而非评判器"姿态冲突。
 * editor-validator 用于检测 observation，teacher-validator 用于检测 natural_language。
 * 不包含"不足"等上下文词（合法描述也可能用，避免误杀）。
 */
export const VERDICT_DANGEROUS_WORDS = [
  '应该', '必须', '务必', '应当', '你要', '你可以试着',
  '需要修改', '需要重写', '需要调整', '需要增加', '需要删除', '需要补充',
  '重写', '不好', '失败', '糟糕', '拖沓', '平庸', '缺陷', '建议你',
  '修改成', '改成',
] as const;
