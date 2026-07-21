import { useMemo } from 'react';
import { View, Text, StyleSheet, FlatList } from 'react-native';
import type { SyndromeHistoryEvent } from '@/services/growth-service';
import type { Severity } from '@/types/db';
import { spacing, radius, typography, useThemeColors, type ThemeColors } from '@/config/theme';
import { EmptyState } from '../shared/EmptyState';
import { Icon } from '../shared/Icon';
import { SkeletonList } from '../shared/Skeleton';

interface SyndromeHistoryListProps {
  events: SyndromeHistoryEvent[];
  loading?: boolean;
  /** 限制展示条数，默认全部 */
  limit?: number;
}

/** 症候历史文案 */
const SYNDROME_HISTORY_TEXT = {
  sectionTitle: '症候追踪历史',
  sectionDesc: '问题发现与解决的时间线',
  emptyIcon: 'file-tray-stacked',
  emptyTitle: '暂无症候记录',
  emptyDesc: '完成诊断后，这里会显示问题发现与解决的时间线',
  detectedLabel: '发现',
  resolvedLabel: '解决',
} as const;

const SEVERITY_LABEL: Record<Severity, string> = {
  L1: '轻微',
  L2: '中等',
  L3: '严重',
};

function formatTimestamp(ts: number): string {
  return new Date(ts * 1000).toLocaleString('zh-CN', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function SyndromeHistoryList({
  events,
  loading = false,
  limit,
}: SyndromeHistoryListProps) {
  const { colors } = useThemeColors();
  const styles = useMemo(() => getStyles(colors), [colors]);
  const severityColor = useMemo<Record<Severity, string>>(
    () => ({
      L1: colors.severity.L1,
      L2: colors.severity.L2,
      L3: colors.severity.L3,
    }),
    [colors]
  );

  if (loading) {
    return (
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>{SYNDROME_HISTORY_TEXT.sectionTitle}</Text>
        <SkeletonList count={4} />
      </View>
    );
  }

  if (events.length === 0) {
    return (
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>{SYNDROME_HISTORY_TEXT.sectionTitle}</Text>
        <EmptyState
          icon={<Icon name={SYNDROME_HISTORY_TEXT.emptyIcon} size={48} color={colors.textTertiary} />}
          title={SYNDROME_HISTORY_TEXT.emptyTitle}
          description={SYNDROME_HISTORY_TEXT.emptyDesc}
        />
      </View>
    );
  }

  const displayed = limit ? events.slice(0, limit) : events;

  return (
    <View style={styles.section}>
      <View style={styles.header}>
        <Text style={styles.sectionTitle}>{SYNDROME_HISTORY_TEXT.sectionTitle}</Text>
        <Text style={styles.sectionDesc}>{SYNDROME_HISTORY_TEXT.sectionDesc}</Text>
      </View>

      <FlatList
        data={displayed}
        keyExtractor={(item, idx) => `${item.syndromeId}-${item.eventType}-${item.timestamp}-${idx}`}
        renderItem={({ item, index }) => {
          const isResolved = item.eventType === 'resolved';
          const accentColor = isResolved ? colors.success : severityColor[item.severity];
          const isLast = index === displayed.length - 1;
          return (
            <View style={styles.timelineItem}>
              <View style={styles.timelineLeft}>
                <View style={[styles.timelineDot, { backgroundColor: accentColor }]} />
                {!isLast && <View style={styles.timelineLine} />}
              </View>
              <View style={styles.timelineContent}>
                <View style={styles.timelineHeader}>
                  <Text style={styles.syndromeName} numberOfLines={1}>
                    {item.syndromeName}
                  </Text>
                  <View
                    style={[
                      styles.eventBadge,
                      { backgroundColor: isResolved ? colors.success : colors.danger },
                    ]}
                  >
                    <Text style={styles.eventBadgeText}>
                      {isResolved
                        ? SYNDROME_HISTORY_TEXT.resolvedLabel
                        : SYNDROME_HISTORY_TEXT.detectedLabel}
                    </Text>
                  </View>
                </View>
                <View style={styles.timelineMeta}>
                  <Text style={[styles.severityLabel, { color: severityColor[item.severity] }]}>
                    {SEVERITY_LABEL[item.severity]}
                  </Text>
                  <Text style={styles.timeLabel}>{formatTimestamp(item.timestamp)}</Text>
                </View>
              </View>
            </View>
          );
        }}
        scrollEnabled={false}
        contentContainerStyle={styles.list}
      />

      {limit && events.length > limit && (
        <Text style={styles.moreHint}>共 {events.length} 条记录</Text>
      )}
    </View>
  );
}

function getStyles(colors: ThemeColors) {
  return StyleSheet.create({
  section: {
    backgroundColor: colors.bgCard,
    borderRadius: radius.xl2,
    padding: spacing.lg,
    marginBottom: spacing.lg,
  },
  header: {
    marginBottom: spacing.base,
  },
  sectionTitle: {
    fontSize: typography.headingSm.fontSize,
    lineHeight: typography.headingSm.lineHeight,
    fontWeight: typography.headingSm.fontWeight,
    color: colors.textPrimary,
    marginBottom: spacing.xs,
  },
  sectionDesc: {
    fontSize: typography.md.fontSize,
    color: colors.textTertiary,
  },
  list: {
    gap: 0,
  },
  timelineItem: {
    flexDirection: 'row',
    minHeight: spacing.xxl + spacing.base,
  },
  timelineLeft: {
    width: spacing.lg,
    alignItems: 'center',
  },
  timelineDot: {
    width: spacing.md2,
    height: spacing.md2,
    borderRadius: spacing.sm2,
    marginTop: spacing.xs,
  },
  timelineLine: {
    flex: 1,
    width: 1,
    backgroundColor: colors.borderSolid,
    marginTop: spacing.xs,
  },
  timelineContent: {
    flex: 1,
    paddingBottom: spacing.base,
    paddingLeft: spacing.sm2,
  },
  timelineHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.xs,
    gap: spacing.sm2,
  },
  syndromeName: {
    flex: 1,
    fontSize: typography.base.fontSize,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  eventBadge: {
    paddingHorizontal: spacing.sm2,
    paddingVertical: spacing.xs,
    borderRadius: radius.xs,
  },
  eventBadgeText: {
    fontSize: typography.xs.fontSize,
    color: colors.textOnBrand,
    fontWeight: '600',
  },
  timelineMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.base,
  },
  severityLabel: {
    fontSize: typography.sm.fontSize,
    fontWeight: '500',
  },
  timeLabel: {
    fontSize: typography.sm.fontSize,
    color: colors.textDisabled,
  },
  moreHint: {
    fontSize: typography.sm.fontSize,
    color: colors.textTertiary,
    textAlign: 'center',
    marginTop: spacing.sm2,
  },
  });
}
