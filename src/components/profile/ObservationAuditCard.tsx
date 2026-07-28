/**
 * Editor Observation 审计卡片（用户态）
 *
 * 在成长页展示 Editor 对学员写作的叙事层观察记录统计：
 * - 总数 / 教练触发数 / 触发率
 * - 最近 N 条 observation 摘要（默认 5 条）
 *
 * 数据来源：editor_observation 表（R1 持久化层）
 * Read 端任务：EDITOR-OBS-READ-001 方案 A
 *
 * 与 DevToolPanel 中 __DEV__ 审计 UI 同构，迁移到用户态：
 * - 使用 theme 系统（与 GrowthOverviewCard 视觉一致）
 * - 默认折叠，折叠态显示一行摘要
 * - 展开态显示完整统计 + 列表 + 刷新按钮
 */
import { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
} from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import {
  countObservations,
  countTriggeredObservations,
  getRecentObservations,
} from '@/db/dao/editor-observation-dao';
import { spacing, radius, typography, iconSize, useThemeColors, type ThemeColors } from '@/config/theme';
import type { PersistedEditorObservation } from '@/types/db';

interface ObservationAuditCardProps {
  /** 当前会话 ID，缺省时展示空态 */
  sessionId?: string;
  /** 最近列表条数，默认 5 */
  recentLimit?: number;
}

interface ObsStats {
  total: number;
  triggered: number;
}

const CARD_TEXT = {
  title: 'Editor 观察记录',
  hint: 'Editor 对你写作的叙事层观察记录',
  emptySession: '无当前会话',
  emptyData: '暂无 observation 数据',
  emptyRecent: '暂无最近 observation',
  loading: '加载中...',
  refresh: '刷新',
  statTotal: '总数',
  statTriggered: '教练触发',
  statRate: '触发率',
  triggeredTag: '触发',
  untriggeredTag: '未触发',
} as const;

export function ObservationAuditCard({
  sessionId,
  recentLimit = 5,
}: ObservationAuditCardProps) {
  const { colors } = useThemeColors();
  const styles = useStyles(colors);

  const [expanded, setExpanded] = useState(false);
  const [stats, setStats] = useState<ObsStats | null>(null);
  const [recent, setRecent] = useState<PersistedEditorObservation[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!sessionId) {
      setError(CARD_TEXT.emptySession);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [total, triggered, recentObs] = await Promise.all([
        countObservations(sessionId),
        countTriggeredObservations(sessionId),
        getRecentObservations(sessionId, recentLimit),
      ]);
      setStats({ total, triggered });
      setRecent(recentObs);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [sessionId, recentLimit]);

  useEffect(() => {
    if (expanded && stats === null && !loading) {
      load();
    }
  }, [expanded, stats, loading, load]);

  const rate = stats && stats.total > 0
    ? `${((stats.triggered / stats.total) * 100).toFixed(1)}%`
    : '—';

  // 折叠态摘要
  const collapsedSummary = stats
    ? `共 ${stats.total} 条 · 教练触发 ${stats.triggered} 次`
    : CARD_TEXT.hint;

  return (
    <View style={styles.card}>
      {/* 标题行（点击折叠/展开） */}
      <TouchableOpacity
        accessibilityRole="button"
        style={styles.header}
        onPress={() => setExpanded(!expanded)}
        activeOpacity={0.7}
      >
        <View style={styles.titleRow}>
          <MaterialIcons name="visibility" size={iconSize.lg} color={colors.brand} />
          <Text style={styles.title}>{CARD_TEXT.title}</Text>
        </View>
        <View style={styles.titleRight}>
          {!expanded && stats && (
            <Text style={styles.collapsedSummary} numberOfLines={1}>
              {collapsedSummary}
            </Text>
          )}
          <MaterialIcons
            name={expanded ? 'keyboard-arrow-up' : 'keyboard-arrow-down'}
            size={iconSize.lg}
            color={colors.textTertiary}
          />
        </View>
      </TouchableOpacity>

      {expanded && (
        <View style={styles.body}>
          <Text style={styles.hint}>{CARD_TEXT.hint}</Text>

          {!sessionId && (
            <Text style={styles.summary}>{CARD_TEXT.emptySession}</Text>
          )}

          {loading && (
            <View style={styles.loadingBox}>
              <ActivityIndicator size="small" color={colors.brand} />
              <Text style={[styles.hint, { marginTop: spacing.sm2 }]}>{CARD_TEXT.loading}</Text>
            </View>
          )}

          {error && !loading && (
            <Text style={[styles.summary, { color: colors.danger }]}>错误：{error}</Text>
          )}

          {!loading && !error && sessionId && stats && (
            <>
              <View style={styles.statRow}>
                <View style={styles.statItem}>
                  <Text style={styles.statValue}>{stats.total}</Text>
                  <Text style={styles.statLabel}>{CARD_TEXT.statTotal}</Text>
                </View>
                <View style={styles.statItem}>
                  <Text style={styles.statValue}>{stats.triggered}</Text>
                  <Text style={styles.statLabel}>{CARD_TEXT.statTriggered}</Text>
                </View>
                <View style={styles.statItem}>
                  <Text style={styles.statValue}>{rate}</Text>
                  <Text style={styles.statLabel}>{CARD_TEXT.statRate}</Text>
                </View>
              </View>

              {stats.total === 0 ? (
                <Text style={styles.summary}>{CARD_TEXT.emptyData}</Text>
              ) : recent.length === 0 ? (
                <Text style={styles.summary}>{CARD_TEXT.emptyRecent}</Text>
              ) : (
                <View style={styles.list}>
                  {recent.map((obs) => {
                    const timeStr = new Date(obs.timestamp * 1000).toLocaleString('zh-CN');
                    const impression = obs.overall_impression
                      ? obs.overall_impression.slice(0, 60) + (obs.overall_impression.length > 60 ? '...' : '')
                      : '—';
                    const triggerTag = obs.teacher_triggered
                      ? CARD_TEXT.triggeredTag
                      : CARD_TEXT.untriggeredTag;
                    return (
                      <View key={obs.id} style={styles.listItem}>
                        <Text style={styles.listTime} numberOfLines={1}>
                          {timeStr} · {triggerTag} · pronounced {obs.pronounced_count} / against {obs.against_count}
                        </Text>
                        <Text style={styles.listSummary} numberOfLines={2}>{impression}</Text>
                      </View>
                    );
                  })}
                </View>
              )}

              <TouchableOpacity
                accessibilityRole="button"
                style={styles.refreshBtn}
                onPress={load}
                activeOpacity={0.7}
              >
                <MaterialIcons name="refresh" size={iconSize.sm} color={colors.brand} />
                <Text style={styles.refreshBtnText}>{CARD_TEXT.refresh}</Text>
              </TouchableOpacity>
            </>
          )}
        </View>
      )}
    </View>
  );
}

