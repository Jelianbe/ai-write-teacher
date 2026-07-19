/**
 * P3-2 诊断确认状态机
 *
 * 将 diagnosis-confirmation skill 中的确认流程从 LLM prompt 迁移到代码。
 * LLM 保留自然语言沟通能力，状态迁移和响应分类由本模块完成。
 *
 * 状态模型：
 *   unconfirmed → awaiting → confirmed / tentative / contested → revised / rejected
 *
 * 使用方式：
 *   1. chat-service 在发送 system prompt 前获取当前确认状态
 *   2. LLM 回复后，chat-service 调用 classifyResponse() 分类学员回应
 *   3. 调用 transition() 更新状态，获取下一步指引
 */

import type { Severity } from '../types/db';
import { DIAGNOSIS_LIMITS } from '@/config/shared-constants';

// ─── 类型 ────────────────────────────────────────────────────

export type ConfirmationStatus =
  | 'unconfirmed'   // 刚识别，未向学员展示
  | 'awaiting'      // 已展示，等待学员回应
  | 'confirmed'     // 学员明确同意
  | 'tentative'     // 学员部分同意
  | 'contested'     // 学员质疑
  | 'revised'       // 重新评估后修正
  | 'rejected';     // 学员明确否定

export type StudentResponse =
  | 'agree'           // "对""是的""你说得对"
  | 'partial_agree'   // "有一点但..."
  | 'dispute'         // "我不觉得""我觉得不是这样"
  | 'skip'            // 转移话题/沉默/说"继续"
  | 'reject';         // "不对""完全不是"

export interface ConfirmationEntry {
  syndromeId: string;
  syndromeName: string;
  severity: Severity;
  status: ConfirmationStatus;
  /** 被 reject 的次数 (同一轮对话) */
  rejectCount: number;
  /** 是否在本轮再次确认过 */
  isReconfirmed: boolean;
}

export interface TransitionResult {
  newStatus: ConfirmationStatus;
  /** 调整后的 severity (tentative 时降一档) */
  adjustedSeverity: Severity;
  /** 是否可以进入训练 */
  canStartTraining: boolean;
  /** 需要执行的下一步 */
  nextAction: 'confirm_phrase' | 'start_training' | 'lower_severity_train' | 're_evaluate' | 'skip_training' | 'collect_info';
  /** 给 LLM 的上下文提示 */
  llmContext: string;
}

// ─── 关键词分类 ──────────────────────────────────────────────

/** 学员确认信号关键词 */
const RESPONSE_PATTERNS: Record<StudentResponse, string[]> = {
  agree: [
    '对', '是的', '你说得对', '没错', '确实', '就是这样', '认同', '同意',
    '是这样的', '我也觉得', '你说的没错', '嗯嗯', '没错的', '正确', '有道理',
    '我觉得对', '我觉得是', '我觉得是的',
  ],
  partial_agree: [
    '有一点', '但是', '不过', '我觉得原因不是', '不完全是', '部分对',
    '可能不止', '有点道理但', '有道理不过', '虽然…但是', '对是对话',
    '部分认同', '不太完全是',
  ],
  dispute: [
    '我不觉得', '我觉得不是', '不一定', '你再看看', '是这个原因吗',
    '真的是这样吗', '你再想想', '不对吧', '也许是', '我觉得可能是',
    '会不会是', '我感觉不是', '不认同', '我不同意你的观点',
    '有没有可能是', '你说的可能有道理，但我感觉', '我理解你的意思，但',
  ],
  skip: [
    '继续', '然后呢', '下一步', '换一个', '再看看别的', '先不管',
    '以后再看', '再说吧', '好的', '知道了', 'ok', '嗯',
    '先放放', '跳过', '我看别的',
  ],
  reject: [
    '不对', '完全不是', '不是这个', '不是这样的', '搞错了',
    '错了吧', '你没懂', '不', '不是',
  ],
};

/**
 * 基于关键词匹配分类学员对诊断的回应。
 * 优先匹配否定/质疑 → 部分同意 → 跳过 → 同意 (最宽泛)
 */
export function classifyResponse(message: string): StudentResponse {
  const content = message.trim().toLowerCase();

  // 1. 先检查 reject (最明确的否定)
  for (const kw of RESPONSE_PATTERNS.reject) {
    if (content.includes(kw)) return 'reject';
  }

  // 2. dispute (质疑但留有余地)
  for (const kw of RESPONSE_PATTERNS.dispute) {
    if (content.includes(kw)) return 'dispute';
  }

  // 3. partial_agree (部分同意但带转折)
  for (const kw of RESPONSE_PATTERNS.partial_agree) {
    if (content.includes(kw)) return 'partial_agree';
  }

  // 4. skip (转移话题/简短应付)
  for (const kw of RESPONSE_PATTERNS.skip) {
    if (content.includes(kw)) return 'skip';
  }

  // 5. agree (最宽泛 — 只要没有上面的否定信号就默认同意)
  for (const kw of RESPONSE_PATTERNS.agree) {
    if (content.includes(kw)) return 'agree';
  }

  // 默认: 没有明确信号 → skip
  return 'skip';
}

// ─── 状态迁移 ────────────────────────────────────────────────

/**
 * 根据学员回应执行确认状态迁移。
 */
