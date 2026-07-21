import { useMemo } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { spacing, radius, typography, useThemeColors, type ThemeColors } from '@/config/theme';

/** 卡片默认文案（未通过 props 传入时使用） */
export const GROWTH_DEFAULTS = {
  studentName: '月笙',
  studentStatus: '写作提升中',
  /** 半透明白色透明度（用于品牌色卡片内的次级文字） */
  textOpacity: 0.7,
  textEmphasisOpacity: 0.85,
  dividerOpacity: 0.2,
  arrowOpacity: 0.6,
} as const;

/** 成长卡片统计标签 */
const GROWTH_LABELS = {
  totalWords: '累计创作',
  diagnosisCount: '诊断次数',
  resolvedCount: '已解决问题',
  detailLink: '诊断历史 / 成长详情',
} as const;

interface GrowthStats {
  totalWords: string;
  diagnosisCount: number;
  resolvedCount: number;
}

interface GrowthOverviewCardProps {
  stats: GrowthStats;
  sessionId?: string;
  studentName?: string;
  studentStatus?: string;
}

export function GrowthOverviewCard({
  stats,
  sessionId,
  studentName = GROWTH_DEFAULTS.studentName,
  studentStatus = GROWTH_DEFAULTS.studentStatus,
}: GrowthOverviewCardProps) {
  const { colors } = useThemeColors();
  const styles = useMemo(() => getStyles(colors), [colors]);
  const router = useRouter();

  const handleViewDetail = () => {
    if (sessionId) {
      router.push({ pathname: '/progress-detail', params: { sessionId } });
    } else {
      // 无 sessionId 时降级跳转到书架页
      router.push('/(tabs)/bookshelf');
    }
  };

  return (
    <View style={styles.card}>
      {/* Profile row */}
      <View style={styles.profileRow}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{studentName.charAt(0)}</Text>
        </View>
        <View style={styles.profileInfo}>
          <Text style={styles.profileName}>{studentName}</Text>
          <Text style={styles.profileStatus}>{studentStatus}</Text>
        </View>
      </View>

      {/* Stats row */}
      <View style={styles.statsRow}>
        <View style={styles.statItem}>
          <Text style={styles.statValue}>{stats.totalWords}</Text>
          <Text style={styles.statLabel}>{GROWTH_LABELS.totalWords}</Text>
        </View>
        <View style={styles.statItem}>
          <Text style={styles.statValue}>{stats.diagnosisCount}</Text>
          <Text style={styles.statLabel}>{GROWTH_LABELS.diagnosisCount}</Text>
        </View>
        <View style={styles.statItem}>
          <Text style={[styles.statValue, { color: colors.success }]}>
            {stats.resolvedCount}
          </Text>
          <Text style={styles.statLabel}>{GROWTH_LABELS.resolvedCount}</Text>
        </View>
      </View>

      {/* Detail link */}
      <View style={styles.bottomRow}>
        <View style={styles.divider} />
        <TouchableOpacity accessibilityRole="button"
          style={styles.detailLink}
          onPress={handleViewDetail}
          hitSlop={{ top: 12, bottom: 12, left: 10, right: 10 }}
        >
          <Text style={styles.detailText}>{GROWTH_LABELS.detailLink}</Text>
          <Text style={styles.detailArrow}>›</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

function getStyles(colors: ThemeColors) {
  return StyleSheet.create({
  card: {
    backgroundColor: colors.brand,
    borderRadius: radius.xl2,
    padding: spacing.lg2,
    marginBottom: spacing.lg2,
  },
  profileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.base,
    marginBottom: spacing.lg,
  },
  avatar: {
    width: spacing.xxl + spacing.sm,
    height: spacing.xxl + spacing.sm,
    borderRadius: radius.full,
    backgroundColor: colors.brandActive,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontSize: typography.lg.fontSize,
    fontWeight: '600',
    color: colors.textOnBrand,
  },
  profileInfo: {
    flex: 1,
  },
  profileName: {
    fontSize: typography.base.fontSize,
    fontWeight: '600',
    color: colors.textOnBrand,
  },
  profileStatus: {
    fontSize: typography.md.fontSize,
    color: colors.textOnBrandSecondary,
    marginTop: spacing.xs,
  },
  statsRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingVertical: spacing.base,
  },
  statItem: {
    alignItems: 'center',
  },
  statValue: {
    fontSize: typography.xl.fontSize,
    fontWeight: '700',
    color: colors.textOnBrand,
    marginBottom: spacing.sm,
  },
  statLabel: {
    fontSize: typography.sm.fontSize,
    color: colors.textOnBrandSecondary,
  },
  bottomRow: {
    marginTop: spacing.base,
  },
  divider: {
    height: 1,
    backgroundColor: colors.dividerOnBrand,
    marginBottom: spacing.base,
  },
  detailLink: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  detailText: {
    fontSize: typography.base.fontSize,
    color: colors.textOnBrandEmphasis,
    fontWeight: '500',
  },
  detailArrow: {
    fontSize: typography.xxl.fontSize,
    color: colors.textOnBrandMuted,
  },
  });
}
