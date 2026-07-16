import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { colors, spacing, radius, typography } from '@/config/theme';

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
  studentName = '月笙',
  studentStatus = '写作提升中',
}: GrowthOverviewCardProps) {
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
          <Text style={styles.statLabel}>累计创作</Text>
        </View>
        <View style={styles.statItem}>
          <Text style={styles.statValue}>{stats.diagnosisCount}</Text>
          <Text style={styles.statLabel}>诊断次数</Text>
        </View>
        <View style={styles.statItem}>
          <Text style={[styles.statValue, { color: colors.success }]}>
            {stats.resolvedCount}
          </Text>
          <Text style={styles.statLabel}>已解决问题</Text>
        </View>
      </View>

      {/* Detail link */}
      <View style={styles.bottomRow}>
        <View style={styles.divider} />
        <TouchableOpacity
          style={styles.detailLink}
          onPress={handleViewDetail}
        >
          <Text style={styles.detailText}>诊断历史 / 成长详情</Text>
          <Text style={styles.detailArrow}>›</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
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
    color: 'rgba(255, 255, 255, 0.7)',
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
    color: 'rgba(255, 255, 255, 0.7)',
  },
  bottomRow: {
    marginTop: spacing.base,
  },
  divider: {
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    marginBottom: spacing.base,
  },
  detailLink: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  detailText: {
    fontSize: typography.base.fontSize,
    color: 'rgba(255, 255, 255, 0.85)',
    fontWeight: '500',
  },
  detailArrow: {
    fontSize: 20,
    color: 'rgba(255, 255, 255, 0.6)',
  },
});
