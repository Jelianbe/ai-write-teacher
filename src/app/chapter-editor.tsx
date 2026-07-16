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
import { getChapter, saveChapterContent, updateChapterTitle, getOrCreateSessionForManuscript, updateChapterDiagnosedAt } from '@/db/dao/basic-dao';
import { useBookStore } from '@/store/book-store';
import { DiagnosisFloatingPanel } from '@/components/diagnosis/DiagnosisFloatingPanel';
import type { DiagnosisItem } from '@/components/diagnosis/DiagnosisFloatingPanel';
import { colors, spacing, radius, typography } from '@/config/theme';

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
  const { updateChapterInfo, refreshChapterDiagnosis, chapterDiagnoses } = useBookStore();

  const [title, setTitle] = useState(initialTitle || '');
  const [content, setContent] = useState('');
  const [saving, setSaving] = useState(false);
  const [lastSaved, setLastSaved] = useState<Date | null>(null);
  const [showDiagnoseModal, setShowDiagnoseModal] = useState(false);
  const [selectedDiagnosis, setSelectedDiagnosis] = useState<DiagnosisItem | null>(null);
  const [showDiagnosisPanel, setShowDiagnosisPanel] = useState(false);
  const [diagnosisCounts, setDiagnosisCounts] = useState<{ L1: number; L2: number; L3: number }>({ L1: 0, L2: 0, L3: 0 });
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const undoStackRef = useRef<string[]>([]);

  const isOffline = netInfo.isConnected === false;

  useEffect(() => {
    if (chapterId) {
      loadChapter();
    }
  }, [chapterId]);

  // 从 book-store 同步诊断计数
  useEffect(() => {
    if (!chapterId) return;
    const snapshot = chapterDiagnoses[chapterId];
    if (snapshot) {
      setDiagnosisCounts({
        L1: snapshot.severityCount.L1,
        L2: snapshot.severityCount.L2,
        L3: snapshot.severityCount.L3,
      });
    }
  }, [chapterId, chapterDiagnoses]);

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
      // 通知 book-store 章节内容/字数已更新
      if (manuscriptId) {
        updateChapterInfo(manuscriptId, chapterId, {
          word_count: text.length,
          content: text,
        });
      }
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
      // 通知 book-store 标题变更
      if (manuscriptId) {
        updateChapterInfo(manuscriptId, chapterId, { title: newTitle });
      }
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

      // 标记章节已诊断
      await updateChapterDiagnosedAt(chapterId);

      // 通知 book-store 章节诊断状态变更
      updateChapterInfo(manuscriptId, chapterId, {
        last_diagnosed_at: Date.now() / 1000,
      });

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

  const handleSaveNow = async () => {
    if (isOffline) {
      Alert.alert('离线', '请恢复网络连接后再保存');
      return;
    }
    // 存入撤销栈
    undoStackRef.current = [...undoStackRef.current, content];
    await saveContent(content);
  };

  const handleUndo = () => {
    const prev = undoStackRef.current.pop();
    if (prev !== undefined) {
      setContent(prev);
      scheduleSave(prev);
    }
  };

  const handleDiagnosisMarkTap = (diagnosis: DiagnosisItem) => {
    setSelectedDiagnosis(diagnosis);
    setShowDiagnosisPanel(true);
  };

  const handleApplyRewrite = (item: DiagnosisItem) => {
    setShowDiagnosisPanel(false);

    if (item.originalText && item.rewrittenText) {
      // 在正文中查找原文并替换为改写文
      const idx = content.indexOf(item.originalText);
      if (idx !== -1) {
        const newContent = content.slice(0, idx) + item.rewrittenText + content.slice(idx + item.originalText.length);
        setContent(newContent);
        scheduleSave(newContent);
        return;
      }
    }

    if (item.rewrittenText) {
      // 未找到原文匹配，则追加改写建议到内容末尾作为参考
      const appendix = `\n\n【改写参考】${item.rewrittenText}`;
      const newContent = content + appendix;
      setContent(newContent);
      scheduleSave(newContent);
    }
  };

  const handleIgnoreDiagnosis = (_item: DiagnosisItem) => {
    setShowDiagnosisPanel(false);
    // 忽略操作只关闭面板，不在正文中做任何修改
  };

  const hasDiagnosisResult = diagnosisCounts.L1 + diagnosisCounts.L2 + diagnosisCounts.L3 > 0;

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
          <Text style={styles.offlineText}>当前离线，内容将在恢复网络后自动保存</Text>
        </View>
      )}

      {/* 标题和元信息 */}
      <View style={styles.header}>
        <TextInput
          style={styles.titleInput}
          value={title}
          onChangeText={handleTitleChange}
          placeholder="章节标题"
          placeholderTextColor={colors.textDisabled}
          editable={!isOffline}
        />
        <View style={styles.metaRow}>
          <View style={styles.metaLeft}>
            <Text style={[styles.wordCount, isOverLimit && styles.wordCountOverLimit]}>
              {wordCount.toLocaleString()} 字
              {isOverLimit && ` (超限 ${(wordCount - MAX_CONTENT_LENGTH).toLocaleString()} 字)`}
            </Text>
            {saving && <Text style={styles.savingText}>保存中...</Text>}
            {!saving && lastSaved && <Text style={styles.savedText}>已保存 {formatTime(lastSaved)}</Text>}
          </View>
        </View>
      </View>

      {/* 诊断结果概要条 */}
      {hasDiagnosisResult && (
        <View style={styles.diagnosisSummary}>
          <Text style={styles.diagnosisSummaryTitle}>当前诊断: </Text>
          {diagnosisCounts.L3 > 0 && (
            <View style={[styles.countTag, { backgroundColor: colors.severityBg.L3 }]}>
              <Text style={[styles.countTagText, { color: colors.severity.L3 }]}>
                L3×{diagnosisCounts.L3}
              </Text>
            </View>
          )}
          {diagnosisCounts.L2 > 0 && (
            <View style={[styles.countTag, { backgroundColor: colors.severityBg.L2 }]}>
              <Text style={[styles.countTagText, { color: colors.severity.L2 }]}>
                L2×{diagnosisCounts.L2}
              </Text>
            </View>
          )}
          {diagnosisCounts.L1 > 0 && (
            <View style={[styles.countTag, { backgroundColor: colors.severityBg.L1 }]}>
              <Text style={[styles.countTagText, { color: colors.severity.L1 }]}>
                L1×{diagnosisCounts.L1}
              </Text>
            </View>
          )}
          <Text style={styles.diagnosisSummaryHint}>点击标记查看详情</Text>
        </View>
      )}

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
          placeholderTextColor={colors.textDisabled}
          multiline
          textAlignVertical="top"
          autoCapitalize="none"
          autoCorrect={false}
          spellCheck={false}
        />
      </ScrollView>

      {/* 底部工具栏 */}
      <View style={styles.toolbar}>
        <TouchableOpacity
          style={styles.toolbarBtn}
          onPress={handleSaveNow}
          disabled={isOffline || saving}
          activeOpacity={0.6}
        >
          <Text style={[styles.toolbarBtnIcon, saving && styles.toolbarBtnDisabled]}>💾</Text>
          <Text style={[styles.toolbarBtnLabel, saving && styles.toolbarBtnDisabled]}>保存</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.toolbarBtn}
          onPress={handleDiagnosePress}
          disabled={isOffline}
          activeOpacity={0.6}
        >
          <Text style={styles.toolbarBtnIcon}>🔍</Text>
          <Text style={styles.toolbarBtnLabel}>诊断</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.toolbarBtn, undoStackRef.current.length === 0 && styles.toolbarBtnDisabled]}
          onPress={handleUndo}
          disabled={undoStackRef.current.length === 0}
          activeOpacity={0.6}
        >
          <Text style={[styles.toolbarBtnIcon, undoStackRef.current.length === 0 && styles.toolbarBtnDisabledText]}>↩</Text>
          <Text style={[styles.toolbarBtnLabel, undoStackRef.current.length === 0 && styles.toolbarBtnDisabledText]}>撤销</Text>
        </TouchableOpacity>

        <View style={styles.toolbarBtn}>
          <Text style={[styles.toolbarBtnIcon, isOverLimit && styles.wordCountOverLimit]}>∑</Text>
          <Text style={[styles.toolbarBtnLabel, isOverLimit && styles.wordCountOverLimit]}>
            {wordCount.toLocaleString()}
          </Text>
        </View>
      </View>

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
              共 {wordCount.toLocaleString()} 字内容将被发送给 AI 教练。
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

      {/* 诊断详情浮动面板 */}
      <DiagnosisFloatingPanel
        visible={showDiagnosisPanel}
        item={selectedDiagnosis}
        onClose={() => setShowDiagnosisPanel(false)}
        onApplyRewrite={handleApplyRewrite}
        onIgnore={handleIgnoreDiagnosis}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bgApp,
  },
  navBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.base,
    paddingBottom: spacing.md,
    backgroundColor: colors.bgApp,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
  },
  backBtn: {
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.base,
  },
  backBtnText: {
    fontSize: typography.base.fontSize,
    color: colors.brand,
    fontWeight: '500',
  },
  diagnoseBtn: {
    backgroundColor: colors.brand,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderRadius: radius.base,
  },
  diagnoseBtnDisabled: {
    backgroundColor: colors.bgMuted,
  },
  diagnoseBtnText: {
    fontSize: typography.base.fontSize,
    color: colors.textOnBrand,
    fontWeight: '600',
  },
  offlineBar: {
    backgroundColor: 'rgba(226, 121, 0, 0.12)',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  offlineText: {
    fontSize: typography.md.fontSize,
    color: colors.warning,
    textAlign: 'center',
  },
  header: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.base,
    paddingBottom: spacing.md,
    backgroundColor: colors.bgApp,
  },
  titleInput: {
    fontSize: typography.xxl.fontSize,
    fontWeight: '600',
    color: colors.textPrimary,
    paddingVertical: spacing.sm,
  },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: spacing.sm,
  },
  metaLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  wordCount: {
    fontSize: typography.md.fontSize,
    color: colors.textTertiary,
  },
  wordCountOverLimit: {
    color: colors.danger,
    fontWeight: '500',
  },
  savingText: {
    fontSize: typography.sm.fontSize,
    color: colors.brand,
  },
  savedText: {
    fontSize: typography.sm.fontSize,
    color: colors.success,
  },
  // Diagnosis summary bar
  diagnosisSummary: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: spacing.lg,
    paddingHorizontal: spacing.base,
    paddingVertical: spacing.md,
    backgroundColor: colors.brandSoft,
    borderRadius: radius.base,
    gap: spacing.sm,
    flexWrap: 'wrap',
  },
  diagnosisSummaryTitle: {
    fontSize: typography.sm.fontSize,
    color: colors.textSecondary,
    fontWeight: '500',
  },
  countTag: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.sm,
  },
  countTagText: {
    fontSize: typography.xs.fontSize,
    fontWeight: '600',
  },
  diagnosisSummaryHint: {
    fontSize: typography.xs.fontSize,
    color: colors.textTertiary,
    marginLeft: 'auto',
  },
  editorContainer: {
    flex: 1,
  },
  editorContent: {
    padding: spacing.lg,
    minHeight: 400,
  },
  contentInput: {
    fontSize: typography.lg.fontSize,
    lineHeight: 26,
    color: colors.textPrimary,
    minHeight: 500,
  },
  // Bottom toolbar
  toolbar: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: colors.divider,
    backgroundColor: colors.bgApp,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.lg,
  },
  toolbarBtn: {
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
  },
  toolbarBtnIcon: {
    fontSize: 18,
  },
  toolbarBtnLabel: {
    fontSize: typography.xs.fontSize,
    color: colors.textSecondary,
    fontWeight: '500',
  },
  toolbarBtnDisabled: {
    opacity: 0.4,
  },
  toolbarBtnDisabledText: {
    color: colors.textDisabled,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    padding: spacing.lg2,
  },
  modalContent: {
    backgroundColor: colors.bgApp,
    borderRadius: radius.xl2,
    padding: spacing.lg2,
  },
  modalTitle: {
    fontSize: typography.xl.fontSize,
    fontWeight: '600',
    color: colors.textPrimary,
    marginBottom: spacing.base,
    textAlign: 'center',
  },
  modalDesc: {
    fontSize: typography.base.fontSize,
    color: colors.textSecondary,
    lineHeight: 22,
    textAlign: 'center',
    marginBottom: spacing.lg2,
  },
  modalButtons: {
    flexDirection: 'row',
    gap: spacing.base,
  },
  modalBtn: {
    flex: 1,
    paddingVertical: spacing.base,
    borderRadius: radius.base,
    alignItems: 'center',
  },
  modalBtnCancel: {
    backgroundColor: colors.bgSubtle,
  },
  modalBtnCancelText: {
    fontSize: typography.base.fontSize,
    color: colors.textSecondary,
    fontWeight: '500',
  },
  modalBtnConfirm: {
    backgroundColor: colors.brand,
  },
  modalBtnConfirmText: {
    fontSize: typography.base.fontSize,
    color: colors.textOnBrand,
    fontWeight: '500',
  },
});