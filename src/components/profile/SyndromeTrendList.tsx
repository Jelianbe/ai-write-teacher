import { useMemo } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
} from 'react-native';
import { MiniTrendChart } from '../diagnosis/MiniTrendChart';
import { SyndromeTag } from '../diagnosis/SyndromeTag';
import { EmptyState } from '../shared/EmptyState';
import { Icon } from '../shared/Icon';
import { SkeletonList } from '../shared/Skeleton';
import {
  getTrendLabel,
  getTrendColor,
} from '@/services/syndrome-tracker.service';
import type { SyndromeTracked } from '@/services/syndrome-tracker.service';
import { spacing, radius, typography, useThemeColors, type ThemeColors } from '@/config/theme';

interface SyndromeTrendListProps {
  syndromes: SyndromeTracked[];
  onSelect?: (syndrome: SyndromeTracked) => void;
  loading?: boolean;
}

const TREND_LIST_TEXT = {
  emptyIcon: 'trending-up',
  emptyTitle: '暂无症候追踪',
  emptyDesc: '完成几次诊断后，这里会显示你的问题变化趋势',
  occurrence: (n: number) => `出现 ${n} 次`,
  activeOpacity: 0.7,
} as const;

const TREND_LIST_LAYOUT = {
  chartWidth: 70,
  chartHeight: 26,
  itemPaddingH: 14,
  itemPaddingV: spacing.base,
  itemBorderRadius: radius.xl,
  loadingPaddingV: spacing.xl,
} as const;

export function SyndromeTrendList({ syndromes, onSelect, loading = false }: SyndromeTrendListProps) {
  const { colors } = useThemeColors();
  const styles = useMemo(() => getStyles(colors), [colors]);

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <SkeletonList count={4} />
      </View>
    );
  }

  if (syndromes.length === 0) {
    return (
      <EmptyState
        icon={<Icon name={TREND_LIST_TEXT.emptyIcon} size={48} color={colors.textTertiary} />}
        title={TREND_LIST_TEXT.emptyTitle}
        description={TREND_LIST_TEXT.emptyDesc}
      />
    );
  }

  return (
    <FlatList
      data={syndromes}
      keyExtractor={(item) => item.syndrome_id}
      renderItem={({ item }) => (
        <TouchableOpacity accessibilityRole="button"
          style={styles.item}
          onPress={() => onSelect?.(item)}
          activeOpacity={TREND_LIST_TEXT.activeOpacity}
          disabled={!onSelect}
        >
          <View style={styles.itemLeft}>
            <SyndromeTag name={item.name} severity={item.currentSeverity} size="sm" />
            <Text style={styles.occurrenceText}>
              {TREND_LIST_TEXT.occurrence(item.occurrenceCount)}
            </Text>
          </View>
          <View style={styles.itemRight}>
            <MiniTrendChart points={item.recentPoints} width={TREND_LIST_LAYOUT.chartWidth} height={TREND_LIST_LAYOUT.chartHeight} />
            <Text
              style={[
                styles.trendText,
                { color: getTrendColor(item.trend) },
              ]}
            >
              {getTrendLabel(item.trend)}
            </Text>
          </View>
        </TouchableOpacity>
      )}
      contentContainerStyle={styles.list}
      scrollEnabled={false}
    />
  );
}

function getStyles(colors: ThemeColors) {
  return StyleSheet.create({
  list: {
    gap: spacing.md,
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.bgApp,
    borderRadius: TREND_LIST_LAYOUT.itemBorderRadius,
    paddingHorizontal: TREND_LIST_LAYOUT.itemPaddingH,
    paddingVertical: TREND_LIST_LAYOUT.itemPaddingV,
    borderWidth: 1,
    borderColor: colors.borderSolid,
  },
  itemLeft: {
    gap: spacing.sm2,
  },
  occurrenceText: {
    fontSize: typography.md.fontSize,
    color: colors.textDisabled,
  },
  itemRight: {
    alignItems: 'flex-end',
    gap: spacing.sm,
  },
  trendText: {
    fontSize: typography.md.fontSize,
    fontWeight: '600',
  },
  loadingContainer: {
    paddingVertical: TREND_LIST_LAYOUT.loadingPaddingV,
  },
  });
}
