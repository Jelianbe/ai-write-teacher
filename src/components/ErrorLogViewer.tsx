import { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  FlatList,
  Modal,
} from 'react-native';
import {
  queryErrorLogs,
  clearAllErrorLogs,
  getErrorLogStats,
  type ErrorLogEntry,
} from '@/services/error-logger';

interface Props {
  visible: boolean;
  onClose: () => void;
}

const LEVEL_COLORS: Record<string, string> = {
  debug: '#6b7280',
  info: '#3b82f6',
  warn: '#f59e0b',
  error: '#ef4444',
  fatal: '#dc2626',
};

const CATEGORY_LABELS: Record<string, string> = {
  general: '通用',
  api: 'API',
  database: '数据库',
  render: '渲染',
  network: '网络',
  skill: 'Skill',
  validation: '校验',
};

export function ErrorLogViewer({ visible, onClose }: Props) {
  const [logs, setLogs] = useState<ErrorLogEntry[]>([]);
  const [stats, setStats] = useState<{ level: string; count: number }[]>([]);
  const [selectedLevel, setSelectedLevel] = useState<string | null>(null);

  const loadLogs = useCallback(async () => {
    const data = await queryErrorLogs({
      level: selectedLevel as any,
      limit: 100,
    });
    setLogs(data);

    const statsData = await getErrorLogStats();
    setStats(statsData);
  }, [selectedLevel]);

  useEffect(() => {
    if (visible) {
      loadLogs();
    }
  }, [visible, loadLogs]);

  const handleClear = async () => {
    await clearAllErrorLogs();
    loadLogs();
  };

  const renderItem = ({ item }: { item: ErrorLogEntry }) => (
    <View style={styles.logItem}>
      <View style={styles.logHeader}>
        <View
          style={[
            styles.levelBadge,
            { backgroundColor: LEVEL_COLORS[item.level] || '#6b7280' },
          ]}
        >
          <Text style={styles.levelText}>{item.level.toUpperCase()}</Text>
        </View>
        <Text style={styles.categoryText}>
          {CATEGORY_LABELS[item.category] || item.category}
        </Text>
        <Text style={styles.timeText}>
          {new Date(item.created_at * 1000).toLocaleString()}
        </Text>
      </View>
      <Text style={styles.messageText} numberOfLines={2}>
        {item.message}
      </Text>
      {item.context && (
        <Text style={styles.contextText} numberOfLines={1}>
          {JSON.stringify(item.context)}
        </Text>
      )}
    </View>
  );

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.title}>错误日志</Text>
          <TouchableOpacity onPress={onClose}>
            <Text style={styles.closeButton}>关闭</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.statsRow}>
          {stats.map(s => (
            <TouchableOpacity
              key={s.level}
              style={[
                styles.statBadge,
                selectedLevel === s.level && styles.statBadgeActive,
              ]}
              onPress={() =>
                setSelectedLevel(selectedLevel === s.level ? null : s.level)
              }
            >
              <Text
                style={[
                  styles.statText,
                  { color: LEVEL_COLORS[s.level] || '#6b7280' },
                ]}
              >
                {s.level}: {s.count}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <FlatList
          data={logs}
          renderItem={renderItem}
          keyExtractor={item => item.id}
          contentContainerStyle={styles.list}
        />

        <TouchableOpacity style={styles.clearButton} onPress={handleClear}>
          <Text style={styles.clearButtonText}>清空日志</Text>
        </TouchableOpacity>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f9f8fb',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    backgroundColor: '#ffffff',
    borderBottomWidth: 1,
    borderBottomColor: '#e5e7eb',
  },
  title: {
    fontSize: 18,
    fontWeight: '600',
    color: '#1f2937',
  },
  closeButton: {
    fontSize: 15,
    color: '#6366f1',
  },
  statsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    padding: 12,
    gap: 8,
  },
  statBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    backgroundColor: '#f3f4f6',
    borderRadius: 12,
  },
  statBadgeActive: {
    backgroundColor: '#e0e7ff',
  },
  statText: {
    fontSize: 12,
    fontWeight: '500',
  },
  list: {
    padding: 12,
  },
  logItem: {
    backgroundColor: '#ffffff',
    borderRadius: 10,
    padding: 12,
    marginBottom: 8,
  },
  logHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 6,
  },
  levelBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    marginRight: 8,
  },
  levelText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#ffffff',
  },
  categoryText: {
    fontSize: 12,
    color: '#6b7280',
    marginRight: 8,
  },
  timeText: {
    fontSize: 11,
    color: '#9ca3af',
  },
  messageText: {
    fontSize: 13,
    color: '#1f2937',
    lineHeight: 18,
  },
  contextText: {
    fontSize: 11,
    color: '#9ca3af',
    marginTop: 4,
  },
  clearButton: {
    margin: 16,
    padding: 12,
    backgroundColor: '#fee2e2',
    borderRadius: 10,
    alignItems: 'center',
  },
  clearButtonText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#dc2626',
  },
});
