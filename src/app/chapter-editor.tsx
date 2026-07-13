import { useEffect, useState, useRef, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  TouchableOpacity,
  Alert,
  Modal,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useNetInfo } from '@react-native-community/netinfo';
import { getChapter, saveChapterContent, updateChapterTitle, getOrCreateSessionForManuscript } from '@/db/dao/basic-dao';

/** 长文本上限（字符数） */
const MAX_CONTENT_LENGTH = 10000;

/** 自动保存防抖时间（毫秒） */
const SAVE_DEBOUNCE_MS = 2000;

export default function ChapterEditorPage() {
  const { chapterId, title: initialTitle, manuscriptId } = useLocalSearchParams<{
    chapterId: string;
    title?: string;
    manuscriptId?: string;
  }>();
  const router = useRouter();
  const netInfo = useNetInfo();

  const [title, setTitle] = useState(initialTitle || '');
  const [content, setContent] = useState('');
  const [saving, setSaving] = useState(false);
  const [lastSaved, setLastSaved] = useState<Date | null>(null);
  const [showDiagnoseModal, setShowDiagnoseModal] = useState(false);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const isOffline = netInfo.isConnected === false;

  useEffect(() => {
    if (chapterId) {
      loadChapter();
    }
  }, [chapterId]);

  // 组件卸载时清理定时器
  useEffect(() => {
    return () => {
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
      }
    };
  }, []);

  const loadChapter = async () => {
    if (!chapterId) return;
    const ch = await getChapter(chapterId);
    if (ch) {
      setTitle(ch.title);
      setContent(ch.content);
    }
  };

  const scheduleSave = useCallback((newContent: string) => {
    setContent(newContent);

    // 离线时不自动保存
    if (isOffline) return;

    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
    }
    saveTimerRef.current = setTimeout(() => {
      saveContent(newContent);
    }, SAVE_DEBOUNCE_MS);
  }, [chapterId, isOffline]);

  const saveContent = async (text: string) => {
    if (!chapterId) return;
    setSaving(true);
    try {
      await saveChapterContent(chapterId, text);
      setLastSaved(new Date());
    } catch (e) {
      console.warn('保存失败', e);
    } finally {
      setSaving(false);
    }
  };

  const handleTitleChange = async (newTitle: string) => {
    setTitle(newTitle);
    if (!chapterId || isOffline) return;
    try {
      await updateChapterTitle(chapterId, newTitle);
    } catch (e) {
      console.warn('标题更新失败', e);
    }
  };

  const handleDiagnosePress = () => {
    // 检查内容长度
    if (content.trim().length < 100) {
      Alert.alert('内容太短', '请至少输入 100 字后再提交诊断');
      return;
    }
    if (content.length > MAX_CONTENT_LENGTH) {
      Alert.alert('内容超长', `当前 ${content.length} 字，超过 ${MAX_CONTENT_LENGTH} 字上限，请缩减后重试`);
      return;
    }
    setShowDiagnoseModal(true);
  };

  const handleConfirmDiagnose = async () => {
    setShowDiagnoseModal(false);
    if (!manuscriptId || !chapterId) {
      Alert.alert('错误', '缺少作品或章节信息');
      return;
    }

    try {
      // 先保存当前内容
      await saveContent(content);

      // 创建或获取会话
      const sessionId = await getOrCreateSessionForManuscript(manuscriptId, chapterId);

      // 跳转到对话页
      router.push({
        pathname: '/',
        params: { sessionId, startDiagnosis: 'true', chapterId },
      });
    } catch (e) {
      Alert.alert('失败', e instanceof Error ? e.message : '创建诊断对话失败');
    }
  };

  const wordCount = content.length;
  const isOverLimit = wordCount > MAX_CONTENT_LENGTH;

  const formatTime = (date: Date) => {
    return date.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={0}
    >
      {/* 顶部导航栏 */}
      <View style={styles.navBar}>
        <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
          <Text style={styles.backBtnText}>← 返回</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.diagnoseBtn, isOffline && styles.diagnoseBtnDisabled]}
          onPress={handleDiagnosePress}
          disabled={isOffline}
        >
          <Text style={styles.diagnoseBtnText}>提交诊断</Text>
        </TouchableOpacity>
      </View>

      {/* 离线提示 */}
      {isOffline && (
        <View style={styles.offlineBar}>
          <Text style={styles.offlineText}>⚠️ 当前离线，内容将在恢复网络后自动保存</Text>
        </View>
      )}

      {/* 标题和元信息 */}
      <View style={styles.header}>
        <TextInput
          style={styles.titleInput}
          value={title}
          onChangeText={handleTitleChange}
          placeholder="章节标题"
          placeholderTextColor="#9ca3af"
          editable={!isOffline}
        />
        <View style={styles.metaRow}>
          <Text style={[styles.wordCount, isOverLimit && styles.wordCountOverLimit]}>
            {wordCount} 字
            {isOverLimit && ` (超限 ${wordCount - MAX_CONTENT_LENGTH} 字)`}
          </Text>
          {saving && <Text style={styles.savingText}>保存中...</Text>}
          {!saving && lastSaved && <Text style={styles.savedText}>已保存 {formatTime(lastSaved)}</Text>}
        </View>
      </View>

      {/* 编辑器 */}
      <ScrollView
        style={styles.editorContainer}
        contentContainerStyle={styles.editorContent}
        keyboardDismissMode="interactive"
      >
        <TextInput
          style={styles.contentInput}
          value={content}
          onChangeText={scheduleSave}
          placeholder="开始写作..."
          placeholderTextColor="#9ca3af"
          multiline
          textAlignVertical="top"
          autoCapitalize="none"
          autoCorrect={false}
          spellCheck={false}
        />
      </ScrollView>

      {/* 确认诊断弹窗 */}
      <Modal
        visible={showDiagnoseModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowDiagnoseModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>提交诊断</Text>
            <Text style={styles.modalDesc}>
              将对「{title}」进行写作诊断分析。{'\n'}
              共 {wordCount} 字内容将被发送给 AI 教练。
            </Text>
            <View style={styles.modalButtons}>
              <TouchableOpacity
                style={[styles.modalBtn, styles.modalBtnCancel]}
                onPress={() => setShowDiagnoseModal(false)}
              >
                <Text style={styles.modalBtnCancelText}>取消</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalBtn, styles.modalBtnConfirm]}
                onPress={handleConfirmDiagnose}
              >
                <Text style={styles.modalBtnConfirmText}>开始诊断</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#ffffff',
  },
  navBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 8,
    backgroundColor: '#ffffff',
    borderBottomWidth: 1,
    borderBottomColor: '#e5e7eb',
  },
  backBtn: {
    paddingVertical: 6,
    paddingHorizontal: 12,
  },
  backBtnText: {
    fontSize: 15,
    color: '#6366f1',
    fontWeight: '500',
  },
  diagnoseBtn: {
    backgroundColor: '#6366f1',
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 8,
  },
  diagnoseBtnDisabled: {
    backgroundColor: '#d1d5db',
  },
  diagnoseBtnText: {
    fontSize: 14,
    color: '#ffffff',
    fontWeight: '600',
  },
  offlineBar: {
    backgroundColor: '#fef3c7',
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  offlineText: {
    fontSize: 13,
    color: '#92400e',
    textAlign: 'center',
  },
  header: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 8,
    backgroundColor: '#ffffff',
  },
  titleInput: {
    fontSize: 20,
    fontWeight: '600',
    color: '#1f2937',
    paddingVertical: 4,
  },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 4,
  },
  wordCount: {
    fontSize: 13,
    color: '#6b7280',
  },
  wordCountOverLimit: {
    color: '#ef4444',
    fontWeight: '500',
  },
  savingText: {
    fontSize: 12,
    color: '#6366f1',
  },
  savedText: {
    fontSize: 12,
    color: '#10b981',
  },
  editorContainer: {
    flex: 1,
  },
  editorContent: {
    padding: 16,
    minHeight: 400,
  },
  contentInput: {
    fontSize: 16,
    lineHeight: 24,
    color: '#1f2937',
    minHeight: 500,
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
    marginBottom: 12,
    textAlign: 'center',
  },
  modalDesc: {
    fontSize: 14,
    color: '#4b5563',
    lineHeight: 22,
    textAlign: 'center',
    marginBottom: 20,
  },
  modalButtons: {
    flexDirection: 'row',
    gap: 12,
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