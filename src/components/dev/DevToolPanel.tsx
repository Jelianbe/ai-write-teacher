import { useState, useEffect, useCallback, type ReactNode } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Icon } from '@/components/shared/Icon';
import { useModalStore } from '@/store/modal-store';
import { useChatStore } from '@/store/chat-store';
import { usePracticeStore } from '@/store/practice-store';
import { createManuscript, createChapter } from '@/db/dao/basic-dao';
import {
  countObservations,
  countTriggeredObservations,
  getRecentObservations,
} from '@/db/dao/editor-observation-dao';
import {
  insertPhaseUpgradeCard,
  insertPartialAgreementCard,
  insertPhaseSummaryCard,
  insertDiagnosisFailedCard,
} from '@/services/message-card-service';
import type { SyndromeTracked } from '@/services/syndrome-tracker.service';
import type { SyndromeEvaluationDetail, EvaluationTrend } from '@/types/display';
import type { PersistedEditorObservation } from '@/types/db';

export default function DevToolPanel() {
  const router = useRouter();
  const [showModalLab, setShowModalLab] = useState(false);
  const [showDataLab, setShowDataLab] = useState(false);
  const [showObsAudit, setShowObsAudit] = useState(false);
  const [obsStats, setObsStats] = useState<{ total: number; triggered: number } | null>(null);
  const [recentObs, setRecentObs] = useState<PersistedEditorObservation[]>([]);
  const [obsLoading, setObsLoading] = useState(false);
  const [obsError, setObsError] = useState<string | null>(null);
  const [injectStatus, setInjectStatus] = useState<ReactNode>('');

  const currentSessionId = useChatStore((s) => s.currentSessionId);
  const setSubphase = useChatStore((s) => s.setSubphase);

  const {
    debugTriggerSyndromeDetail,
    openStudentProfile,
    requestAbandonPractice,
  } = useModalStore();

  const {
    debugInjectPractice,
  } = usePracticeStore();

  const triggerPhaseUpgrade = async () => {
    if (!currentSessionId) return;
    await insertPhaseUpgradeCard(currentSessionId, { from: 'P0_ENGAGE', to: 'P1_WORLD' });
    router.push('/chat');
  };

  const triggerPartialAgreement = async () => {
    if (!currentSessionId) return;
    await insertPartialAgreementCard(currentSessionId, 'syn-test-001', '视角跳跃症', 'L2');
    router.push('/chat');
  };

  const triggerPhaseSummary = async () => {
    if (!currentSessionId) return;
    const syndromeChanges: SyndromeEvaluationDetail[] = [
      { syndromeId: 'syn-001', syndromeName: '视角跳跃症', trend: 'improving' as EvaluationTrend, previousSeverity: 'L3', currentSeverity: 'L1', teachingState: 'identified', passCount: 5, totalCount: 8 },
      { syndromeId: 'syn-002', syndromeName: '对话空洞症', trend: 'stable' as EvaluationTrend, previousSeverity: 'L2', currentSeverity: 'L2', teachingState: 'in_progress', passCount: 3, totalCount: 6 },
      { syndromeId: 'syn-003', syndromeName: '节奏失衡症', trend: 'worsening' as EvaluationTrend, previousSeverity: 'L1', currentSeverity: 'L2', teachingState: 'consolidating', passCount: 2, totalCount: 7 },
    ];
    await insertPhaseSummaryCard(currentSessionId, {
      result: 'passed',
      resolvedSyndromeCount: 3,
      trainingCount: 8,
      trend: 'improving',
      syndromeChanges,
    });
    router.push('/chat');
  };

  const triggerSyndromeDetail = () => {
    const now = Date.now();
    const mockSyndrome: SyndromeTracked = {
      syndrome_id: 'syn-test-001',
      name: '视角跳跃症',
      currentSeverity: 'L2',
      trend: 'improving',
      occurrenceCount: 5,
      firstSeen: now - 7 * 24 * 60 * 60 * 1000,
      lastSeen: now - 24 * 60 * 60 * 1000,
      recentPoints: [
        { timestamp: now - 7 * 24 * 60 * 60 * 1000, severity: 'L3', diagnosisId: 'diag-001' },
        { timestamp: now - 5 * 24 * 60 * 60 * 1000, severity: 'L3', diagnosisId: 'diag-002' },
        { timestamp: now - 3 * 24 * 60 * 60 * 1000, severity: 'L2', diagnosisId: 'diag-003' },
        { timestamp: now - 24 * 60 * 60 * 1000, severity: 'L2', diagnosisId: 'diag-004' },
      ],
    };
    debugTriggerSyndromeDetail(mockSyndrome);
  };

  const triggerDiagnosisFailed = async () => {
    if (!currentSessionId) return;
    await insertDiagnosisFailedCard(currentSessionId, 1);
    router.push('/chat');
  };

  const triggerStudentProfile = () => {
    openStudentProfile();
  };

  const triggerPracticeTask = async () => {
    await debugInjectPractice({
      syndromeId: 'syn-test-001',
      syndromeName: '视角跳跃症',
      severity: 'L2',
      taskDescription: '请写一段场景描写，要求严格保持单一视角，从主角的感官出发描述环境。',
      taskGoal: '练习在 300 字内保持单一视角一致性',
    });
    await setSubphase('PRACTICE');
    router.push('/chat');
  };

  const triggerAbandonPractice = async () => {
    await debugInjectPractice({
      syndromeId: 'syn-test-002',
      syndromeName: '对话空洞症',
      severity: 'L1',
      taskDescription: '写一段两个人的对话，通过对话展现人物性格。',
      taskGoal: '练习用对话塑造人物',
    });
    requestAbandonPractice();
    router.push('/chat');
  };

  const SAMPLE_NOVEL = `第一章 雨夜相遇

雨声敲打着咖啡馆的玻璃窗，林晚坐在靠窗的位置，手指无意识地摩挲着咖啡杯的边缘。她已经在这里等了将近一个小时，杯中的拿铁早就凉透了。

"请问，这里有人吗？"

一个低沉的男声从头顶传来。林晚抬起头，撞进一双深邃的眼睛里。男人穿着一件深灰色的风衣，雨水沿着发梢滴落，在领口留下深色的痕迹。

"没、没有人。"她慌忙挪了挪桌上的书，腾出位置。

男人道了声谢，坐了下来。他点了一杯美式，然后从包里拿出一本旧书——《百年孤独》。林晚注意到那本书的扉页上写着一行字，字迹刚劲有力。

雨越下越大，噼里啪啦地砸在屋顶上。街上的行人匆匆而过，没有人愿意在这样的雨夜多停留一秒。

"你也喜欢马尔克斯？"男人忽然开口，目光落在林晚摊开的书上。

林晚愣了一下，才反应过来他在和自己说话。"啊……是的，我很喜欢他的叙事方式。"

"魔幻现实主义最迷人的地方在于，"男人微微扬起嘴角，"它让你相信，那些不可思议的事情，也许真的发生过。"

那是他们的第一次对话。林晚后来无数次想起那个雨夜，想起咖啡的香气，想起雨声，想起那双深邃的眼睛。她从来没有想过，一次偶然的相遇，会改变两个人的命运。

第二章 旧友重逢

一周后，林晚在公司的电梯里再次遇到了那个男人。

"林晚？"男人有些惊讶地看着她，"真的是你？"

"你是……"林晚仔细打量着他，忽然睁大了眼睛，"陈言？！"

"你居然还记得我。"陈言笑了，眼角的细纹舒展开来，"高中毕业之后就没见过了，有十年了吧？"

"十一年。"林晚纠正道，心里有些感慨。时间过得真快，当年那个坐在她后座、总是借她橡皮的男生，如今已经长成了风度翩翩的成年人。

电梯里只有他们两个人，金属内壁映出两张既熟悉又陌生的脸。楼层数字一个一个地跳，林晚忽然觉得电梯的速度太慢了。

"你在这栋楼上班？"陈言打破了沉默。

"嗯，在 12 层，做设计。"林晚捋了捋耳边的碎发，"你呢？"

"我刚跳槽过来，在 18 层，产品经理。"陈言说，"说起来，我们还算是半个同行。"

电梯"叮"的一声到了 12 层。林晚跨出电梯，转过身对他说："那……有空一起吃午饭？"

"好啊。"陈言倚在电梯门边，笑容明亮，"我请客，就当庆祝旧友重逢。"

电梯门缓缓合上，林晚站在原地，心跳有些快。她摸了摸自己的脸，居然有点烫。`;

  const loadObsAudit = useCallback(async () => {
    if (!currentSessionId) {
      setObsError('无当前会话');
      return;
    }
    setObsLoading(true);
    setObsError(null);
    try {
      const [total, triggered, recent] = await Promise.all([
        countObservations(currentSessionId),
        countTriggeredObservations(currentSessionId),
        getRecentObservations(currentSessionId, 5),
      ]);
      setObsStats({ total, triggered });
      setRecentObs(recent);
    } catch (e) {
      setObsError(e instanceof Error ? e.message : String(e));
    } finally {
      setObsLoading(false);
    }
  }, [currentSessionId]);

  const refreshObsAudit = async () => {
    await loadObsAudit();
  };

  useEffect(() => {
    if (showObsAudit && obsStats === null && !obsLoading) {
      loadObsAudit();
    }
  }, [showObsAudit, obsStats, obsLoading, loadObsAudit]);

  const injectTestNovel = async () => {
    try {
      setInjectStatus('正在创建作品...');
      const manuscriptId = await createManuscript({
        title: '雨夜重逢',
        genre: '都市言情',
        description: '一个关于重逢与治愈的故事',
      });

      setInjectStatus('正在创建第一章...');
      const chapter1Content = SAMPLE_NOVEL.split('第二章 ')[0].trim();
      await createChapter(manuscriptId, '第一章 雨夜相遇', chapter1Content, 1);

      setInjectStatus('正在创建第二章...');
      const chapter2Content = '第二章 ' + SAMPLE_NOVEL.split('第二章 ')[1].trim();
      await createChapter(manuscriptId, '第二章 旧友重逢', chapter2Content, 2);

      setInjectStatus(
        <>
          <Icon name="checkmark-circle" size={13} color="#16a34a" /> 注入完成！作品：雨夜重逢（2 章）
        </>,
      );
      
      setTimeout(() => setInjectStatus(''), 5000);
    } catch (e) {
      setInjectStatus(
        <>
          <Icon name="close-circle" size={13} color="#dc2626" /> 注入失败：{e instanceof Error ? e.message : String(e)}
        </>,
      );
    }
  };

  return (
    <>
      {/* 弹窗测试实验室 */}
      <TouchableOpacity accessibilityRole="button" 
        style={styles.devSectionToggle} 
        onPress={() => setShowModalLab(!showModalLab)}
      >
        <Text style={styles.devSectionTitle}>
          {showModalLab ? '▼ ' : '▶ '}弹窗测试实验室
        </Text>
      </TouchableOpacity>

      {showModalLab && (
        <View style={styles.devSection}>
          <Text style={styles.labHint}>点击按钮直接触发对应弹窗，验证 UI 与交互</Text>

          <View style={styles.modalGrid}>
            <TouchableOpacity accessibilityRole="button" style={styles.modalBtn} onPress={triggerPhaseUpgrade}>
              <Icon name="rocket" size={20} color="#374151" />
              <Text style={styles.modalBtnText}>阶段升级</Text>
            </TouchableOpacity>

            <TouchableOpacity accessibilityRole="button" style={styles.modalBtn} onPress={triggerPartialAgreement}>
              <Icon name="chatbubble" size={20} color="#374151" />
              <Text style={styles.modalBtnText}>部分认同</Text>
            </TouchableOpacity>

            <TouchableOpacity accessibilityRole="button" style={styles.modalBtn} onPress={triggerPhaseSummary}>
              <Icon name="bar-chart" size={20} color="#374151" />
              <Text style={styles.modalBtnText}>阶段总结</Text>
            </TouchableOpacity>

            <TouchableOpacity accessibilityRole="button" style={styles.modalBtn} onPress={triggerSyndromeDetail}>
              <Icon name="search" size={20} color="#374151" />
              <Text style={styles.modalBtnText}>症候详情</Text>
            </TouchableOpacity>

            <TouchableOpacity accessibilityRole="button" style={styles.modalBtn} onPress={triggerDiagnosisFailed}>
              <Icon name="warning" size={20} color="#374151" />
              <Text style={styles.modalBtnText}>诊断失败</Text>
            </TouchableOpacity>

            <TouchableOpacity accessibilityRole="button" style={styles.modalBtn} onPress={triggerStudentProfile}>
              <Icon name="person" size={20} color="#374151" />
              <Text style={styles.modalBtnText}>学员画像</Text>
            </TouchableOpacity>

            <TouchableOpacity accessibilityRole="button" style={styles.modalBtn} onPress={triggerPracticeTask}>
              <Icon name="pencil" size={20} color="#374151" />
              <Text style={styles.modalBtnText}>练习任务</Text>
            </TouchableOpacity>

            <TouchableOpacity accessibilityRole="button" style={styles.modalBtn} onPress={triggerAbandonPractice}>
              <Icon name="log-out" size={20} color="#374151" />
              <Text style={styles.modalBtnText}>放弃练习</Text>
            </TouchableOpacity>
          </View>

          <Text style={styles.labNote}>
            💡 触发后会自动跳转到对话页（部分弹窗需在对话页中展示）
          </Text>
        </View>
      )}

      {/* 测试数据注入 */}
      <TouchableOpacity accessibilityRole="button"
        style={styles.devSectionToggle}
        onPress={() => setShowDataLab(!showDataLab)}
      >
        <Text style={styles.devSectionTitle}>
          {showDataLab ? '▼ ' : '▶ '}测试数据注入
        </Text>
      </TouchableOpacity>

      {showDataLab && (
        <View style={styles.devSection}>
          <Text style={styles.labHint}>快速注入测试数据，用于功能链路验证</Text>

          <TouchableOpacity accessibilityRole="button" style={styles.injectBtn} onPress={injectTestNovel}>
            <Icon name="book" size={28} color="#4338ca" />
            <View style={styles.injectBtnContent}>
              <Text style={styles.injectBtnTitle}>注入虚构小说</Text>
              <Text style={styles.injectBtnDesc}>《雨夜重逢》- 都市言情，2 章约 2500 字</Text>
            </View>
          </TouchableOpacity>

          {injectStatus ? (
            <View style={styles.injectStatusBox}>
              <Text style={styles.injectStatusText}>{injectStatus}</Text>
            </View>
          ) : null}
        </View>
      )}

      {/* Editor Observation 审计 */}
      <TouchableOpacity accessibilityRole="button"
        style={styles.devSectionToggle}
        onPress={() => setShowObsAudit(!showObsAudit)}
      >
        <Text style={styles.devSectionTitle}>
          {showObsAudit ? '▼ ' : '▶ '}Editor Observation 审计
        </Text>
      </TouchableOpacity>

      {showObsAudit && (
        <View style={styles.devSection}>
          <Text style={styles.labHint}>审计 Editor Observation 数据，验证阈值与触发率</Text>

          {!currentSessionId && (
            <Text style={styles.obsListSummary}>无当前会话</Text>
          )}

          {obsLoading && (
            <View style={{ alignItems: 'center', paddingVertical: 16 }}>
              <ActivityIndicator size="small" color="#6366f1" />
              <Text style={[styles.labHint, { marginTop: 8 }]}>加载中...</Text>
            </View>
          )}

          {obsError && (
            <Text style={[styles.obsListSummary, { color: '#dc2626' }]}>错误：{obsError}</Text>
          )}

          {!obsLoading && !obsError && currentSessionId && obsStats && (
            <>
              <View style={styles.obsStatCard}>
                <View style={styles.obsStatItem}>
                  <Text style={styles.obsStatValue}>{obsStats.total}</Text>
                  <Text style={styles.obsStatLabel}>总数</Text>
                </View>
                <View style={styles.obsStatItem}>
                  <Text style={styles.obsStatValue}>{obsStats.triggered}</Text>
                  <Text style={styles.obsStatLabel}>Teacher 触发</Text>
                </View>
                <View style={styles.obsStatItem}>
                  <Text style={styles.obsStatValue}>
                    {obsStats.total === 0 ? '—' : `${((obsStats.triggered / obsStats.total) * 100).toFixed(1)}%`}
                  </Text>
                  <Text style={styles.obsStatLabel}>触发率</Text>
                </View>
              </View>

              {obsStats.total === 0 ? (
                <Text style={styles.obsListSummary}>暂无 observation 数据</Text>
              ) : (
                <>
                  {recentObs.length === 0 ? (
                    <Text style={styles.obsListSummary}>暂无最近 observation</Text>
                  ) : (
                    recentObs.map((obs) => {
                      const syndromeId = (obs.observations[0] as { syndrome_id?: string } | undefined)?.syndrome_id ?? '—';
                      const timeStr = new Date(obs.timestamp * 1000).toLocaleString('zh-CN');
                      const impression = obs.overall_impression
                        ? obs.overall_impression.slice(0, 60) + (obs.overall_impression.length > 60 ? '...' : '')
                        : '—';
                      return (
                        <View key={obs.id} style={styles.obsListItem}>
                          <Text style={styles.obsListTime}>
                            {timeStr} | {syndromeId} | {obs.teacher_triggered ? '触发 ✓' : '未触发'} | pronounced {obs.pronounced_count} / against {obs.against_count}
                          </Text>
                          <Text style={styles.obsListSummary}>{impression}</Text>
                        </View>
                      );
                    })
                  )}
                </>
              )}

              <TouchableOpacity accessibilityRole="button" style={styles.refreshBtn} onPress={refreshObsAudit}>
                <Text style={styles.refreshBtnText}>刷新</Text>
              </TouchableOpacity>
            </>
          )}
        </View>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  devSection: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
  },
  devSectionTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: '#374151',
    marginBottom: 12,
  },
  devSectionToggle: {
    paddingVertical: 10,
    paddingHorizontal: 4,
  },
  labHint: {
    fontSize: 12,
    color: '#6b7280',
    marginBottom: 12,
  },
  labNote: {
    fontSize: 12,
    color: '#9ca3af',
    marginTop: 12,
    fontStyle: 'italic',
  },
  modalGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  modalBtn: {
    width: '23%',
    backgroundColor: '#f9fafb',
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
    gap: 4,
  },
  modalBtnIcon: {
    fontSize: 20,
  },
  modalBtnText: {
    fontSize: 11,
    color: '#374151',
    fontWeight: '500',
  },
  injectBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#eef2ff',
    borderRadius: 10,
    padding: 14,
    gap: 12,
  },
  injectBtnIcon: {
    fontSize: 28,
  },
  injectBtnContent: {
    flex: 1,
  },
  injectBtnTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#4338ca',
    marginBottom: 2,
  },
  injectBtnDesc: {
    fontSize: 12,
    color: '#6366f1',
  },
  injectStatusBox: {
    marginTop: 12,
    padding: 10,
    backgroundColor: '#f0fdf4',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#bbf7d0',
  },
  injectStatusText: {
    fontSize: 13,
    color: '#16a34a',
    fontWeight: '500',
  },
  obsStatCard: {
    flexDirection: 'row',
    marginBottom: 12,
    gap: 8,
  },
  obsStatItem: {
    flex: 1,
    backgroundColor: '#f9fafb',
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
  },
  obsStatValue: {
    fontSize: 16,
    fontWeight: '600',
    color: '#374151',
  },
  obsStatLabel: {
    fontSize: 11,
    color: '#6b7280',
    marginTop: 2,
  },
  obsListItem: {
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#f3f4f6',
  },
  obsListTime: {
    fontSize: 11,
    color: '#6b7280',
    marginBottom: 2,
  },
  obsListSummary: {
    fontSize: 12,
    color: '#4b5563',
  },
  refreshBtn: {
    marginTop: 12,
    backgroundColor: '#eef2ff',
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
  },
  refreshBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#4338ca',
  },
});
