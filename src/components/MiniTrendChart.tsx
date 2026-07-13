import { View, StyleSheet } from 'react-native';
import type { SyndromeTrendPoint } from '../services/syndrome-tracker.service';
import type { Severity } from '../types/db';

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
  L1: '#22c55e',
  L2: '#f59e0b',
  L3: '#ef4444',
};

export function MiniTrendChart({ points, width = 80, height = 28 }: MiniTrendChartProps) {
  const displayPoints = points.length > 0 ? points : [];
  const barCount = Math.max(displayPoints.length, 1);
  const barWidth = width / barCount - 4;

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
                width: Math.max(barWidth, 6),
                marginHorizontal: 2,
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
    borderRadius: 2,
    minWidth: 6,
  },
  emptyBar: {
    width: 60,
    height: 4,
    backgroundColor: '#e5e7eb',
    borderRadius: 2,
  },
});
