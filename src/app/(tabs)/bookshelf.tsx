import { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Modal,
  TextInput,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useChatStore } from '@/store/chat-store';
import { ProgressCard } from '@/components/profile/ProgressCard';
import { getProgressSummary } from '@/services/progress-service';
import type { ProgressSummary } from '@/services/progress-service';
import { listManuscripts, createManuscript } from '@/db/dao/basic-dao';
import type { Manuscript } from '@/types/db';
import { EmptyState } from '@/components/shared/EmptyState';
import { perf } from '@/services/performance';

export default function BookshelfPage() {
  const router = useRouter();
  const { currentSessionId } = useChatStore();
  const [progress, setProgress] = useState<ProgressSummary | null>(null);
  const [manuscripts, setManuscripts] = useState<Manuscript[]>([]);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [newGenre, setNewGenre] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (currentSessionId) {
      loadProgress();
    }
    loadManuscripts();
  }, [currentSessionId]);

  const loadProgress = async () => {
    if (!currentSessionId) return;
    try {
      const summary = await getProgressSummary(currentSessionId);
      setProgress(summary);
    } catch (e) {
      console.warn('加载进度失败', e);
    }
  };

  const loadManuscripts = async () => {
    setLoading(true);
    const perfMark = 'bookshelf:loadManuscripts';
    perf.mark(perfMark);
    try {
      const list = await listManuscripts();
      setManuscripts(list);
    } catch (e) {
      Alert.alert('加载失败', e instanceof Error ? e.message : '请稍后重试');
    } finally {
      setLoading(false);
      perf.measure('bookshelf:loadManuscripts', perfMark);
    }
  };

  const handleProgressPress = () => {
    if (!currentSessionId) return;
    router.push({ pathname: '/progress-detail', params: { sessionId: currentSessionId } });
  };

  const handleCreateManuscript = async () => {
    if (!newTitle.trim()) {
      Alert.alert('提示', '请输入作品标题');
      return;
    }
    try {
      await createManuscript({
        title: newTitle.trim(),
        description: newDescription.trim() || undefined,
        genre: newGenre.trim() || undefined,
      });
      setShowCreateModal(false);
      setNewTitle('');
      setNewDescription('');
      setNewGenre('');
      loadManuscripts();
    } catch (e) {
      Alert.alert('失败', e instanceof Error ? e.message : '创建失败');
    }
  };

  const handleManuscriptPress = (manuscript: Manuscript) => {
    const href = `/manuscript-detail?manuscriptId=${encodeURIComponent(manuscript.id)}&title=${encodeURIComponent(manuscript.title)}`;
    router.push(href as any);
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>书架</Text>
        <Text style={styles.subtitle}>我的作品</Text>
      </View>

      {progress ? (
        <ProgressCard summary={progress} onPress={handleProgressPress} />
      ) : null}

      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>作品列表</Text>
        <TouchableOpacity style={styles.addButton} onPress={() => setShowCreateModal(true)}>
          <Text style={styles.addButtonText}>+ 新建</Text>
        </TouchableOpacity>
      </View>

      {loading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator color="#6366f1" />
        </View>
      ) : manuscripts.length === 0 ? (
        <EmptyState
          icon="📚"
          title="还没有作品"
          description="点击「新建」创建你的第一部作品"
          ctaText="新建作品"
          onCtaPress={() => setShowCreateModal(true)}
        />
      ) : (
        manuscripts.map((m) => (
          <TouchableOpacity
            key={m.id}
            style={styles.manuscriptCard}
            onPress={() => handleManuscriptPress(m)}
          >
            <Text style={styles.manuscriptTitle}>{m.title}</Text>
            {m.description ? (
              <Text style={styles.manuscriptDesc} numberOfLines={2}>{m.description}</Text>
            ) : null}
            <View style={styles.manuscriptMeta}>
              {m.genre ? <Text style={styles.manuscriptGenre}>{m.genre}</Text> : null}
            </View>
          </TouchableOpacity>
        ))
      )}

      <Modal
        visible={showCreateModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowCreateModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>新建作品</Text>

            <Text style={styles.inputLabel}>标题</Text>
            <TextInput
              style={styles.textInput}
              value={newTitle}
              onChangeText={setNewTitle}
              placeholder="输入作品标题"
              placeholderTextColor="#9ca3af"
              autoFocus
            />

            <Text style={styles.inputLabel}>简介</Text>
            <TextInput
              style={[styles.textInput, styles.textArea]}
              value={newDescription}
              onChangeText={setNewDescription}
              placeholder="一句话介绍你的作品"
              placeholderTextColor="#9ca3af"
              multiline
              numberOfLines={3}
            />

            <Text style={styles.inputLabel}>类型</Text>
            <TextInput
              style={styles.textInput}
              value={newGenre}
              onChangeText={setNewGenre}
              placeholder="如：奇幻、都市、言情"
              placeholderTextColor="#9ca3af"
            />

            <View style={styles.modalButtons}>
              <TouchableOpacity
                style={[styles.modalBtn, styles.modalBtnCancel]}
                onPress={() => setShowCreateModal(false)}
              >
                <Text style={styles.modalBtnCancelText}>取消</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalBtn, styles.modalBtnConfirm]}
                onPress={handleCreateManuscript}
              >
                <Text style={styles.modalBtnConfirmText}>创建</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    padding: 16,
    backgroundColor: '#f9f8fb',
    paddingBottom: 32,
  },
  header: {
    marginBottom: 24,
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
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#1f2937',
  },
  addButton: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: '#6366f1',
    borderRadius: 8,
  },
  addButtonText: {
    fontSize: 14,
    color: '#ffffff',
    fontWeight: '500',
  },
  emptyState: {
    padding: 32,
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderRadius: 16,
  },
  loadingContainer: {
    padding: 40,
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 16,
    color: '#6b7280',
    marginBottom: 4,
  },
  emptyHint: {
    fontSize: 14,
    color: '#9ca3af',
  },
  manuscriptCard: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
  },
  manuscriptTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1f2937',
    marginBottom: 4,
  },
  manuscriptDesc: {
    fontSize: 14,
    color: '#6b7280',
    lineHeight: 20,
    marginBottom: 8,
  },
  manuscriptMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  manuscriptGenre: {
    fontSize: 12,
    color: '#6366f1',
    backgroundColor: '#eef2ff',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 4,
    overflow: 'hidden',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    padding: 20,
  },
  modalContent: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 20,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#1f2937',
    marginBottom: 16,
    textAlign: 'center',
  },
  inputLabel: {
    fontSize: 14,
    fontWeight: '500',
    color: '#374151',
    marginBottom: 6,
    marginTop: 8,
  },
  textInput: {
    borderWidth: 1,
    borderColor: '#e5e7eb',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 14,
    color: '#1f2937',
    backgroundColor: '#f9fafb',
  },
  textArea: {
    minHeight: 72,
    textAlignVertical: 'top',
  },
  modalButtons: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 20,
  },
  modalBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
  },
  modalBtnCancel: {
    backgroundColor: '#f3f4f6',
  },
  modalBtnCancelText: {
    fontSize: 15,
    color: '#374151',
    fontWeight: '500',
  },
  modalBtnConfirm: {
    backgroundColor: '#6366f1',
  },
  modalBtnConfirmText: {
    fontSize: 15,
    color: '#ffffff',
    fontWeight: '500',
  },
});