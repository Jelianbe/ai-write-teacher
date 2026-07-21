import { useMemo } from 'react';
import {
  View,
  Text,
  Modal,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
} from 'react-native';
import { SyndromeTag } from './SyndromeTag';
import { MiniTrendChart } from './MiniTrendChart';
import {
  getTrendLabel,
  getTrendColor,
} from '@/services/syndrome-tracker.service';
import type { SyndromeTracked } from '@/services/syndrome-tracker.service';
import { formatRelativeTime } from '@/utils/time';
import { spacing, radius, typography, useThemeColors, type ThemeColors } from '@/config/theme';
import { Icon } from '@/components/shared/Icon';
import type { Severity } from '@/types/db';

interface SyndromeDetailModalProps {
  visible: boolean;
  syndrome: SyndromeTracked | null;
  onClose: () => void;
}

/** 症候详情弹窗文案常量 */
const MODAL_TEXT = {
  closeIcon: 'close',
  stats: { occurrences: '出现次数', trend: '趋势', firstSeen: '首次发现' },
  sections: { trend: '趋势变化', records: '诊断记录' },
  trendLegend: (n: number) => `最近 ${n} 次诊断`,
  empty: { trend: '暂无趋势数据', records: '暂无诊断记录' },
  severityLabels: { L3: '严重', L2: '中等', L1: '轻微' } as Record<Severity, string>,
  activeOpacity: 0.7,
} as const;

/** 症候详情弹窗布局常量 */
const MODAL_LAYOUT = {
  handleWidth: 36,
  handleHeight: 4,
  handleBorderRadius: radius.xs,
  closeBtnSize: 32,
  panelBorderRadius: radius.xxl,
  recordDotSize: 10,
  chartWidth: 200,
  chartHeight: 60,
  statDividerHeight: 32,
} as const;

export function SyndromeDetailModal({ visible, syndrome, onClose }: SyndromeDetailModalProps) {
  const { colors } = useThemeColors();
  const styles = useMemo(() => getStyles(colors), [colors]);
  const severityThemeColors = useMemo<Record<Severity, string>>(
    () => ({
      L1: colors.severity.L1,
      L2: colors.severity.L2,
      L3: colors.severity.L3,
    }),
    [colors]
  );

  if (!syndrome) return null;

  const points = syndrome.recentPoints || [];

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <TouchableOpacity accessibilityRole="button"
        style={styles.overlay}
        activeOpacity={1}
        onPress={onClose}
      >
        <TouchableOpacity accessibilityRole="button"
          style={styles.panel}
          activeOpacity={1}
          onPress={(e) => e.stopPropagation()}
        >
          <View style={styles.handle} />

          <View style={styles.header}>
            <SyndromeTag name={syndrome.name} severity={syndrome.currentSeverity} />
            <TouchableOpacity accessibilityRole="button"
              style={styles.closeButton}
              onPress={onClose}
              activeOpacity={MODAL_TEXT.activeOpacity}
              hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
            >
              <Icon name={MODAL_TEXT.closeIcon} size={typography.lg.fontSize} color={colors.textTertiary} />
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
            <View style={styles.statsRow}>
              <View style={styles.statItem}>
                <Text style={styles.statValue}>{syndrome.occurrenceCount}</Text>
                <Text style={styles.statLabel}>{MODAL_TEXT.stats.occurrences}</Text>
              </View>
              <View style={styles.statDivider} />
              <View style={styles.statItem}>
                <Text
                  style={[styles.statValue, { color: getTrendColor(syndrome.trend) }]}
                >
                  {getTrendLabel(syndrome.trend)}
                </Text>
                <Text style={styles.statLabel}>{MODAL_TEXT.stats.trend}</Text>
              </View>
              <View style={styles.statDivider} />
              <View style={styles.statItem}>
                <Text style={styles.statValue}>
                  {formatRelativeTime(syndrome.firstSeen)}
                </Text>
                <Text style={styles.statLabel}>{MODAL_TEXT.stats.firstSeen}</Text>
              </View>
            </View>

            <View style={styles.section}>
              <Text style={styles.sectionTitle}>{MODAL_TEXT.sections.trend}</Text>
              {points.length > 0 ? (
                <>
                  <View style={styles.chartContainer}>
                    <MiniTrendChart
                      points={points}
                      width={MODAL_LAYOUT.chartWidth}
                      height={MODAL_LAYOUT.chartHeight}
                    />
                  </View>
                  <View style={styles.chartLegend}>
                    <Text style={styles.legendText}>
                      {MODAL_TEXT.trendLegend(points.length)}
                    </Text>
                  </View>
                </>
              ) : (
                <View style={styles.emptyState}>
                  <Text style={styles.emptyText}>{MODAL_TEXT.empty.trend}</Text>
                </View>
              )}
            </View>

            <View style={styles.section}>
              <Text style={styles.sectionTitle}>{MODAL_TEXT.sections.records}</Text>
              {points.length > 0 ? (
                points.map((point, index) => (
                  <View key={index} style={styles.recordItem}>
                    <View style={styles.recordDot}>
                      <View
                        style={[
                          styles.dot,
                          { backgroundColor: severityThemeColors[point.severity] },
                        ]}
                      />
                    </View>
                    <View style={styles.recordContent}>
                      <Text style={styles.recordSeverity}>
                        {MODAL_TEXT.severityLabels[point.severity]}
                      </Text>
                      <Text style={styles.recordTime}>
                        {formatRelativeTime(point.timestamp)}
                      </Text>
                    </View>
                  </View>
                ))
              ) : (
                <View style={styles.emptyState}>
                  <Text style={styles.emptyText}>{MODAL_TEXT.empty.records}</Text>
                </View>
              )}
            </View>
          </ScrollView>
        </TouchableOpacity>
      </TouchableOpacity>
    </Modal>
  );
}

