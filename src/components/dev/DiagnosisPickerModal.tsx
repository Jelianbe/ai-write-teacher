import { useState, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Modal,
  ScrollView,
  Alert,
} from 'react-native';
import { useRouter } from 'expo-router';
import { listManuscripts, listChapters } from '@/db/dao/basic-dao';
import type { Manuscript, Chapter } from '@/types/db';

interface DiagnosisPickerModalProps {
  visible: boolean;
  onClose: () => void;
}

export default function DiagnosisPickerModal({ visible, onClose }: DiagnosisPickerModalProps) {
  const router = useRouter();
  const [manuscripts, setManuscripts] = useState<Manuscript[]>([]);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [chaptersMap, setChaptersMap] = useState<Record<string, Chapter[]>>({});

  useEffect(() => {
    if (visible) {
      loadManuscriptsForDiagnosis();
    }
  }, [visible]);

  const loadManuscriptsForDiagnosis = async () => {
    const list = await listManuscripts();
    setManuscripts(list);
  };

  const handleToggleExpand = async (manuscriptId: string) => {
    if (expandedId === manuscriptId) {
      setExpandedId(null);
      return;
    }
    setExpandedId(manuscriptId);
    if (!chaptersMap[manuscriptId]) {
      const chapters = await listChapters(manuscriptId);
      setChaptersMap((prev) => ({ ...prev, [manuscriptId]: chapters }));
    }
  };

  const handleStartDiagnosis = async (manuscriptId: string, chapter: Chapter) => {
    onClose();
    
    if (chapter.content.trim().length < 100) {
      Alert.alert('内容太短', '章节内容少于 100 字，请先编辑章节');
      return;
    }

    router.push({
      pathname: '/',
      params: {
        startDiagnosis: 'true',
        chapterId: chapter.id,
        manuscriptId,
      },
    });
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <TouchableOpacity
        style={styles.modalOverlay}
        activeOpacity={1}
        onPress={onClose}
      >
        <TouchableOpacity
          style={styles.modalContent}
          activeOpacity={1}
          onPress={(e) => e.stopPropagation()}
        >
          <View style={styles.modalHandle} />
          <Text style={styles.modalTitle}>选择要诊断的章节</Text>
          <Text style={styles.modalSubtitle}>选择一个章节进行写作分析</Text>

          {manuscripts.length === 0 ? (
            <View style={styles.modalEmpty}>
              <Text style={styles.modalEmptyText}>还没有作品</Text>
              <TouchableOpacity onPress={() => { onClose(); router.push('/bookshelf'); }}>
                <Text style={styles.modalEmptyLink}>去书架创建 →</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <ScrollView style={styles.modalList}>
              {manuscripts.map((m) => (
                <View key={m.id}>
                  <TouchableOpacity
                    style={styles.modalManuscriptRow}
                    onPress={() => handleToggleExpand(m.id)}
                  >
                    <Text style={styles.modalManuscriptTitle}>{m.title}</Text>
                    <Text style={styles.modalChevron}>{expandedId === m.id ? '▼' : '▶'}</Text>
                  </TouchableOpacity>

                  {expandedId === m.id && (
                    <View style={styles.modalChapterList}>
                      {chaptersMap[m.id]?.length === 0 ? (
                        <Text style={styles.modalNoChapters}>暂无章节</Text>
                      ) : (
                        chaptersMap[m.id]?.map((ch) => (
                          <TouchableOpacity
                            key={ch.id}
                            style={styles.modalChapterRow}
                            onPress={() => handleStartDiagnosis(m.id, ch)}
                          >
                            <View style={styles.modalChapterInfo}>
                              <Text style={styles.modalChapterTitle} numberOfLines={1}>{ch.title}</Text>
                              <Text style={styles.modalChapterWords}>{ch.word_count} 字</Text>
                            </View>
                            <Text style={styles.modalChapterArrow}>›</Text>
                          </TouchableOpacity>
                        ))
                      )}
                    </View>
                  )}
                </View>
              ))}
            </ScrollView>
          )}

          <TouchableOpacity style={styles.modalCancelBtn} onPress={onClose}>
            <Text style={styles.modalCancelText}>取消</Text>
          </TouchableOpacity>
        </TouchableOpacity>
      </TouchableOpacity>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: '#ffffff',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingTop: 8,
    paddingBottom: 24,
    maxHeight: '75%',
  },
  modalHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#e5e7eb',
    alignSelf: 'center',
    marginBottom: 12,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#1f2937',
    textAlign: 'center',
    marginBottom: 4,
  },
  modalSubtitle: {
    fontSize: 14,
    color: '#6b7280',
    textAlign: 'center',
    marginBottom: 16,
    paddingHorizontal: 16,
  },
  modalList: {
    maxHeight: 400,
    paddingHorizontal: 16,
  },
  modalManuscriptRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#f3f4f6',
  },
  modalManuscriptTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: '#1f2937',
  },
  modalChevron: {
    fontSize: 12,
    color: '#9ca3af',
  },
  modalChapterList: {
    backgroundColor: '#f9fafb',
    paddingLeft: 16,
  },
  modalNoChapters: {
    padding: 16,
    fontSize: 13,
    color: '#9ca3af',
  },
  modalChapterRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#e5e7eb',
  },
  modalChapterInfo: {
    flex: 1,
  },
  modalChapterTitle: {
    fontSize: 14,
    color: '#374151',
    marginBottom: 2,
  },
  modalChapterWords: {
    fontSize: 12,
    color: '#9ca3af',
  },
  modalChapterArrow: {
    fontSize: 18,
    color: '#6366f1',
  },
  modalEmpty: {
    padding: 32,
    alignItems: 'center',
  },
  modalEmptyText: {
    fontSize: 15,
    color: '#6b7280',
    marginBottom: 8,
  },
  modalEmptyLink: {
    fontSize: 14,
    color: '#6366f1',
    fontWeight: '500',
  },
  modalCancelBtn: {
    marginHorizontal: 16,
    marginTop: 12,
    paddingVertical: 14,
    backgroundColor: '#f3f4f6',
    borderRadius: 10,
    alignItems: 'center',
  },
  modalCancelText: {
    fontSize: 15,
    color: '#374151',
    fontWeight: '500',
  },
});
