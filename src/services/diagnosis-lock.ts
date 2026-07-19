/**
 * ★ Wave 6 重构后的 thin re-export 适配器
 *
 * 原文件的全部逻辑已迁移到 ./diagnosis-service.ts，本文件仅做向后兼容的 re-export。
 *
 * 迁移原因（详见 AGENTS.md "单一 Owner 原则"）：
 * - 诊断状态的写入入口必须收敛到 diagnosis-service.ts，再统一落到 diagnosis-dao.resolveSyndromesBatch
 * - 原 diagnosis-lock.ts 直接写 SQL 导致 resolved_at 字段 dual truth source
 *
 * 后续若发现新的调用方，请直接 import from './diagnosis-service'，不要再扩展本文件。
 */

export {
  validateLockPrecondition,
  shouldUnlockSyndrome,
  computeDriftMetrics,
  formatDriftMetrics,
  unlockSyndromes,
  autoCheckAndUnlock,
} from './diagnosis-service';

export type {
  LockPrecondition,
  UnlockTrigger,
  DriftMetrics,
} from './diagnosis-service';