function getStyles(colors: ThemeColors) {
  return StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: colors.overlayMedium,
    justifyContent: 'flex-end',
  },
  panel: {
    backgroundColor: colors.bgApp,
    borderTopLeftRadius: MODAL_LAYOUT.panelBorderRadius,
    borderTopRightRadius: MODAL_LAYOUT.panelBorderRadius,
    maxHeight: '80%',
    paddingBottom: spacing.xxl,
  },
  handle: {
    width: MODAL_LAYOUT.handleWidth,
    height: MODAL_LAYOUT.handleHeight,
    backgroundColor: colors.bgMuted,
    borderRadius: MODAL_LAYOUT.handleBorderRadius,
    alignSelf: 'center',
    marginTop: spacing.md2,
    marginBottom: spacing.sm,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg2,
    paddingVertical: spacing.base,
  },
  closeButton: {
    width: MODAL_LAYOUT.closeBtnSize,
    height: MODAL_LAYOUT.closeBtnSize,
    borderRadius: MODAL_LAYOUT.closeBtnSize / 2,
    backgroundColor: colors.bgTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeText: {
    fontSize: typography.lg.fontSize,
    color: colors.textTertiary,
    fontWeight: '500',
  },
  content: {
    paddingHorizontal: spacing.lg2,
  },
  statsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.bgSoftest,
    borderRadius: radius.lg,
    paddingVertical: spacing.lg,
    marginVertical: spacing.base,
  },
  statItem: {
    flex: 1,
    alignItems: 'center',
    gap: spacing.sm,
  },
  statValue: {
    fontSize: typography.xl.fontSize,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  statLabel: {
    fontSize: typography.md.fontSize,
    color: colors.textTertiary,
  },
  statDivider: {
    width: 1,
    height: MODAL_LAYOUT.statDividerHeight,
    backgroundColor: colors.borderSolid,
  },
  section: {
    marginVertical: spacing.base,
    gap: spacing.md2,
  },
  sectionTitle: {
    fontSize: typography.lg.fontSize,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  chartContainer: {
    alignItems: 'center',
    backgroundColor: colors.bgSoftest,
    borderRadius: radius.lg,
    paddingVertical: spacing.lg2,
  },
  chartLegend: {
    alignItems: 'center',
    marginTop: spacing.sm,
  },
  legendText: {
    fontSize: typography.md.fontSize,
    color: colors.textDisabled,
  },
  recordItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.base,
    paddingVertical: spacing.md2,
    borderBottomWidth: 1,
    borderBottomColor: colors.bgTint,
  },
  recordDot: {
    paddingTop: spacing.sm,
  },
  dot: {
    width: MODAL_LAYOUT.recordDotSize,
    height: MODAL_LAYOUT.recordDotSize,
    borderRadius: MODAL_LAYOUT.recordDotSize / 2,
  },
  recordContent: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  recordSeverity: {
    fontSize: typography.base.fontSize,
    fontWeight: '500',
    color: colors.textSecondary,
  },
  recordTime: {
    fontSize: typography.md.fontSize,
    color: colors.textDisabled,
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.xl,
    backgroundColor: colors.bgSoftest,
    borderRadius: radius.lg,
  },
  emptyText: {
    fontSize: typography.base.fontSize,
    color: colors.textDisabled,
  },
  });
}
