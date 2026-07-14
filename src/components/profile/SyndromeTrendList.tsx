import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
} from 'react-native';
import { MiniTrendChart } from '../diagnosis/MiniTrendChart';
import { SyndromeTag } from '../diagnosis/SyndromeTag';
import { EmptyState } from '../shared/EmptyState';
import {
  getTrendLabel,
  getTrendColor,
} from '@/services/syndrome-tracker.service';
import type { SyndromeTracked } from '@/services/syndrome-tracker.service';

interface SyndromeTrendListProps {
  syndromes: SyndromeTracked[];
  onSelect?: (syndrome: SyndromeTracked) => void;
  loading?: boolean;
}

export function SyndromeTrendList({ syndromes, onSelect, loading = false }: SyndromeTrendListProps) {
  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator color="#6366f1" />
      </View>
    );
  }

  if (syndromes.length === 0) {
    return (
      <EmptyState
        icon="📈"
        title="暂无症候追踪"
        description="完成几次诊断后，这里会显示你的问题变化趋势"
      />
    );
  }

  return (
    <FlatList
      data={syndromes}
      keyExtractor={(item) => item.syndrome_id}
      renderItem={({ item }) => (
        <TouchableOpacity
          style={styles.item}
          onPress={() => onSelect?.(item)}
          activeOpacity={0.7}
          disabled={!onSelect}
        >
          <View style={styles.itemLeft}>
            <SyndromeTag name={item.name} severity={item.currentSeverity} size="sm" />
            <Text style={styles.occurrenceText}>
              出现 {item.occurrenceCount} 次
            </Text>
          </View>
          <View style={styles.itemRight}>
            <MiniTrendChart points={item.recentPoints} width={70} height={26} />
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

const styles = StyleSheet.create({
  list: {
    gap: 8,
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#ffffff',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: '#e5e7eb',
  },
  itemLeft: {
    gap: 6,
  },
  occurrenceText: {
    fontSize: 12,
    color: '#9ca3af',
  },
  itemRight: {
    alignItems: 'flex-end',
    gap: 4,
  },
  trendText: {
    fontSize: 12,
    fontWeight: '600',
  },
  loadingContainer: {
    paddingVertical: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
