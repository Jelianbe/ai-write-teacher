import { useEffect, useState, useRef, useCallback, useMemo } from 'react';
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
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  getChapter,
  saveChapterContent,
  updateChapterTitle,
  getOrCreateSessionForManuscript,
  updateChapterDiagnosedAt,
} from '@/db/dao/basic-dao';
import { saveChapterDraft, getChapterDraft, clearChapterDraft } from '@/db/dao/chapter-draft-dao';
import { updatePhase } from '@/db/dao/teaching-state-dao';
import { getLatestDiagnosis } from '@/db/dao/diagnosis-dao';
import { useBookStore } from '@/store/book-store';
import { useUndoRedo } from '@/hooks/useUndoRedo';
import { DiagnosisFloatingPanel } from '@/components/diagnosis/DiagnosisFloatingPanel';
import type { DiagnosisItem } from '@/components/diagnosis/DiagnosisFloatingPanel';
import { PageHeader } from '@/components/shared/PageHeader';
import { colors, spacing, radius, typography, shadows } from '@/config/theme';
import { Icon } from '@/components/shared/Icon';
import { CHAPTER_LIMITS, DEBOUNCE } from '@/config/shared-constants';
import type { Syndrome } from '@/types/db';

const MAX_CONTENT_LENGTH = CHAPTER_LIMITS.MAX_CONTENT_LENGTH;
const SAVE_DEBOUNCE_MS = DEBOUNCE.SAVE_MS;
const DRAFT_DEBOUNCE_MS = DEBOUNCE.DRAFT_MS;

