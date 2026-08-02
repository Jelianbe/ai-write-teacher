/**
 * 数据实体与诊断 payload 类型定义
 * 对应 PRD-V2.1-数据模型规格.md 的 9 张表（含 V2.1.1 增补的 session_reference）。
 * DB 存 unix 秒（number）；JSON 字段在 DAO 层 parse 成对象。
 */

import type { EditorObservation } from '../services/editor-validator';

// ---------- 枚举 ----------
export type ManuscriptStatus = 'active' | 'archived';
export type ChapterStatus = 'draft' | 'revising' | 'complete';
export type MessageRole = 'user' | 'assistant' | 'system';
export type TeachingPhase = 'P0_ENGAGE' | 'P1_WORLD' | 'P2_PRACTICE_LOOP' | 'P3_TRAINING' | 'P4_REVIEW';
/** 零基础教学路径阶段（N0-N4），与 P 系阶段正交 */
export type BeginnerLevel = 'N0_ENGAGE' | 'N1_ELEMENTS' | 'N2_SCENE' | 'N3_DIAGNOSE' | 'N4_INDEPENDENT';
export type TeachingSubphase = 'DIAGNOSIS' | 'PRACTICE' | 'FEEDBACK';
export type ProblemStatus = 'active' | 'resolved';
export type ConfirmationStatus = 'suspected' | 'confirmed' | 'rejected' | 'ignored';
export type Severity = 'L1' | 'L2' | 'L3';
export type AttitudeLevel = 'doubao' | 'yuesheng' | 'sensei';
/** 引用对象类型：一个对话可引用整本作品、具体章节或素材文件 */
export type RefType = 'manuscript' | 'chapter' | 'file';
/** 消息类型枚举 */
export type MessageType =
  | 'chat'              // 普通对话消息
  | 'phase_upgrade'     // 阶段升级卡片
  | 'partial_agreement' // 部分认同卡片
  | 'phase_summary'     // 阶段总结卡片
  | 'diagnosis_failed'  // 诊断失败卡片
  | 'diagnosis_result'  // 诊断结果卡片（确定性触发，不依赖 AI 标记）
  | 'practice_task'     // 练习任务卡片
  | 'reference_change'  // 引用变更卡片
  | 'teacher_suggestion'; // Teacher 教学建议卡片（三按钮：开始练习/跳过此建议/查看详情）

// ---------- 1. manuscripts ----------
export interface Manuscript {
  id: string;
  title: string;
  description: string;
  genre: string;
  language: string;
  status: ManuscriptStatus;
  sort_order: number;
  created_at: number;
  updated_at: number;
}

// ---------- 2. chapters ----------
export interface Chapter {
  id: string;
  manuscript_id: string;
  title: string;
  content: string;
  previous_content: string | null;
  word_count: number;
  sort_order: number;
  status: ChapterStatus;
  last_diagnosed_at: number | null;
  created_at: number;
  updated_at: number;
}

// ---------- 3. sessions ----------
/**
 * session 表原始行。
 * manuscript_id / chapter_id 现为「主引用」的冗余缓存（来自 session_reference 里 is_primary=1 的那条），
 * 用于会话列表快速展示与默认上下文注入；真正的多引用关系在 session_reference 表。
 */
export interface SessionRow {
  id: string;
  title: string;
  preview: string;
  manuscript_id: string | null; // 主引用作品（冗余缓存）
  chapter_id: string | null;    // 主引用章节（冗余缓存）
  diagnosis_summary: string;    // JSON
  created_at: number;
  updated_at: number;
}

/** diagnosis_summary 反序列化后的结构（PRD 3 节） */
export interface DiagnosisSummary {
  latest_diagnosed_at: number;
  current_phase: TeachingPhase;
  total_problems: number;
  resolved_problems: number;
  top_syndromes: Array<{ syndrome_id: string; name: string; severity: Severity }>;
  /** @deprecated 审计不一致点 1.3：此字段从未被填充，实际锁定语义由 active_problem.status='active' 实现。v3 不删除以保持向后兼容，但不应再使用。 */
  locked_syndromes?: string[];
  /** 零基础学员的当前 N 阶段 */
  beginner_level?: BeginnerLevel | null;
}

// ---------- 4. messages ----------
export type MessageStatus = 'sent' | 'failed';
export interface Message {
  id: string;
  session_id: string;
  role: MessageRole;
  content: string;
  timestamp: number;
  status?: MessageStatus;
  message_type?: MessageType;  // 消息类型，默认 'chat'
}

