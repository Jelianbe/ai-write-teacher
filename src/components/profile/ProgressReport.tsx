import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Alert } from 'react-native';

interface ProgressReportProps {
  report: string;
  sessionId: string;
  onBack: () => void;
}

/**
 * 学习报告组件
 * 展示生成的文本报告，支持复制到剪贴板和系统分享
 */
export function ProgressReport({ report, sessionId: _sessionId, onBack }: ProgressReportProps) {
  const handleCopy = async () => {
    try {
      const { Clipboard } = await import('react-native');
      Clipboard.setString(report);
      Alert.alert('已复制', '报告内容已复制到剪贴板');
    } catch {
      Alert.alert('复制失败', '请手动选择并复制文本');
    }
  };

  const handleShare = async () => {
    try {
      const { Share } = await import('react-native');
      await Share.share({ message: report });
    } catch {
      // 用户取消分享，忽略
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={onBack} style={styles.headerButton}>
          <Text style={styles.backText}>← 返回</Text>
        </TouchableOpacity>
        <Text style={styles.title}>学习报告</Text>
        <View style={styles.headerActions}>
          <TouchableOpacity onPress={handleCopy} style={styles.iconButton}>
            <Text style={styles.iconText}>📋</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={handleShare} style={styles.iconButton}>
            <Text style={styles.iconText}>📤</Text>
          </TouchableOpacity>
        </View>
      </View>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={true}
      >
        <Text style={styles.reportText} selectable={true}>
          {report}
        </Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f9f8fb',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#ffffff',
    borderBottomWidth: 1,
    borderBottomColor: '#e5e7eb',
  },
  headerButton: {
    paddingVertical: 6,
    paddingRight: 12,
  },
  backText: {
    fontSize: 16,
    color: '#6366f1',
    fontWeight: '500',
  },
  title: {
    fontSize: 18,
    fontWeight: '600',
    color: '#1f2937',
  },
  headerActions: {
    flexDirection: 'row',
    gap: 8,
  },
  iconButton: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: '#f3f4f6',
    borderRadius: 8,
  },
  iconText: {
    fontSize: 18,
  },
  content: {
    padding: 20,
    paddingBottom: 40,
  },
  reportText: {
    fontSize: 14,
    color: '#374151',
    lineHeight: 24,
    fontFamily: undefined,
  },
});