export default function ChapterEditorPage() {
  const { chapterId, title: initialTitle, manuscriptId, manuscriptTitle } = useLocalSearchParams<{
    chapterId: string;
    title?: string;
    manuscriptId?: string;
    manuscriptTitle?: string;
  }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const netInfo = useNetInfo();
  const { updateChapterInfo, chapterDiagnoses } = useBookStore();

  const toolbarPaddingBottom = useMemo(
    () => Math.max(spacing.lg, insets.bottom),
    [insets.bottom]
  );

  const [title, setTitle] = useState(initialTitle || '');
  const [saving, setSaving] = useState(false);
  const [lastSaved, setLastSaved] = useState<Date | null>(null);
  const [hasDraft, setHasDraft] = useState(false);
  const [showDiagnoseModal, setShowDiagnoseModal] = useState(false);
  const [selectedDiagnosis, setSelectedDiagnosis] = useState<DiagnosisItem | null>(null);
  const [showDiagnosisPanel, setShowDiagnosisPanel] = useState(false);
  const [diagnosisItems, setDiagnosisItems] = useState<DiagnosisItem[]>([]);
  const [diagnosisIndex, setDiagnosisIndex] = useState(0);
  const [diagnosisCounts, setDiagnosisCounts] = useState<{ L1: number; L2: number; L3: number }>({
    L1: 0,
    L2: 0,
    L3: 0,
  });
  const [isLoaded, setIsLoaded] = useState(false);
  const [selectedText, setSelectedText] = useState('');
  const [showSelectionMenu, setShowSelectionMenu] = useState(false);

  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const draftTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isOffline = netInfo.isConnected === false;

  const {
    value: content,
    setValue: setContent,
    undo,
    redo,
    canUndo,
    canRedo,
    commit: commitHistory,
    reset: resetContent,
  } = useUndoRedo({
    initialValue: '',
    debounceMs: 500,
    maxHistory: 10,
  });

  useEffect(() => {
    if (chapterId) {
      loadChapter();
    }
  }, [chapterId]);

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

  useEffect(() => {
    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      if (draftTimerRef.current) clearTimeout(draftTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!isOffline && hasDraft && isLoaded && chapterId) {
      syncDraftToChapter();
    }
  }, [isOffline]);

  const loadChapter = async () => {
    if (!chapterId) return;
    const [ch, draft] = await Promise.all([
      getChapter(chapterId),
      getChapterDraft(chapterId),
    ]);
    if (ch) {
      setTitle(ch.title);
      resetContent(ch.content);
    }
    if (draft && ch && draft.savedAt > ch.updated_at) {
      setHasDraft(true);
      Alert.alert('发现未保存草稿', '检测到上次未保存的草稿，是否恢复？', [
        { text: '放弃草稿', style: 'cancel', onPress: () => clearDraft() },
        { text: '恢复草稿', style: 'default', onPress: () => restoreDraft(draft) },
      ]);
    } else if (draft) {
      clearDraft();
    }
    setIsLoaded(true);
  };

  const clearDraft = async () => {
    if (!chapterId) return;
    await clearChapterDraft(chapterId);
    setHasDraft(false);
  };

  const restoreDraft = (draft: { title: string; content: string }) => {
    setTitle(draft.title);
    resetContent(draft.content);
    setHasDraft(true);
  };

  const syncDraftToChapter = async () => {
    if (!chapterId || !hasDraft) return;
    try {
      await saveContent(content);
      await clearChapterDraft(chapterId);
      setHasDraft(false);
    } catch (e) {
      console.warn('草稿同步失败', e);
    }
  };

  const scheduleSave = useCallback(
    (text: string) => {
      setContent(text);

      if (isOffline) {
        scheduleDraftSave(text);
        return;
      }

      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      saveTimerRef.current = setTimeout(() => {
        saveContent(text);
      }, SAVE_DEBOUNCE_MS);
    },
    [chapterId, isOffline, setContent],
  );

  const scheduleDraftSave = (text: string) => {
    if (draftTimerRef.current) clearTimeout(draftTimerRef.current);
    draftTimerRef.current = setTimeout(() => {
      if (!chapterId) return;
      saveChapterDraft(chapterId, title, text);
      setHasDraft(true);
    }, DRAFT_DEBOUNCE_MS);
  };

  const saveContent = async (text: string) => {
    if (!chapterId) return;
    setSaving(true);
    try {
      await saveChapterContent(chapterId, text);
      setLastSaved(new Date());
      commitHistory();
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
    if (!chapterId || isOffline) {
      if (isOffline && chapterId) {
        saveChapterDraft(chapterId, newTitle, content);
        setHasDraft(true);
      }
      return;
    }
    try {
      await updateChapterTitle(chapterId, newTitle);
      if (manuscriptId) {
        updateChapterInfo(manuscriptId, chapterId, { title: newTitle });
      }
    } catch (e) {
      console.warn('标题更新失败', e);
    }
  };

  const handleBlur = async () => {
    if (!isOffline && content) {
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      await saveContent(content);
    }
  };

  const handleDiagnosePress = () => {
    if (content.trim().length < CHAPTER_LIMITS.MIN_DIAGNOSIS_LENGTH) {
      Alert.alert('内容太短', '请至少输入 100 字后再提交诊断');
      return;
    }
    if (content.length > MAX_CONTENT_LENGTH) {
      Alert.alert(
        '内容超长',
        `当前 ${content.length} 字，超过 ${MAX_CONTENT_LENGTH} 字上限，请缩减后重试`,
      );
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
      await saveContent(content);
      await updateChapterDiagnosedAt(chapterId);
      updateChapterInfo(manuscriptId, chapterId, {
        last_diagnosed_at: Date.now() / 1000,
      });
      const sessionId = await getOrCreateSessionForManuscript(manuscriptId, chapterId);
      // 修复 P0-诊断链路断裂：触发诊断前先进入 P1_WORLD，
      // 否则 resolveL2Mode 返回 'none'，syndrome-diagnosis-index（含 [YS_DIAGNOSIS] 格式规范）不加载
      await updatePhase(sessionId, 'P1_WORLD');
      router.push({
        pathname: '/chat',
        params: {
          sessionId,
          startDiagnosis: 'true',
          chapterId,
          entryPoint: 'manuscript',
          manuscriptId,
          manuscriptTitle,
        },
      });
    } catch (e) {
      Alert.alert('失败', e instanceof Error ? e.message : '创建诊断对话失败');
    }
  };

  const handleSaveNow = async () => {
    if (isOffline) {
      Alert.alert('离线模式', '当前处于离线状态，内容已自动保存为草稿，恢复网络后将自动同步。');
      return;
    }
    commitHistory();
    await saveContent(content);
  };

  const handleApplyRewrite = (item: DiagnosisItem) => {
    setShowDiagnosisPanel(false);
    if (item.originalText && item.rewrittenText) {
      const idx = content.indexOf(item.originalText);
      if (idx !== -1) {
        const newContent =
          content.slice(0, idx) + item.rewrittenText + content.slice(idx + item.originalText.length);
        setContent(newContent);
        scheduleSave(newContent);
        return;
      }
    }
    if (item.rewrittenText) {
      const appendix = `\n\n【改写参考】${item.rewrittenText}`;
      const newContent = content + appendix;
      setContent(newContent);
      scheduleSave(newContent);
    }
  };

  const handleIgnoreDiagnosis = (_item: DiagnosisItem) => {
    setShowDiagnosisPanel(false);
  };

  const handleSelectionChange = (event: { nativeEvent: { selection: { start: number; end: number } } }) => {
    const { start, end } = event.nativeEvent.selection;
    if (start !== end) {
      const text = content.substring(start, end);
      setSelectedText(text);
      setShowSelectionMenu(text.length > 0);
    } else {
      setSelectedText('');
      setShowSelectionMenu(false);
    }
  };

  const handleDiagnoseSelection = async () => {
    if (!selectedText.trim()) {
      setShowSelectionMenu(false);
      return;
    }
    if (selectedText.trim().length < 20) {
      Alert.alert('内容太短', '请至少选择 20 字以上的文本进行诊断');
      return;
    }
    setShowSelectionMenu(false);
    if (!manuscriptId || !chapterId) {
      Alert.alert('错误', '缺少作品或章节信息');
      return;
    }
    try {
      await saveContent(content);
      const sessionId = await getOrCreateSessionForManuscript(manuscriptId, chapterId);
      // 修复 P0-诊断链路断裂：触发诊断前先进入 P1_WORLD（同 handleConfirmDiagnose）
      await updatePhase(sessionId, 'P1_WORLD');
      router.push({
        pathname: '/chat',
        params: {
          sessionId,
          startDiagnosis: 'true',
          chapterId,
          entryPoint: 'manuscript',
          manuscriptId,
          manuscriptTitle,
          selectedText: selectedText.trim(),
        },
      });
    } catch (e) {
      Alert.alert('失败', e instanceof Error ? e.message : '创建诊断对话失败');
    }
  };

  /** 将 Syndrome 映射为 DiagnosisItem */
  const mapSyndromeToItem = (s: Syndrome): DiagnosisItem => ({
    id: s.syndrome_id,
    severity: s.severity as 'L1' | 'L2' | 'L3',
    category: '写作诊断',
    title: s.name,
    summary: s.explanation,
    suggestion: s.evidence.length > 0 ? s.evidence.join('；') : s.explanation,
    originalText: s.evidence[0],
  });

  /** 点击诊断概要条中的严重度标记，加载该严重度下所有诊断条目并弹出面板 */
  const handleDiagnosisTagPress = async (severity: 'L1' | 'L2' | 'L3') => {
    if (!chapterId || !manuscriptId) return;
    try {
      const sessionId = await getOrCreateSessionForManuscript(manuscriptId, chapterId);
      const row = await getLatestDiagnosis(sessionId);
      if (!row?.syndromes) return;
      const syndromes: Syndrome[] =
        typeof row.syndromes === 'string' ? JSON.parse(row.syndromes) : row.syndromes;
      const filtered = syndromes.filter((s) => s.severity === severity).map(mapSyndromeToItem);
      if (filtered.length === 0) return;
      setDiagnosisItems(filtered);
      setDiagnosisIndex(0);
      setSelectedDiagnosis(filtered[0]);
      setShowDiagnosisPanel(true);
    } catch {
      Alert.alert('提示', '加载诊断详情失败');
    }
  };

  const handleDiagnosisIndexChange = (index: number) => {
    setDiagnosisIndex(index);
    setSelectedDiagnosis(diagnosisItems[index] ?? null);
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
      <PageHeader
        title="编辑章节"
        onBack={() => router.back()}
        breadcrumbs={['书架', String(manuscriptTitle ?? '作品'), title || '章节']}
        rightAction={{
          label: '提交诊断',
          onPress: handleDiagnosePress,
          disabled: isOffline,
        }}
      />

      {isOffline && (
        <View style={styles.offlineBar}>
          <Text style={styles.offlineText}>
            当前离线，内容自动保存为本地草稿，恢复网络后将同步
          </Text>
        </View>
      )}

      {hasDraft && !isOffline && (
        <View style={styles.draftBar}>
          <Text style={styles.draftBarText}>有未同步草稿，正在恢复网络后自动同步...</Text>
        </View>
      )}

      <View style={styles.header}>
        <TextInput
          accessibilityLabel="章节标题"
          accessibilityHint="输入或修改章节标题"
          style={styles.titleInput}
          value={title}
          onChangeText={handleTitleChange}
          placeholder="章节标题"
          placeholderTextColor={colors.textDisabled}
          editable={!isOffline}
          onBlur={handleBlur}
        />
        <View style={styles.metaRow}>
          <View style={styles.metaLeft}>
            <Text style={[styles.wordCount, isOverLimit && styles.wordCountOverLimit]}>
              {wordCount.toLocaleString()} 字
              {isOverLimit &&
                ` (超限 ${(wordCount - MAX_CONTENT_LENGTH).toLocaleString()} 字)`}
            </Text>
            {saving && <Text style={styles.savingText}>保存中...</Text>}
            {!saving && lastSaved && (
              <Text style={styles.savedText}>已保存 {formatTime(lastSaved)}</Text>
            )}
            {hasDraft && <Text style={styles.draftText}>本地草稿</Text>}
          </View>
        </View>
      </View>

      {hasDiagnosisResult && (
        <View style={styles.diagnosisSummary}>
          <Text style={styles.diagnosisSummaryTitle}>当前诊断: </Text>
          {diagnosisCounts.L3 > 0 && (
            <TouchableOpacity accessibilityRole="button"
              style={[styles.countTag, { backgroundColor: colors.severityBg.L3 }]}
              onPress={() => handleDiagnosisTagPress('L3')}
              activeOpacity={0.7}
              hitSlop={{ top: 14, bottom: 14, left: 4, right: 4 }}
            >
              <Text style={[styles.countTagText, { color: colors.severity.L3 }]}>
                L3×{diagnosisCounts.L3}
              </Text>
            </TouchableOpacity>
          )}
          {diagnosisCounts.L2 > 0 && (
            <TouchableOpacity accessibilityRole="button"
              style={[styles.countTag, { backgroundColor: colors.severityBg.L2 }]}
              onPress={() => handleDiagnosisTagPress('L2')}
              activeOpacity={0.7}
              hitSlop={{ top: 14, bottom: 14, left: 4, right: 4 }}
            >
              <Text style={[styles.countTagText, { color: colors.severity.L2 }]}>
                L2×{diagnosisCounts.L2}
              </Text>
            </TouchableOpacity>
          )}
          {diagnosisCounts.L1 > 0 && (
            <TouchableOpacity accessibilityRole="button"
              style={[styles.countTag, { backgroundColor: colors.severityBg.L1 }]}
              onPress={() => handleDiagnosisTagPress('L1')}
              activeOpacity={0.7}
              hitSlop={{ top: 14, bottom: 14, left: 4, right: 4 }}
            >
              <Text style={[styles.countTagText, { color: colors.severity.L1 }]}>
                L1×{diagnosisCounts.L1}
              </Text>
            </TouchableOpacity>
          )}
          <Text style={styles.diagnosisSummaryHint}>点击标记查看详情</Text>
        </View>
      )}

      <ScrollView
        style={styles.editorContainer}
        contentContainerStyle={styles.editorContent}
        keyboardDismissMode="interactive"
      >
        <TextInput
          accessibilityLabel="章节内容"
          accessibilityHint="在此输入或编辑章节正文内容，选中文字后可进行诊断"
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
          onBlur={handleBlur}
          onSelectionChange={handleSelectionChange}
          selectionColor={colors.brandSoft}
        />
      </ScrollView>

      {showSelectionMenu && selectedText.length > 0 && (
        <View style={styles.selectionMenu}>
          <TouchableOpacity accessibilityRole="button"
            accessibilityLabel="诊断选中文本"
            accessibilityHint="让月笙诊断选中的这段文字"
            style={styles.selectionMenuBtn}
            onPress={handleDiagnoseSelection}
            hitSlop={{ top: 6, bottom: 6, left: 2, right: 2 }}
          >
            <Icon name="search" size={18} color={colors.textPrimary} />
            <Text style={styles.selectionMenuText}>诊断这段文字</Text>
          </TouchableOpacity>
        </View>
      )}

      <View style={[styles.toolbar, { paddingBottom: toolbarPaddingBottom }]}>
        <TouchableOpacity accessibilityRole="button"
          style={styles.toolbarBtn}
          onPress={handleSaveNow}
          disabled={saving}
          activeOpacity={0.6}
          hitSlop={{ top: 13, bottom: 13, left: 4, right: 4 }}
        >
          <View style={saving ? styles.toolbarBtnDisabled : null}>
            <Icon name="save" size={18} color={colors.textPrimary} />
          </View>
          <Text style={[styles.toolbarBtnLabel, saving && styles.toolbarBtnDisabled]}>保存</Text>
        </TouchableOpacity>

        <TouchableOpacity accessibilityRole="button"
          style={styles.toolbarBtn}
          onPress={undo}
          disabled={!canUndo}
          activeOpacity={0.6}
          hitSlop={{ top: 13, bottom: 13, left: 4, right: 4 }}
        >
          <Icon name="arrow-undo" size={18} color={!canUndo ? colors.textDisabled : colors.textPrimary} />
          <Text style={[styles.toolbarBtnLabel, !canUndo && styles.toolbarBtnDisabledText]}>
            撤销
          </Text>
        </TouchableOpacity>

        <TouchableOpacity accessibilityRole="button"
          style={styles.toolbarBtn}
          onPress={redo}
          disabled={!canRedo}
          activeOpacity={0.6}
          hitSlop={{ top: 13, bottom: 13, left: 4, right: 4 }}
        >
          <Icon name="arrow-redo" size={18} color={!canRedo ? colors.textDisabled : colors.textPrimary} />
          <Text style={[styles.toolbarBtnLabel, !canRedo && styles.toolbarBtnDisabledText]}>
            重做
          </Text>
        </TouchableOpacity>

        <TouchableOpacity accessibilityRole="button"
          style={styles.toolbarBtn}
          onPress={handleDiagnosePress}
          disabled={isOffline}
          activeOpacity={0.6}
          hitSlop={{ top: 13, bottom: 13, left: 4, right: 4 }}
        >
          <View style={isOffline ? styles.toolbarBtnDisabled : null}>
            <Icon name="search" size={18} color={colors.textPrimary} />
          </View>
          <Text style={[styles.toolbarBtnLabel, isOffline && styles.toolbarBtnDisabled]}>诊断</Text>
        </TouchableOpacity>

        <View style={styles.toolbarBtn}>
          <Text style={[styles.toolbarBtnIcon, isOverLimit && styles.wordCountOverLimit]}>∑</Text>
          <Text style={[styles.toolbarBtnLabel, isOverLimit && styles.wordCountOverLimit]}>
            {wordCount.toLocaleString()}
          </Text>
        </View>
      </View>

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
              <TouchableOpacity accessibilityRole="button"
                style={[styles.modalBtn, styles.modalBtnCancel]}
                onPress={() => setShowDiagnoseModal(false)}
                hitSlop={{ top: 4, bottom: 4, left: 2, right: 2 }}
              >
                <Text style={styles.modalBtnCancelText}>取消</Text>
              </TouchableOpacity>
              <TouchableOpacity accessibilityRole="button"
                style={[styles.modalBtn, styles.modalBtnConfirm]}
                onPress={handleConfirmDiagnose}
                hitSlop={{ top: 4, bottom: 4, left: 2, right: 2 }}
              >
                <Text style={styles.modalBtnConfirmText}>开始诊断</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <DiagnosisFloatingPanel
        visible={showDiagnosisPanel}
        item={selectedDiagnosis}
        items={diagnosisItems}
        currentIndex={diagnosisIndex}
        onIndexChange={handleDiagnosisIndexChange}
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
  offlineBar: {
    backgroundColor: colors.severityBg.L2,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  offlineText: {
    fontSize: typography.md.fontSize,
    color: colors.warning,
    textAlign: 'center',
  },
  draftBar: {
    backgroundColor: colors.brandSoft,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  draftBarText: {
    fontSize: typography.sm.fontSize,
    color: colors.brand,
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
  draftText: {
    fontSize: typography.sm.fontSize,
    color: colors.warning,
  },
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
  selectionMenu: {
    position: 'absolute',
    bottom: 120,
    left: '50%',
    transform: [{ translateX: -100 }],
    backgroundColor: colors.bgApp,
    borderRadius: radius.xl,
    ...shadows.dropdown,
    paddingHorizontal: spacing.xs,
    paddingVertical: spacing.xs,
    borderWidth: 1,
    borderColor: colors.borderSoft,
  },
  selectionMenuBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  selectionMenuIcon: {
    fontSize: 18,
  },
  selectionMenuText: {
    fontSize: typography.base.fontSize,
    fontWeight: '500',
    color: colors.brand,
  },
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
    backgroundColor: colors.overlayStrong,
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