// ---------- 5. diagnosis_results ----------
export interface Syndrome {
  syndrome_id: string;
  name: string;
  severity: Severity;
  evidence: string[];
  explanation: string;
}

export interface TeachingProgress {
  currentStage: TeachingPhase;
  resolvedIssues: number;
  totalIssues: number;
}

/** diagnosis_results 表原始行（JSON 字段为字符串） */
export interface DiagnosisRow {
  id: string;
  session_id: string;
  message_id: string;
  syndromes: string; // JSON Syndrome[]
  suggested_actions: string; // JSON string[]
  root_cause_analysis: string | null;
  next_focus: string | null;
  confidence: number;
  teaching_progress: string | null; // JSON TeachingProgress
  target_ref_type: RefType | null;  // 本次诊断针对的引用类型（M:N 下用于按章节聚合）
  target_ref_id: string | null;     // 本次诊断针对的引用 id
  timestamp: number;
  created_at: number;
  current_teaching_focus_id: string | null; // v11 新增：当前教学焦点症候 ID
  focus_reason: string | null;              // v11 新增：焦点选择理由
}

/** 诊断解析层产出、经白名单校验后的结构化结果（写库前用） */
export type TeachingMode = 'socratic' | 'mirror' | 'conflict' | 'direct';

export interface DiagnosisResult {
  session_id: string;
  message_id: string;
  syndromes: Syndrome[];
  suggested_actions: string[];
  root_cause_analysis?: string | null;
  next_focus?: string | null;
  confidence: number;
  /** FABRIC feedback_summary：方向性反馈（一句话概括改进方向，不暴露具体修改） */
  feedback_summary?: string | null;
  /** LLM 结构化输出建议的阶段，用于驱动状态机迁移（PRD 决定 3） */
  suggested_phase?: TeachingPhase;
  /**
   * LLM 结构化输出建议的零基础教学路径阶段（N0-N4）。
   * 用于驱动 beginner_level 写入（DESIGN-002 B1）。
   * 仅在 N0-N2 阶段由 AI 输出；N3+ 阶段由 P 系 suggested_phase 驱动。
   */
  suggested_beginner_level?: BeginnerLevel;
  /** AI 自述本轮使用的教学方式（用于闭环教学循环策略效果追踪） */
  teaching_mode?: TeachingMode;
  /** 跨轮次锁定的症候 ID 列表。来自上一轮诊断已锁定但未解锁的症候，用于保持诊断一致性 */
  locked_syndromes?: string[];
  /** 本次诊断针对哪个引用（哪本书/哪章）；不传则默认取会话主引用 */
  target_ref_type?: RefType;
  target_ref_id?: string;
  /** v11 新增：当前教学焦点症候 ID（来自 teaching_plan.current_teaching_focus_id） */
  current_teaching_focus_id?: string | null;
  /** v11 新增：焦点选择理由（来自 teaching_plan.focus_reason） */
  focus_reason?: string | null;
}

/** v11 新增：teaching_plan 子对象（AI 输出的教学计划结构化字段） */
export interface TeachingPlan {
  current_teaching_focus_id?: string | null;
  focus_reason?: string | null;
  next_step?: string | null;
}

// ---------- 6. teaching_state ----------
export interface TeachingState {
  id: string;
  session_id: string;
  current_phase: TeachingPhase;
  current_subphase: string | null;
  attitude_level: AttitudeLevel | null;
  /** 零基础教学路径阶段，仅当学员处于 N0-N4 时有效；N3+ 时 system 转为 P 系驱动 */
  beginner_level?: BeginnerLevel | null;
  updated_at: number;
}

// ---------- 7. active_problem ----------
export interface ActiveProblem {
  id: string;
  session_id: string;
  syndrome_id: string;
  syndrome_name: string;
  severity: Severity;
  status: ProblemStatus;
  confirmation_status: ConfirmationStatus;
  confirmed_at: number | null;
  created_at: number;
  resolved_at: number | null;
}

// ---------- 12. teacher_suggestion ----------
/** teacher_suggestion 表原始行（JSON 字段为字符串） */
export interface TeacherSuggestionRow {
  id: string;
  session_id: string;
  message_id: string;
  source: 'editor' | 'diagnosis';
  teaching_decision: 'guide' | 'train';
  target_syndrome_id: string | null;
  target_dimension: string | null;
  task_type: 'rewrite' | 'analyze' | 'compare' | 'generate';
  task_description: string;
  difficulty: 'easy' | 'medium' | 'hard';
  evaluation_criteria: string; // JSON string[]
  status: 'active' | 'resolved';
  created_at: number;
  resolved_at: number | null;
}

