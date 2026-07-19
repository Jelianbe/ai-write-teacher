/**
 * 教学阶段统一常量配置
 * 所有阶段相关的标签、描述、鼓励语均从此文件引用，禁止在组件内硬编码。
 */
import type { TeachingPhase } from '@/types/db';

/** 阶段中文标签映射（与 ChatSessionCard / ProgressCard / PhaseUpgradeCard 统一） */
export const PHASE_LABELS: Record<TeachingPhase, string> = {
  P0_ENGAGE: '建立投入',
  P1_WORLD: '暴露问题',
  P2_PRACTICE_LOOP: '训练循环',
  P3_TRAINING: '深度训练',
  P4_REVIEW: '复盘阶段',
};

/** 阶段升级时展示的完整阶段名 */
export const PHASE_UPGRADE_LABELS: Record<TeachingPhase, string> = {
  P0_ENGAGE: '启程阶段',
  P1_WORLD: '世界观阶段',
  P2_PRACTICE_LOOP: '练习循环阶段',
  P3_TRAINING: '训练阶段',
  P4_REVIEW: '复盘阶段',
};

/** 阶段升级解锁功能描述 */
const PHASE_UNLOCK_DESCRIPTIONS: Record<string, string> = {
  P1_WORLD: '解锁：世界观构建与场景描写训练',
  P2_PRACTICE_LOOP: '解锁：系统化写作练习循环',
  P3_TRAINING: '解锁：针对性强化训练模块',
  P4_REVIEW: '解锁：写作能力复盘与总结',
};

/** 阶段升级鼓励语 */
const PHASE_ENCOURAGE_TEXTS: Record<string, string> = {
  P1_WORLD: '你的写作之旅迈出了第一步！',
  P2_PRACTICE_LOOP: '持续练习是进步的阶梯！',
  P3_TRAINING: '专注训练，突破瓶颈！',
  P4_REVIEW: '复盘总结，巩固成果！',
};

export function getPhaseUnlockDescription(phase: TeachingPhase): string {
  return PHASE_UNLOCK_DESCRIPTIONS[phase] ?? '解锁：更多学习功能';
}

export function getPhaseEncourageText(phase: TeachingPhase): string {
  return PHASE_ENCOURAGE_TEXTS[phase] ?? '继续加油！';
}

/** 默认升级阶段标签（未知阶段 fallback） */
export const PHASE_DEFAULT_LABEL = '新阶段';
