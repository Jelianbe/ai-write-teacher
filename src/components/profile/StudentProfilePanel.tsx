import { useMemo } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Modal } from 'react-native';
import { spacing, radius, typography, useThemeColors, type ThemeColors } from '@/config/theme';
import type { StudentProfileView, SyndromeProfileItem } from '@/types/display';
import { TeachingStateBadge } from '@/components/chat/TeachingStateBadge';
import { Icon } from '@/components/shared/Icon';
import { getTrendIcon } from '@/utils/evaluation-helpers';

/** 等级标签映射（导出供外部引用） */
export const LEVEL_LABELS: Record<number, string> = {
  1: 'L1 新手',
  2: 'L2 入门',
  3: 'L3 进阶',
  4: 'L4 高手',
  5: 'L5 专家',
};

export const LEVEL_DEFAULT_LABEL = '等级评估中';

/** 症候分组标题 */
const SYNDROME_GROUP_TITLES: Record<string, string> = {
  in_progress: '练习中',
  identified: '待诊断',
  consolidating: '巩固中',
  mastered: '已掌握',
};

interface StudentProfilePanelProps {
  visible: boolean;
  profile: StudentProfileView | null;
  onClose: () => void;
  onSyndromePress?: (syndromeId: string) => void;
}

export function StudentProfilePanel({
  visible,
  profile,
  onClose,
  onSyndromePress,
}: StudentProfilePanelProps) {
  const { colors } = useThemeColors();
  const styles = useMemo(() => getStyles(colors), [colors]);

  const getLevelLabel = (level: number) => LEVEL_LABELS[level] || LEVEL_DEFAULT_LABEL;

  const renderSyndromeGroup = (
    title: string,
    items: SyndromeProfileItem[],
  ) => {
    if (items.length === 0) return null;

    return (
      <View style={styles.syndromeGroup}>
        <Text style={styles.syndromeGroupTitle}>{title}</Text>
        {items.map((item) => (
          <TouchableOpacity accessibilityRole="button"
            key={item.syndromeId}
            style={styles.syndromeItem}
            onPress={() => onSyndromePress?.(item.syndromeId)}
            activeOpacity={0.7}
          >
            <View style={styles.syndromeItemLeft}>
              <TeachingStateBadge state={item.teachingState} size="sm" />
              <Text style={styles.syndromeItemName}>{item.syndromeName}</Text>
            </View>
            <View style={[styles.severityDot, { backgroundColor: colors.severity[item.severity] }]} />
          </TouchableOpacity>
        ))}
      </View>
    );
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <View style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.headerTitle}>学员画像</Text>
          <TouchableOpacity accessibilityRole="button" onPress={onClose} style={styles.closeButton} hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}>
            <Icon name="close" size={typography.xl.fontSize} color={colors.textTertiary} />
          </TouchableOpacity>
        </View>

        <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
          {!profile ? (
            <View style={styles.emptyState}>
              <View style={styles.emptyIcon}>
                <Icon name="bar-chart" size={PANEL.emptyIconSize} color={colors.textTertiary} />
              </View>
              <Text style={styles.emptyText}>暂无画像数据</Text>
              <Text style={styles.emptyHint}>请先完成诊断以生成学员画像</Text>
            </View>
          ) : (
            <>
              <View style={styles.levelSection}>
                <View style={styles.levelHeader}>
                  <Icon name="pencil" size={typography.xl.fontSize} color={colors.textPrimary} />
                  <Text style={styles.levelLabel}>{getLevelLabel(profile.writerLevel)}</Text>
                </View>
                {profile.levelProgress !== undefined && (
                  <View style={styles.progressContainer}>
                    <View style={styles.progressTrack}>
                      <View style={[styles.progressFill, { width: `${profile.levelProgress * 100}%` }]} />
                    </View>
                    <Text style={styles.progressText}>
                      距离下一等级还需 {Math.round((1 - profile.levelProgress) * 100)}%
                    </Text>
                  </View>
                )}
              </View>

              <View style={styles.styleSection}>
                <Text style={styles.sectionTitle}>认知风格</Text>
                <View style={styles.styleCard}>
                  <Text style={styles.stylePrimary}>{profile.primaryCognitiveStyle}</Text>
                  <Text style={styles.styleDesc}>{profile.cognitiveStyleDescription}</Text>
                  {profile.auxiliaryStyles.length > 0 && (
                    <View style={styles.styleTags}>
                      {profile.auxiliaryStyles.map((style, index) => (
                        <View key={index} style={styles.styleTag}>
                          <Text style={styles.styleTagText}>{style}</Text>
                        </View>
                      ))}
                    </View>
                  )}
                </View>
              </View>

              {profile.recentTrends.length > 0 && (
                <View style={styles.trendsSection}>
                  <Text style={styles.sectionTitle}>最近趋势</Text>
                  <View style={styles.trendsRow}>
                    {profile.recentTrends.slice(0, 3).map((trend, index) => (
                      <View key={index} style={styles.trendItem}>
                        <Icon name={getTrendIcon(trend)} size={typography.xxl.fontSize} color={colors.textPrimary} />
                      </View>
                    ))}
                  </View>
                </View>
              )}

              <View style={styles.syndromesSection}>
                <Text style={styles.sectionTitle}>症候总览</Text>
                {renderSyndromeGroup(SYNDROME_GROUP_TITLES.in_progress, profile.syndromeGroups.in_progress)}
                {renderSyndromeGroup(SYNDROME_GROUP_TITLES.identified, profile.syndromeGroups.identified)}
                {renderSyndromeGroup(SYNDROME_GROUP_TITLES.consolidating, profile.syndromeGroups.consolidating)}
                {renderSyndromeGroup(SYNDROME_GROUP_TITLES.mastered, profile.syndromeGroups.mastered)}
              </View>
            </>
          )}
        </ScrollView>
      </View>
    </Modal>
  );
}

