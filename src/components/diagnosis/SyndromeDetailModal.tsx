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

interface SyndromeDetailModalProps {
  visible: boolean;
  syndrome: SyndromeTracked | null;
  onClose: () => void;
}

export function SyndromeDetailModal({ visible, syndrome, onClose }: SyndromeDetailModalProps) {
  if (!syndrome) return null;

  const points = syndrome.recentPoints || [];

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <TouchableOpacity
        style={styles.overlay}
        activeOpacity={1}
        onPress={onClose}
      >
        <TouchableOpacity
          style={styles.panel}
          activeOpacity={1}
          onPress={(e) => e.stopPropagation()}
        >
          <View style={styles.handle} />

          <View style={styles.header}>
            <SyndromeTag name={syndrome.name} severity={syndrome.currentSeverity} />
            <TouchableOpacity
              style={styles.closeButton}
              onPress={onClose}
              activeOpacity={0.7}
            >
              <Text style={styles.closeText}>✕</Text>
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
            <View style={styles.statsRow}>
              <View style={styles.statItem}>
                <Text style={styles.statValue}>{syndrome.occurrenceCount}</Text>
                <Text style={styles.statLabel}>出现次数</Text>
              </View>
              <View style={styles.statDivider} />
              <View style={styles.statItem}>
                <Text
                  style={[styles.statValue, { color: getTrendColor(syndrome.trend) }]}
                >
                  {getTrendLabel(syndrome.trend)}
                </Text>
                <Text style={styles.statLabel}>趋势</Text>
              </View>
              <View style={styles.statDivider} />
              <View style={styles.statItem}>
                <Text style={styles.statValue}>
                  {formatRelativeTime(syndrome.firstSeen)}
                </Text>
                <Text style={styles.statLabel}>首次发现</Text>
              </View>
            </View>

            <View style={styles.section}>
              <Text style={styles.sectionTitle}>趋势变化</Text>
              {points.length > 0 ? (
                <>
                  <View style={styles.chartContainer}>
                    <MiniTrendChart
                      points={points}
                      width={200}
                      height={60}
                    />
                  </View>
                  <View style={styles.chartLegend}>
                    <Text style={styles.legendText}>
                      最近 {points.length} 次诊断
                    </Text>
                  </View>
                </>
              ) : (
                <View style={styles.emptyState}>
                  <Text style={styles.emptyText}>暂无趋势数据</Text>
                </View>
              )}
            </View>

            <View style={styles.section}>
              <Text style={styles.sectionTitle}>诊断记录</Text>
              {points.length > 0 ? (
                points.map((point, index) => (
                  <View key={index} style={styles.recordItem}>
                    <View style={styles.recordDot}>
                      <View
                        style={[
                          styles.dot,
                          {
                            backgroundColor:
                              point.severity === 'L3'
                                ? '#ef4444'
                                : point.severity === 'L2'
                                ? '#f59e0b'
                                : '#22c55e',
                          },
                        ]}
                      />
                    </View>
                    <View style={styles.recordContent}>
                      <Text style={styles.recordSeverity}>
                        {point.severity === 'L3'
                          ? '严重'
                          : point.severity === 'L2'
                          ? '中等'
                          : '轻微'}
                      </Text>
                      <Text style={styles.recordTime}>
                        {formatRelativeTime(point.timestamp)}
                      </Text>
                    </View>
                  </View>
                ))
              ) : (
                <View style={styles.emptyState}>
                  <Text style={styles.emptyText}>暂无诊断记录</Text>
                </View>
              )}
            </View>
          </ScrollView>
        </TouchableOpacity>
      </TouchableOpacity>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
    justifyContent: 'flex-end',
  },
  panel: {
    backgroundColor: '#ffffff',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    maxHeight: '80%',
    paddingBottom: 32,
  },
  handle: {
    width: 36,
    height: 4,
    backgroundColor: '#d1d5db',
    borderRadius: 2,
    alignSelf: 'center',
    marginTop: 10,
    marginBottom: 4,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 12,
  },
  closeButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#f3f4f6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeText: {
    fontSize: 16,
    color: '#6b7280',
    fontWeight: '500',
  },
  content: {
    paddingHorizontal: 20,
  },
  statsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f9fafb',
    borderRadius: 12,
    paddingVertical: 16,
    marginVertical: 12,
  },
  statItem: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
  },
  statValue: {
    fontSize: 18,
    fontWeight: '700',
    color: '#1f2937',
  },
  statLabel: {
    fontSize: 12,
    color: '#6b7280',
  },
  statDivider: {
    width: 1,
    height: 32,
    backgroundColor: '#e5e7eb',
  },
  section: {
    marginVertical: 12,
    gap: 10,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: '#1f2937',
  },
  chartContainer: {
    alignItems: 'center',
    backgroundColor: '#f9fafb',
    borderRadius: 12,
    paddingVertical: 20,
  },
  chartLegend: {
    alignItems: 'center',
    marginTop: 4,
  },
  legendText: {
    fontSize: 12,
    color: '#9ca3af',
  },
  recordItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#f3f4f6',
  },
  recordDot: {
    paddingTop: 4,
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  recordContent: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  recordSeverity: {
    fontSize: 14,
    fontWeight: '500',
    color: '#374151',
  },
  recordTime: {
    fontSize: 12,
    color: '#9ca3af',
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 24,
    backgroundColor: '#f9fafb',
    borderRadius: 12,
  },
  emptyText: {
    fontSize: 14,
    color: '#9ca3af',
  },
});
