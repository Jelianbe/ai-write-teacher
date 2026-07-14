import { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
} from 'react-native';
import { useRouter } from 'expo-router';
import DbTestPanel from '@/components/dev/DbTestPanel';
import ApiConfigPanel from '@/components/dev/ApiConfigPanel';
import DevToolPanel from '@/components/dev/DevToolPanel';
import DiagnosisPickerModal from '@/components/dev/DiagnosisPickerModal';

export default function AppsPage() {
  const router = useRouter();
  const [showDevPanel, setShowDevPanel] = useState(false);
  const [showDiagnosisPicker, setShowDiagnosisPicker] = useState(false);

  const handleOpenDiagnosisPicker = () => {
    setShowDiagnosisPicker(true);
  };

  return (
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      <View style={styles.header}>
        <Text style={styles.title}>应用</Text>
        <Text style={styles.subtitle}>写作辅助工具箱</Text>
      </View>

      {/* 工具箱入口 */}
      <View style={styles.toolboxSection}>
        <Text style={styles.sectionTitle}>写作工具</Text>
        
        <TouchableOpacity style={styles.toolCard} onPress={handleOpenDiagnosisPicker}>
          <View style={styles.toolIcon}>
            <Text style={styles.toolIconText}>🔍</Text>
          </View>
          <View style={styles.toolInfo}>
            <Text style={styles.toolName}>写作诊断</Text>
            <Text style={styles.toolDesc}>选择章节，AI 分析写作问题</Text>
          </View>
          <Text style={styles.toolArrow}>›</Text>
        </TouchableOpacity>

        <TouchableOpacity style={[styles.toolCard, styles.toolCardDisabled]}>
          <View style={styles.toolIcon}>
            <Text style={styles.toolIconText}>✨</Text>
          </View>
          <View style={styles.toolInfo}>
            <Text style={styles.toolName}>智能续写</Text>
            <Text style={styles.toolDesc}>AI 帮你延续故事（即将上线）</Text>
          </View>
          <Text style={styles.toolBadge}>开发中</Text>
        </TouchableOpacity>

        <TouchableOpacity style={[styles.toolCard, styles.toolCardDisabled]}>
          <View style={styles.toolIcon}>
            <Text style={styles.toolIconText}>📋</Text>
          </View>
          <View style={styles.toolInfo}>
            <Text style={styles.toolName}>大纲规划</Text>
            <Text style={styles.toolDesc}>AI 协助梳理故事结构（即将上线）</Text>
          </View>
          <Text style={styles.toolBadge}>开发中</Text>
        </TouchableOpacity>

        <TouchableOpacity style={[styles.toolCard, styles.toolCardDisabled]}>
          <View style={styles.toolIcon}>
            <Text style={styles.toolIconText}>🎭</Text>
          </View>
          <View style={styles.toolInfo}>
            <Text style={styles.toolName}>角色卡生成</Text>
            <Text style={styles.toolDesc}>AI 帮你完善角色设定（即将上线）</Text>
          </View>
          <Text style={styles.toolBadge}>开发中</Text>
        </TouchableOpacity>
      </View>

      {/* 快捷入口 */}
      <View style={styles.quickSection}>
        <Text style={styles.sectionTitle}>快捷入口</Text>
        
        <TouchableOpacity style={styles.quickCard} onPress={() => router.push('/bookshelf')}>
          <Text style={styles.quickIcon}>📚</Text>
          <Text style={styles.quickName}>书架</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.quickCard} onPress={() => router.push('/')}>
          <Text style={styles.quickIcon}>💬</Text>
          <Text style={styles.quickName}>对话</Text>
        </TouchableOpacity>
      </View>

      {/* 开发者区域（可折叠） */}
      <TouchableOpacity 
        style={styles.devToggle} 
        onPress={() => setShowDevPanel(!showDevPanel)}
      >
        <Text style={styles.devToggleText}>
          {showDevPanel ? '▼ 开发者工具' : '▶ 开发者工具'}
        </Text>
      </TouchableOpacity>

      {showDevPanel && (
        <View style={styles.devPanel}>
          <DbTestPanel />
          <ApiConfigPanel />
          <DevToolPanel />
        </View>
      )}

      {/* 写作诊断选择弹窗 */}
      <DiagnosisPickerModal
        visible={showDiagnosisPicker}
        onClose={() => setShowDiagnosisPicker(false)}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 16,
    paddingBottom: 120,
    backgroundColor: '#f9f8fb',
  },
  header: {
    marginBottom: 20,
  },
  title: {
    fontSize: 28,
    fontWeight: '700',
    color: '#1f2937',
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 16,
    color: '#6b7280',
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#374151',
    marginBottom: 12,
  },
  toolboxSection: {
    marginBottom: 20,
  },
  toolCard: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
  },
  toolCardDisabled: {
    opacity: 0.6,
  },
  toolIcon: {
    width: 44,
    height: 44,
    borderRadius: 10,
    backgroundColor: '#eef2ff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  toolIconText: {
    fontSize: 20,
  },
  toolInfo: {
    flex: 1,
    marginLeft: 12,
  },
  toolName: {
    fontSize: 15,
    fontWeight: '600',
    color: '#1f2937',
    marginBottom: 2,
  },
  toolDesc: {
    fontSize: 13,
    color: '#6b7280',
  },
  toolArrow: {
    fontSize: 20,
    color: '#9ca3af',
  },
  toolBadge: {
    fontSize: 12,
    color: '#6b7280',
    backgroundColor: '#f3f4f6',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  quickSection: {
    marginBottom: 20,
  },
  quickCard: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    padding: 14,
    marginRight: 12,
    width: 100,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
  },
  quickIcon: {
    fontSize: 24,
    marginBottom: 6,
  },
  quickName: {
    fontSize: 14,
    fontWeight: '500',
    color: '#374151',
  },
  devToggle: {
    backgroundColor: '#f3f4f6',
    borderRadius: 8,
    paddingVertical: 10,
    paddingHorizontal: 14,
    marginBottom: 12,
  },
  devToggleText: {
    fontSize: 14,
    color: '#6b7280',
    fontWeight: '500',
  },
  devPanel: {
    marginBottom: 20,
  },
});