export function transition(
  entry: ConfirmationEntry,
  response: StudentResponse,
): TransitionResult {
  const { syndromeId, severity, status, rejectCount } = entry;

  switch (response) {
    case 'agree': {
      // 质 → 确认
      if (status === 'contested') {
        // 学员质疑后再评估，追加证据后学员同意
        return {
          newStatus: 'confirmed',
          adjustedSeverity: severity,
          canStartTraining: true,
          nextAction: 'start_training',
          llmContext: `[确认引擎] ${syndromeId}: contested→confirmed。学员在追加证据后认可了诊断。进入训练。`,
        };
      }
      return {
        newStatus: 'confirmed',
        adjustedSeverity: severity,
        canStartTraining: true,
        nextAction: 'start_training',
        llmContext: `[确认引擎] ${syndromeId}: awaiting→confirmed。学员认可诊断。进入训练。`,
      };
    }

    case 'partial_agree': {
      // tentative: 降低 severity 后进入训练
      const adjustedSeverity = severity === 'L3' ? 'L2' : severity === 'L2' ? 'L1' : 'L1';
      return {
        newStatus: 'tentative',
        adjustedSeverity,
        canStartTraining: true,
        nextAction: 'lower_severity_train',
        llmContext: `[确认引擎] ${syndromeId}: awaiting→tentative，severity ${severity}→${adjustedSeverity}。降低力度训练。可以告诉学员"我们先试试看这个方向——你觉得不对随时停下。"`,
      };
    }

    case 'dispute': {
      return {
        newStatus: 'contested',
        adjustedSeverity: severity,
        canStartTraining: false,
        nextAction: 're_evaluate',
        llmContext: `[确认引擎] ${syndromeId}: awaiting→contested。让学员先说自己的理解，AI 再重新审视原文。追加证据或修正诊断。`,
      };
    }

    case 'skip': {
      return {
        newStatus: 'unconfirmed',
        adjustedSeverity: severity,
        canStartTraining: false,
        nextAction: 'skip_training',
        llmContext: `[确认引擎] ${syndromeId}: awaiting→unconfirmed。学员没有回应诊断确认。本轮不做训练。留到下次。`,
      };
    }

    case 'reject': {
      const newRejectCount = rejectCount + 1;
      const isDoubleReject = newRejectCount >= DIAGNOSIS_LIMITS.DOUBLE_REJECT_THRESHOLD;

      return {
        newStatus: 'rejected',
        adjustedSeverity: severity,
        canStartTraining: false,
        nextAction: 'collect_info',
        llmContext: isDoubleReject
          ? `[确认引擎] ${syndromeId}: awaiting→rejected（第${newRejectCount}次）。该症候本轮不再提及。自然语言："好的。我的判断可能有偏差。" - 先收集学员的解释，不做争辩。`
          : `[确认引擎] ${syndromeId}: awaiting→rejected。先收集学员解释。如果同一轮再次 reject，该症候本轮不再提及。`,
      };
    }
  }
}

// ─── 降级 severity ───────────────────────────────────────────

export function downgradeSeverity(s: Severity): Severity {
  if (s === 'L3') return 'L2';
  if (s === 'L2') return 'L1';
  return 'L1';
}

// ─── 确认话术生成 ────────────────────────────────────────────

/**
 * 根据状态生成诊断确认的提问话术 (供 LLM 参考)。
 * chat-service 可以将此结果注入 system prompt 作为话术要求。
 */
export function getConfirmationPhrase(status: ConfirmationStatus, level: string): string {
  switch (status) {
    case 'unconfirmed':
      return `[确认话术] 本次诊断后必须追加确认提问。以自然语言总结诊断，然后问："你觉得我刚才说的这个问题，你认同吗？有没有什么地方和你想的不一样？"`;
    case 'awaiting':
    case 'contested':
      return `[确认话术] 等待学员回应。学员说"对/是的"→确认进入训练。学员质疑→启动再评估。学员沉默→本轮不做训练。`;
    case 'confirmed':
      return `[确认话术] 已确认。自然进入训练："好的，那我们来针对这个问题做一个练习——很快，三五句话的事。"`;
    case 'tentative':
      return `[确认话术] 部分同意。降低强度："你说的对，原因可能确实不止这一个。我们先试试看这个方向的练习——你觉得不对随时停下。"`;
    case 'rejected':
      return `[确认话术] 已否定。先收集学员解释。${level === 'N2' ? '学员尚在从零构建阶段，不做诊断确认流程。' : ''}`;
    case 'revised':
      return `[确认话术] 已修正诊断。再次确认："我刚才重新看了一下，我觉得你说得有道理——修正后的诊断是：[修正后的结论]。你觉得这个说法更接近你的感觉吗？"`;
    default:
      return '';
  }
}

// ─── 创建确认条目 ────────────────────────────────────────────

export function createConfirmationEntry(
  syndromeId: string,
  syndromeName: string,
  severity: Severity,
): ConfirmationEntry {
  return {
    syndromeId,
    syndromeName,
    severity,
    status: 'unconfirmed',
    rejectCount: 0,
    isReconfirmed: false,
  };
}

/**
 * 批量创建确认条目（从活跃症候列表）。
 */
export function createConfirmationEntries(
  syndromes: Array<{ syndromeId: string; syndromeName: string; severity: Severity }>,
): ConfirmationEntry[] {
  return syndromes.map(s => createConfirmationEntry(s.syndromeId, s.syndromeName, s.severity));
}
