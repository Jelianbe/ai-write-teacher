import {
  commitDiagnosis,
  getAllDiagnoses,
  confirmDiagnosis as daoConfirmDiagnosis,
  disputeDiagnosis as daoDisputeDiagnosis,
} from '../db/dao/diagnosis-dao';
import { appendTeachingHistory } from '../db/dao/student-model-dao';
import { buildStudentContext } from './student-profile';
import { processNewDiagnosis } from './syndrome-scheduler';
import { autoCheckAndUnlock } from './diagnosis-lock';
import type { DiagnosisResult, Severity } from '../types/db';
import type { TeachingState } from '../types/profile';
import { DIAGNOSIS_LIMITS } from '@/config/shared-constants';

export async function confirmDiagnosis(
  sessionId: string,
  syndromeId: string,
  syndromeName: string,
  severity: Severity,
  level: 'confirmed' | 'partial' = 'confirmed',
): Promise<void> {
  await daoConfirmDiagnosis(sessionId, syndromeId, syndromeName, severity);
  if (level === 'partial') {
    await appendTeachingHistory(sessionId, {
      type: 'confirmation',
      syndromes: [syndromeId],
      syndromeName,
      severity,
      action: 'partial_confirmed',
      timestamp: Math.floor(Date.now() / 1000),
      sessionId,
    });
  }
}

export async function disputeDiagnosis(
  sessionId: string,
  syndromeId: string,
  syndromeName: string,
): Promise<void> {
  await daoDisputeDiagnosis(sessionId, syndromeId, syndromeName);
}

export async function loadSyndromeTeachingStates(
  sessionId: string,
): Promise<Record<string, TeachingState>> {
  const { profile } = await buildStudentContext(sessionId);
  const result: Record<string, TeachingState> = {};
  for (const [id, agg] of Object.entries(profile.syndromeProfile)) {
    result[id] = agg.teachingState;
  }
  return result;
}

async function calculateEffectiveness(diagnosis: Omit<DiagnosisResult, 'session_id' | 'message_id'>): Promise<'improved' | 'no_change' | 'worsened' | undefined> {
  if (diagnosis.syndromes.length === 0) return undefined;

  const order: Record<string, number> = { L1: 1, L2: 2, L3: 3 };
  let effectiveness: 'improved' | 'no_change' | 'worsened' | undefined;

  const pastEntries = await getAllDiagnoses();
  const syndromeIds = diagnosis.syndromes.map(s => s.syndrome_id);

  for (const sid of syndromeIds) {
    const sameSyndrome = pastEntries
      .filter(e => e.syndromeId === sid)
      .sort((a, b) => b.timestamp - a.timestamp);
    if (sameSyndrome.length >= DIAGNOSIS_LIMITS.REPEAT_SYNDROME_THRESHOLD) {
      const prev = sameSyndrome[1].severity;
      const curr = sameSyndrome[0].severity;
      if (order[curr] < order[prev]) { effectiveness = 'improved'; break; }
      if (order[curr] > order[prev]) { effectiveness = 'worsened'; break; }
    }
  }

  return effectiveness;
}

export async function commitDiagnosisWithHistory(
  diagnosis: Omit<DiagnosisResult, 'session_id' | 'message_id'>,
  sessionId: string,
  messageId: string,
): Promise<void> {
  try {
    await commitDiagnosis({
      ...diagnosis,
      session_id: sessionId,
      message_id: messageId,
    });
    if (__DEV__) {
      console.log(
        '[commitDiagnosis] 诊断已写入',
        diagnosis.syndromes.length,
        '条症候',
      );
    }

    const maxSeverity = diagnosis.syndromes.reduce<Severity>((max, s) => {
      const order: Record<string, number> = { L1: 1, L2: 2, L3: 3 };
      return order[s.severity] > order[max] ? s.severity : max;
    }, 'L1' as Severity);

    const effectiveness = await calculateEffectiveness(diagnosis);

    try {
      const historyRecord: Record<string, unknown> = {
        type: 'diagnosis',
        syndromes: diagnosis.syndromes.map(s => s.syndrome_id),
        maxSeverity,
        timestamp: Math.floor(Date.now() / 1000),
        sessionId,
      };
      if (diagnosis.teaching_mode) {
        historyRecord.teaching_mode = diagnosis.teaching_mode;
      } else {
        historyRecord.teaching_mode = 'socratic';
      }
      if (effectiveness) {
        historyRecord.effectiveness = effectiveness;
      }
      await appendTeachingHistory(sessionId, historyRecord);
      if (__DEV__) {
        console.log('[TeachingHistory] 教学历史已写入',
          diagnosis.teaching_mode ? `模式:${diagnosis.teaching_mode}` : '',
          effectiveness ? `效果:${effectiveness}` : '',
        );
      }
    } catch (e) {
      if (__DEV__) console.warn('[TeachingHistory] 写入失败', e);
    }

    try {
      await processNewDiagnosis(
        diagnosis.syndromes.map(s => ({ syndromeId: s.syndrome_id, severity: s.severity }))
      );
      if (__DEV__) {
        console.log('[FSRS] 卡片状态已更新');
      }
    } catch (e) {
      if (__DEV__) console.warn('[FSRS] 卡片更新失败', e);
    }

    // CAL-5: 诊断提交后自动检测应解锁的症候
    try {
      const unlocked = await autoCheckAndUnlock(sessionId);
      if (unlocked.length > 0 && __DEV__) {
        console.log('[DiagnosisLock] 自动解锁症候', unlocked.length, '个:', unlocked.join(', '));
      }
    } catch (e) {
      if (__DEV__) console.warn('[DiagnosisLock] 自动解锁检测失败', e);
    }
  } catch (e) {
    if (__DEV__) console.warn('[commitDiagnosis] 诊断写入失败', e);
  }
}
