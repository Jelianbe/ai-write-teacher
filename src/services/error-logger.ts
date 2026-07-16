import { Platform } from 'react-native';
import * as ErrorLogDAO from '@/db/dao/error-log-dao';
import type { ErrorLevel, ErrorCategory } from '@/db/dao/error-log-dao';

let sessionId: string | null = null;
let currentPhase: string | null = null;
let currentSubphase: string | null = null;

export function setErrorContext(ctx: {
  sessionId?: string | null;
  phase?: string | null;
  subphase?: string | null;
}) {
  if (ctx.sessionId !== undefined) sessionId = ctx.sessionId;
  if (ctx.phase !== undefined) currentPhase = ctx.phase;
  if (ctx.subphase !== undefined) currentSubphase = ctx.subphase;
}

function getDeviceInfo(): Record<string, string> {
  return {
    platform: Platform.OS,
    version: Platform.Version?.toString() ?? 'unknown',
  };
}

function buildContext(extra?: Record<string, unknown>): Record<string, unknown> {
  return {
    sessionId,
    phase: currentPhase,
    subphase: currentSubphase,
    ...extra,
  };
}

export async function logError(
  message: string,
  options: {
    category?: ErrorCategory;
    stack?: string;
    context?: Record<string, unknown>;
    level?: ErrorLevel;
  } = {}
): Promise<string> {
  const { category = 'general', stack, context, level = 'error' } = options;

  try {
    const id = await ErrorLogDAO.insertErrorLog({
      level,
      category,
      message,
      stack: stack ?? null,
      context: buildContext(context),
      device_info: getDeviceInfo(),
    });

    // 开发环境也输出到控制台
    if (__DEV__) {
      console.error(`[ErrorLogger:${level}] ${message}`, { category, context, stack });
    }

    return id;
  } catch (dbError) {
    // 如果连数据库都写失败，至少输出到控制台
    console.error('[ErrorLogger] Failed to persist error:', dbError);
    console.error('[ErrorLogger] Original error:', message, stack);
    return '';
  }
}

export async function logWarn(
  message: string,
  options: {
    category?: ErrorCategory;
    context?: Record<string, unknown>;
  } = {}
): Promise<string> {
  return logError(message, { ...options, level: 'warn' });
}

export async function logInfo(
  message: string,
  options: {
    category?: ErrorCategory;
    context?: Record<string, unknown>;
  } = {}
): Promise<string> {
  return logError(message, { ...options, level: 'info' });
}

export async function logAPIError(
  endpoint: string,
  error: unknown,
  extra?: Record<string, unknown>
): Promise<string> {
  const message = error instanceof Error ? error.message : String(error);
  const stack = error instanceof Error ? error.stack : undefined;
  return logError(message, {
    category: 'api',
    stack,
    context: { endpoint, ...extra },
  });
}

export async function logDBError(
  operation: string,
  error: unknown,
  extra?: Record<string, unknown>
): Promise<string> {
  const message = error instanceof Error ? error.message : String(error);
  const stack = error instanceof Error ? error.stack : undefined;
  return logError(message, {
    category: 'database',
    stack,
    context: { operation, ...extra },
  });
}

export async function logRenderError(
  component: string,
  error: Error,
  extra?: Record<string, unknown>
): Promise<string> {
  return logError(error.message, {
    category: 'render',
    stack: error.stack,
    context: { component, ...extra },
  });
}

export async function logSkillError(
  skillId: string,
  error: unknown,
  extra?: Record<string, unknown>
): Promise<string> {
  const message = error instanceof Error ? error.message : String(error);
  const stack = error instanceof Error ? error.stack : undefined;
  return logError(message, {
    category: 'skill',
    stack,
    context: { skillId, ...extra },
  });
}

export async function logValidationError(
  rule: string,
  details: string,
  extra?: Record<string, unknown>
): Promise<string> {
  return logError(details, {
    category: 'validation',
    context: { rule, ...extra },
  });
}

// 全局错误处理器
export function setupGlobalErrorHandlers(): void {
  // 处理未捕获的Promise rejections
  const originalHandler = ErrorUtils.getGlobalHandler?.();

  ErrorUtils.setGlobalHandler?.((error: Error, isFatal?: boolean) => {
    logError(error.message, {
      level: isFatal ? 'fatal' : 'error',
      category: 'general',
      stack: error.stack,
      context: { isFatal, source: 'globalHandler' },
    });

    if (originalHandler) {
      originalHandler(error, isFatal);
    }
  });

  // 处理未处理的Promise rejections
  // @ts-expect-error - RN global handler
  const originalPromiseRejectionTracker = global.__unhandledPromiseRejectionTracker;
  // @ts-expect-error - RN global property
  global.__unhandledPromiseRejectionTracker = (id: string, error: Error) => {
    logError(error?.message ?? 'Unhandled Promise Rejection', {
      category: 'general',
      stack: error?.stack,
      context: { rejectionId: id, source: 'unhandledPromiseRejection' },
    });

    if (originalPromiseRejectionTracker) {
      originalPromiseRejectionTracker(id, error);
    }
  };
}

// 导出DAO查询函数方便外部使用
export { queryErrorLogs, getErrorLogStats, deleteOldErrorLogs, clearAllErrorLogs } from '@/db/dao/error-log-dao';
export type { ErrorLogEntry, ErrorLogQuery } from '@/db/dao/error-log-dao';