/** 反序列化后的 TeacherSuggestion（业务层用） */
export interface TeacherSuggestion {
  id: string;
  session_id: string;
  message_id: string;
  source: 'editor' | 'diagnosis';
  teaching_decision: 'guide' | 'train';
  target_syndrome_id: string | null;
  target_dimension: string | null;
  task_type: 'rewrite' | 'analyze' | 'compare' | 'generate';
  task_description: string;
  difficulty: 'easy' | 'medium' | 'hard';
  evaluation_criteria: string[];
  status: 'active' | 'resolved';
  created_at: number;
  resolved_at: number | null;
}

// ---------- 13. editor_observation ----------
/** editor_observation 表原始行（JSON 字段为字符串） */
export interface EditorObservationRow {
  id: string;
  session_id: string;
  message_id: string;
  possible_intent: string;
  intent_confidence: 'low' | 'moderate' | 'high';
  observations: string;        // JSON EditorObservation[]
  overall_impression: string;
  strengths: string;           // JSON string[]
  teacher_triggered: number;   // 0 或 1
  pronounced_count: number;
  against_count: number;
  target_ref_type: 'manuscript' | 'chapter' | null;
  target_ref_id: string | null;
  timestamp: number;
  created_at: number;
}

/** 反序列化后的 Editor observation 持久化记录（业务层用） */
export interface PersistedEditorObservation {
  id: string;
  session_id: string;
  message_id: string;
  possible_intent: string;
  intent_confidence: 'low' | 'moderate' | 'high';
  observations: EditorObservation[];  // 从 src/services/editor-validator 导入
  overall_impression: string;
  strengths: string[];
  teacher_triggered: boolean;
  pronounced_count: number;
  against_count: number;
  target_ref_type: 'manuscript' | 'chapter' | null;
  target_ref_id: string | null;
  timestamp: number;
  created_at: number;
}

// ---------- 8. student_model ----------
export interface StudentModelRow {
  id: string;
  session_id: string;
  attitude_preference: AttitudeLevel | null;
  teaching_history: string; // JSON
  onboarding_data: string | null; // JSON
  created_at: number;
  updated_at: number;
}

// ---------- 9. session_reference（对话 ↔ 书/章 多对多桥表，独立 ID）----------
/**
 * 承载「一个对话引用多个书/章」「一个书/章被多个对话引用」的双向 M:N 映射。
 * - 自带独立 id（不是复合主键），两侧靠它互相定位。
 * - excerpt_range 预留片段引用（P0 恒为 null，整章级）。
 * - is_primary=1 的行同步到 sessions.manuscript_id/chapter_id 冗余缓存。
 */
export interface SessionReference {
  id: string;
  session_id: string;
  ref_type: RefType;
  ref_id: string;              // manuscript.id 或 chapter.id
  is_primary: 0 | 1;
  excerpt_range: string | null; // JSON {start,end}，P0 不用
  created_at: number;
}

/** 工作区视图：对话引用的一条书/章条目（listReferencesOfSession 返回） */
export interface ReferencedItem {
  ref_id: string;
  ref_type: RefType;
  is_primary: 0 | 1;
  title: string;               // 作品标题或章节标题
  manuscript_id: string | null; // 章节引用时带上其所属作品
}

/** 反查视图：引用了某书/章的一个对话（listSessionsReferencing 返回） */
export interface ReferencingSession {
  session_id: string;
  title: string;
  preview: string;
  is_primary: 0 | 1;
  updated_at: number;
}

// ---------- 10. attached_files ----------
/** 附属文件角色标签 */
export type FileRole = 'outline' | 'material' | 'general';

export interface AttachedFile {
  id: string;
  book_id: string;
  file_name: string;
  file_role: FileRole;
  mime_type: string;
  content: string;
  byte_size: number;
  sort_order: number;
  created_at: number;
  updated_at: number;
}

// ---------- 11. character_cards ----------
/** 卡片模板类型：角色、世界观、势力、地点 */
export type CardTemplateId = 'character' | 'worldview' | 'faction' | 'location' | string;

export interface CharacterCard {
  id: string;
  book_id: string;
  template_id: CardTemplateId;
  name: string;
  sort_order: number;
  created_at: number;
  updated_at: number;
}