function useStyles(colors: ThemeColors) {
  return StyleSheet.create({
    card: {
      backgroundColor: colors.bgCard,
      borderRadius: radius.xl2,
      padding: spacing.lg,
      marginBottom: spacing.base,
      borderWidth: 1,
      borderColor: colors.divider,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    titleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm2,
    },
    title: {
      fontSize: typography.headingSm.fontSize,
      lineHeight: typography.headingSm.lineHeight,
      fontWeight: typography.headingSm.fontWeight,
      color: colors.textPrimary,
    },
    titleRight: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm2,
      flexShrink: 1,
    },
    collapsedSummary: {
      fontSize: typography.sm.fontSize,
      color: colors.textTertiary,
      maxWidth: 180,
    },
    body: {
      marginTop: spacing.md,
    },
    hint: {
      fontSize: typography.sm.fontSize,
      color: colors.textTertiary,
      marginBottom: spacing.md,
    },
    loadingBox: {
      alignItems: 'center',
      paddingVertical: spacing.lg,
    },
    summary: {
      fontSize: typography.base.fontSize,
      color: colors.textSecondary,
      paddingVertical: spacing.md,
    },
    statRow: {
      flexDirection: 'row',
      gap: spacing.sm2,
      marginBottom: spacing.md,
    },
    statItem: {
      flex: 1,
      backgroundColor: colors.bgSubtle,
      borderRadius: radius.xl,
      paddingVertical: spacing.md,
      alignItems: 'center',
    },
    statValue: {
      fontSize: typography.headingSm.fontSize,
      fontWeight: '600',
      color: colors.textPrimary,
    },
    statLabel: {
      fontSize: typography.xs.fontSize,
      color: colors.textTertiary,
      marginTop: 2,
    },
    list: {
      marginTop: spacing.sm2,
    },
    listItem: {
      paddingVertical: spacing.sm2,
      borderBottomWidth: 1,
      borderBottomColor: colors.divider,
    },
    listTime: {
      fontSize: typography.xs.fontSize,
      color: colors.textTertiary,
      marginBottom: 2,
    },
    listSummary: {
      fontSize: typography.sm.fontSize,
      color: colors.textSecondary,
    },
    refreshBtn: {
      marginTop: spacing.md,
      backgroundColor: colors.brandSoft,
      borderRadius: radius.xl,
      paddingVertical: spacing.md2,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.sm2,
    },
    refreshBtnText: {
      fontSize: typography.sm.fontSize,
      color: colors.brand,
      fontWeight: '500',
    },
  });
}
