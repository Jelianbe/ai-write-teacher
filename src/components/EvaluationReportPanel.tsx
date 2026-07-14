import { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Animated,
} from 'react-native';
import { colors } from '@/config/theme';
import type { EvaluationData, EvaluationTrend } from '../types/display';

interface EvaluationReportPanelProps {
  evaluation: EvaluationData;
  onDismiss?: () => void;
}

export function EvaluationReportPanel({
  evaluation,
  onDismiss,
}: EvaluationReportPanelProps) {
  const [expanded, setExpanded] = useState(true);
  const expandAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    Animated.timing(expandAnim, {
      toValue: expanded ? 1 : 0,
      duration: 280,
      useNativeDriver: true,
    }).start();
  }, [expanded, expandAnim]);

  const getTrendIcon = (trend: EvaluationTrend) => {
    switch (trend) {
      case 'improving':
        return '📈';
      case 'worsening':
        return '📉';
      case 'stable':
        return '➡️';
      default:
        return '📊';
    }
  };

  const getTrendColor = (trend: EvaluationTrend) => {
    switch (trend) {
      case 'improving':
        return colors.success;
      case 'worsening':
        return colors.danger;
      case 'stable':
        return colors.warning;
      default:
        return colors.info;
    }
  };

  const getTrendLabel = (trend: EvaluationTrend) => {
    switch (trend) {
      case 'improving':
        return '改善';
      case 'worsening':
        return '恶化';
      case 'stable':
        return '稳定';
      default:
        return '未知';
    }
  };

  const passRatePercent = Math.round(evaluation.passRate * 100);

  return (
    <View style={styles.card}>
      <TouchableOpacity
        style={styles.header}
        onPress={() => setExpanded(!expanded)}
        activeOpacity={0.7}
      >
        <View style={styles.headerLeft}>
          <Text style={styles.headerIcon}>{getTrendIcon(evaluation.trend)}</Text>
          <View style={styles.trendBadge}>
            <Text style={[styles.trendLabel, { color: getTrendColor(evaluation.trend) }]}>
              {getTrendLabel(evaluation.trend)}
            </Text>
          </View>
        </View>
        <View style={styles.headerRight}>
          <Text style={styles.headerMeta}>
            达标率 {passRatePercent}%
          </Text>
          <Animated.Text
            style={[
              styles.expandIcon,
              {
                transform: [{
                  rotate: expandAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: ['0deg', '180deg'],
                  }),
                }],
              },
            ]}
          >
            ▾
          </Animated.Text>
        </View>
      </TouchableOpacity>

      {expanded && (
        <Animated.View style={[styles.details, { opacity: expandAnim }]}>
          <View style={styles.statsRow}>
            <View style={styles.statItem}>
              <Text style={styles.statValue}>{evaluation.trainingCount}</Text>
              <Text style={styles.statLabel}>训练次数</Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.statItem}>
              <Text style={styles.statValue}>{passRatePercent}%</Text>
              <Text style={styles.statLabel}>达标率</Text>
            </View>
            {evaluation.severityDelta !== undefined && (
              <>
                <View style={styles.statDivider} />
                <View style={styles.statItem}>
                  <Text style={[
                    styles.statValue,
                    evaluation.severityDelta < 0 && { color: colors.success },
                    evaluation.severityDelta > 0 && { color: colors.danger },
                  ]}>
                    {evaluation.severityDelta > 0 ? `+${evaluation.severityDelta}` : evaluation.severityDelta}
                  </Text>
                  <Text style={styles.statLabel}>严重度变化</Text>
                </View>
              </>
            )}
          </View>

          <Text style={styles.summaryText}>{evaluation.summaryText}</Text>

          {evaluation.syndromeDetails && evaluation.syndromeDetails.length > 0 && (
            <View style={styles.detailsSection}>
              <Text style={styles.detailsTitle}>症候明细</Text>
              {evaluation.syndromeDetails.map((detail) => (
                <View key={detail.syndromeId} style={styles.syndromeItem}>
                  <View style={styles.syndromeHeader}>
                    <Text style={styles.syndromeName}>{detail.syndromeName}</Text>
                    <Text style={[
                      styles.syndromeTrend,
                      { color: getTrendColor(detail.trend) }
                    ]}>
                      {getTrendLabel(detail.trend)}
                    </Text>
                  </View>
                  <Text style={styles.syndromeMeta}>
                    达标 {detail.passCount}/{detail.totalCount} · 严重度 {detail.currentSeverity}
                  </Text>
                </View>
              ))}
            </View>
          )}

          <View style={styles.footer}>
            <TouchableOpacity
              style={styles.dismissButton}
              onPress={onDismiss}
              activeOpacity={0.7}
            >
              <Text style={styles.dismissText}>关闭</Text>
            </TouchableOpacity>
          </View>
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    marginTop: 8,
    marginBottom: 4,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerIcon: {
    fontSize: 18,
  },
  trendBadge: {
    backgroundColor: '#f3f4f6',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  trendLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  headerMeta: {
    fontSize: 12,
    color: '#6b7280',
    fontWeight: '500',
  },
  expandIcon: {
    fontSize: 12,
    color: '#9ca3af',
  },
  details: {
    borderTopWidth: 1,
    borderTopColor: '#f0f0f0',
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  statsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  statItem: {
    flex: 1,
    alignItems: 'center',
  },
  statValue: {
    fontSize: 20,
    fontWeight: '700',
    color: '#1f2937',
  },
  statLabel: {
    fontSize: 11,
    color: '#6b7280',
    marginTop: 2,
  },
  statDivider: {
    width: 1,
    height: 30,
    backgroundColor: '#e5e7eb',
  },
  summaryText: {
    fontSize: 13,
    color: '#4b5563',
    lineHeight: 19,
    marginBottom: 12,
  },
  detailsSection: {
    marginTop: 8,
    gap: 8,
  },
  detailsTitle: {
    fontSize: 12,
    fontWeight: '600',
    color: '#4b5563',
    marginBottom: 4,
  },
  syndromeItem: {
    backgroundColor: '#f9fafb',
    padding: 10,
    borderRadius: 8,
    gap: 4,
  },
  syndromeHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  syndromeName: {
    fontSize: 13,
    fontWeight: '600',
    color: '#1f2937',
  },
  syndromeTrend: {
    fontSize: 12,
    fontWeight: '600',
  },
  syndromeMeta: {
    fontSize: 11,
    color: '#6b7280',
  },
  footer: {
    marginTop: 12,
    alignItems: 'center',
  },
  dismissButton: {
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  dismissText: {
    fontSize: 13,
    color: '#6b7280',
    fontWeight: '500',
  },
});