/** 面板布局常量 */
const PANEL = {
  headerPaddingVertical: 14,
  emptyStatePaddingVertical: 60,
  emptyIconSize: 48,
  emptyIconOpacity: 0.5,
  styleCardPadding: 14,
  stylePrimaryFontSize: 15,
  trendItemSize: 40,
  syndromesBottomMargin: 30,
  severityDotSize: 10,
} as const;

function getStyles(colors: ThemeColors) {
  return StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bgApp,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: PANEL.headerPaddingVertical,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSolid,
  },
  headerTitle: {
    fontSize: typography.xl.fontSize,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  closeButton: {
    padding: spacing.md,
  },
  closeIcon: {
    fontSize: typography.xl.fontSize,
    color: colors.textTertiary,
  },
  content: {
    flex: 1,
    paddingHorizontal: spacing.lg,
  },
  emptyState: {
    alignItems: 'center',
    paddingVertical: PANEL.emptyStatePaddingVertical,
    gap: spacing.base,
  },
  emptyIcon: {
    fontSize: PANEL.emptyIconSize,
    opacity: PANEL.emptyIconOpacity,
  },
  emptyText: {
    fontSize: typography.lg.fontSize,
    fontWeight: '600',
    color: colors.textTertiary,
  },
  emptyHint: {
    fontSize: typography.headingXs.fontSize,
    color: colors.textDisabled,
  },
  levelSection: {
    marginTop: spacing.lg2,
    gap: spacing.base,
  },
  levelHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  levelIcon: {
    fontSize: typography.xl.fontSize,
  },
  levelLabel: {
    fontSize: typography.xxl.fontSize,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  progressContainer: {
    gap: spacing.sm2,
  },
  progressTrack: {
    height: spacing.md,
    backgroundColor: colors.bgTint,
    borderRadius: radius.sm,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: colors.brand,
    borderRadius: radius.sm,
  },
  progressText: {
    fontSize: typography.md.fontSize,
    color: colors.textTertiary,
  },
  styleSection: {
    marginTop: spacing.xl,
    gap: spacing.md,
  },
  sectionTitle: {
    fontSize: typography.base.fontSize,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  styleCard: {
    backgroundColor: colors.bgSoftest,
    borderRadius: radius.xl,
    padding: PANEL.styleCardPadding,
    gap: spacing.md,
  },
  stylePrimary: {
    fontSize: PANEL.stylePrimaryFontSize,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  styleDesc: {
    fontSize: typography.headingXs.fontSize,
    color: colors.textTertiary,
    lineHeight: typography.headingXs.lineHeight,
  },
  styleTags: {
    flexDirection: 'row',
    gap: spacing.sm2,
    marginTop: spacing.sm,
  },
  styleTag: {
    backgroundColor: colors.brandSoft,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
  },
  styleTagText: {
    fontSize: typography.md.fontSize,
    color: colors.brand,
    fontWeight: '500',
  },
  trendsSection: {
    marginTop: spacing.xl,
    gap: spacing.md,
  },
  trendsRow: {
    flexDirection: 'row',
    gap: spacing.base,
  },
  trendItem: {
    width: PANEL.trendItemSize,
    height: PANEL.trendItemSize,
    backgroundColor: colors.bgSoftest,
    borderRadius: radius.base,
    alignItems: 'center',
    justifyContent: 'center',
  },
  trendIcon: {
    fontSize: typography.xxl.fontSize,
  },
  syndromesSection: {
    marginTop: spacing.xl,
    marginBottom: PANEL.syndromesBottomMargin,
    gap: spacing.base,
  },
  syndromeGroup: {
    gap: spacing.sm2,
  },
  syndromeGroupTitle: {
    fontSize: typography.md.fontSize,
    fontWeight: '600',
    color: colors.textTertiary,
    marginBottom: spacing.sm,
  },
  syndromeItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.bgApp,
    borderWidth: 1,
    borderColor: colors.borderSolid,
    borderRadius: radius.base,
    paddingHorizontal: spacing.base,
    paddingVertical: spacing.md2,
  },
  syndromeItemLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    flex: 1,
  },
  syndromeItemName: {
    fontSize: typography.headingXs.fontSize,
    color: colors.textPrimary,
    fontWeight: '500',
  },
  severityDot: {
    width: PANEL.severityDotSize,
    height: PANEL.severityDotSize,
    borderRadius: PANEL.severityDotSize / 2,
  },
  });
}
