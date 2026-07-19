import { View, StyleSheet } from 'react-native';
import type { SyndromeTrendPoint } from '@/services/syndrome-tracker.service';
import type { Severity } from '@/types/db';
import { colors, radius } from '@/config/theme';

interface MiniTrendChartProps {
  points: SyndromeTrendPoint[];
  width?: number;
  height?: number;
}

const SEVERITY_HEIGHT: Record<Severity, number> = {
  L1: 8,
  L2: 16,
  L3: 24,
};

const SEVERITY_COLOR: Record<Severity, string> = {
  L1: colors.severity.L1,
  L2: colors.severity.L2,
  L3: colors.severity.L3,
};

/** 迷你趋势图布局常量 */
const TREND_LAYOUT = {
  defaultWidth: 80,
  defaultHeight: 28,
  barGap: 4,
  barMarginH: 2,
  barMinWidth: 6,
  emptyBarWidth: 60,
  emptyBarHeight: 4,
} as const;

export function MiniTrendChart({ points, width = TREND_LAYOUT.defaultWidth, height = TREND_LAYOUT.defaultHeight }: MiniTrendChartProps) {
  const displayPoints = points.length > 0 ? points : [];
  const barCount = Math.max(displayPoints.length, 1);
  const barWidth = width / barCount - TREND_LAYOUT.barGap;

  return (
    <View style={[styles.container, { width, height }]}>
      {displayPoints.length === 0 ? (
        <View style={styles.emptyBar} />
      ) : (
        displayPoints.map((point, index) => (
          <View
            key={index}
            style={[
              styles.bar,
              {
                height: SEVERITY_HEIGHT[point.severity],
                backgroundColor: SEVERITY_COLOR[point.severity],
                width: Math.max(barWidth, TREND_LAYOUT.barMinWidth),
                marginHorizontal: TREND_LAYOUT.barMarginH,
              },
            ]}
          />
        ))
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'center',
    gap: 0,
  },
  bar: {
    borderRadius: radius.xs,
    minWidth: TREND_LAYOUT.barMinWidth,
  },
  emptyBar: {
    width: TREND_LAYOUT.emptyBarWidth,
    height: TREND_LAYOUT.emptyBarHeight,
    backgroundColor: colors.borderSolid,
    borderRadius: radius.xs,
  },
});
