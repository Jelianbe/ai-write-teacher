import { useMemo } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import type { DiagnosisRecord } from '@/services/progress-service';
import { spacing, radius, typography, useThemeColors, type ThemeColors } from '@/config/theme';

interface DiagnosisHistoryProps {
  records: DiagnosisRecord[];
}

const formatDate = (timestamp: number): string => {
  return new Date(timestamp * 1000).toLocaleString('zh-CN', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

export function DiagnosisHistory({ records }: DiagnosisHistoryProps) {
  const { colors } = useThemeColors();
  const styles = useMemo(() => getStyles(colors), [colors]);

  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>诊断历史</Text>
      {records.map((record, index) => (
        <View key={record.id} style={index === records.length - 1 ? styles.historyItemLast : styles.historyItem}>
          <View style={styles.historyLeft}>
            <Text style={styles.historyDate}>{formatDate(record.timestamp)}</Text>
            <Text style={styles.historyConfidence}>置信度 {Math.round(record.confidence * 100)}%</Text>
          </View>
          <View style={styles.historyRight}>
            <Text style={styles.historyCount}>{record.syndromeCount}</Text>
            <Text style={styles.historyCountLabel}>症候</Text>
          </View>
        </View>
      ))}
    </View>
  );
}

function getStyles(colors: ThemeColors) {
  return StyleSheet.create({
  section: {
    backgroundColor: colors.bgCard,
    borderRadius: radius.xl,
    padding: spacing.lg,
    marginBottom: spacing.lg,
  },
  sectionTitle: {
    fontSize: typography.bodyBase.fontSize,
    fontWeight: '600',
    color: colors.textPrimary,
    marginBottom: spacing.base,
  },
  historyItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: spacing.base,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSolid,
  },
  historyItemLast: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: spacing.base,
  },
  historyLeft: {
    flex: 1,
  },
  historyDate: {
    fontSize: typography.base.fontSize,
    color: colors.textPrimary,
    fontWeight: '500',
    marginBottom: spacing.xs,
  },
  historyConfidence: {
    fontSize: typography.md.fontSize,
    color: colors.textTertiary,
  },
  historyRight: {
    alignItems: 'center',
  },
  historyCount: {
    fontSize: typography.headingSm.fontSize,
    fontWeight: '700',
    color: colors.brand,
  },
  historyCountLabel: {
    fontSize: typography.sm.fontSize,
    color: colors.textDisabled,
  },
  });
}
