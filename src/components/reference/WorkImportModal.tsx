import { useMemo, useState } from 'react';
import {
  View,
  Text,
  Modal,
  TouchableOpacity,
  TextInput,
  StyleSheet,
  Alert,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { pickDocument, readFileContent, parseDocument, type ParsedFile } from '@/services/file-parser';
import { createManuscript, createChapter } from '@/db/dao/basic-dao';
import { addReference } from '@/db/dao/reference-dao';
import { getDb } from '@/db/index';
import { useChatStore } from '@/store/chat-store';
import { spacing, radius, typography, useThemeColors, type ThemeColors } from '@/config/theme';
import { sheetButtonStyles } from '@/components/shared/styles';
import { Icon } from '@/components/shared/Icon';

interface WorkImportModalProps {
  visible: boolean;
  onClose: () => void;
  onUploadComplete: (manuscriptId: string, firstChapterId: string, meta?: {
    title: string;
    chapterCount: number;
    totalWords: number;
  }) => void;
}

const UPLOAD_TEXT = {
  title: '导入作品',
  subtitle: '从文件导入小说，自动按章节拆分',
  options: {
    pickFile: { title: '选择文件', desc: '支持 .txt .md 格式，自动识别章节', icon: 'book' },
    pasteText: { title: '粘贴文本', desc: '直接粘贴小说内容', icon: 'clipboard' },
  },
  cancel: '取消',
  fileReadError: '文件读取失败',
  noChapters: '未识别到有效章节内容',
  uploadFailed: '导入失败',
  createFailed: '创建作品失败',
  pickingFile: '正在选择文件...',
  readingFile: (name: string) => `正在读取: ${name}`,
  parsing: '正在解析章节...',
  creatingWork: (title: string) => `正在创建作品: ${title}`,
  creatingChapter: (i: number, total: number) => `正在创建章节 ${i + 1}/${total}`,
  settingRef: '正在设置引用...',
  uploadDone: '导入完成！',
  pasteTitle: '粘贴文本',
  pastePlaceholder: '在此输入或粘贴小说文本...',
  pasteConfirm: '确认导入',
  arrow: '›',
  activeOpacity: 0.7,
} as const;

export function WorkImportModal({ visible, onClose, onUploadComplete }: WorkImportModalProps) {
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [progressText, setProgressText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [showPasteModal, setShowPasteModal] = useState(false);
  const [pasteContent, setPasteContent] = useState('');

  const { currentSessionId, createAndSwitchSession } = useChatStore();
  const { colors } = useThemeColors();
  const insets = useSafeAreaInsets();
  const styles = useMemo(() => getStyles(colors), [colors]);

  const handlePickFile = async () => {
    try {
      setError(null);
      setUploading(true);
      setProgressText(UPLOAD_TEXT.pickingFile);
      setProgress(10);

      const result = await pickDocument();
      if (!result || result.canceled) {
        setUploading(false);
        setProgress(0);
        return;
      }

      const doc = result.assets?.[0];
      if (!doc || !doc.uri) {
        throw new Error(UPLOAD_TEXT.fileReadError);
      }

      setProgressText(UPLOAD_TEXT.readingFile(doc.name));
      setProgress(25);

      const content = await readFileContent(doc.uri);
      
      setProgressText(UPLOAD_TEXT.parsing);
      setProgress(40);

      const parsed = parseDocument(content, doc.name);
      if (!parsed.chapters || parsed.chapters.length === 0) {
        throw new Error(UPLOAD_TEXT.noChapters);
      }

      await handleCreateWork(parsed);
    } catch (err) {
      setError(err instanceof Error ? err.message : UPLOAD_TEXT.uploadFailed);
      setUploading(false);
    }
  };

  const handleCreateWork = async (parsed: ParsedFile) => {
    try {
      setProgressText(UPLOAD_TEXT.creatingWork(parsed.title));
      setProgress(50);

      let sessionId = currentSessionId;
      if (!sessionId) {
        await createAndSwitchSession();
        const sid = useChatStore.getState().currentSessionId;
        if (!sid) {
          throw new Error('创建会话失败');
        }
        sessionId = sid;
      }

      let manuscriptId: string | null = null;
      let firstChapterId: string | null = null;

      const db = await getDb();
      await db.withTransactionAsync(async () => {
        manuscriptId = await createManuscript({
          title: parsed.title,
          description: `从文件导入的作品（${parsed.chapters.length}章）`,
          genre: parsed.genre,
        });

        for (let i = 0; i < parsed.chapters.length; i++) {
          const chapter = parsed.chapters[i];
          setProgressText(UPLOAD_TEXT.creatingChapter(i, parsed.chapters.length));
          setProgress(50 + Math.floor((i / parsed.chapters.length) * 40));

          const chapterId = await createChapter(
            manuscriptId,
            chapter.title,
            chapter.content,
            i + 1
          );
          if (i === 0) {
            firstChapterId = chapterId;
          }
        }

        if (firstChapterId) {
          setProgressText(UPLOAD_TEXT.settingRef);
          setProgress(95);
          await addReference(sessionId!, 'chapter', firstChapterId, { isPrimary: true });
        }
      });

      setProgress(100);
      setProgressText(UPLOAD_TEXT.uploadDone);

      setTimeout(() => {
        if (manuscriptId && firstChapterId) {
          const totalWords = parsed.chapters.reduce((sum, ch) => sum + ch.content.length, 0);
          onUploadComplete(manuscriptId, firstChapterId, {
            title: parsed.title,
            chapterCount: parsed.chapters.length,
            totalWords,
          });
        }
        onClose();
        setUploading(false);
        setProgress(0);
      }, 500);
    } catch (err) {
      setError(err instanceof Error ? err.message : UPLOAD_TEXT.createFailed);
      setUploading(false);
    }
  };

  const handlePasteText = () => {
    setError(null);
    setShowPasteModal(true);
  };

  const handlePasteConfirm = () => {
    const trimmed = pasteContent.trim();
    if (!trimmed) {
      Alert.alert('提示', '请输入文本内容');
      return;
    }
    setShowPasteModal(false);
    setUploading(true);
    setProgressText(UPLOAD_TEXT.parsing);
    setProgress(40);

    const parsed = parseDocument(trimmed, '粘贴文本');
    if (!parsed.chapters || parsed.chapters.length === 0) {
      setError(UPLOAD_TEXT.noChapters);
      setUploading(false);
      return;
    }
    handleCreateWork(parsed);
  };

  return (
    <>
      <Modal
        visible={visible}
        transparent
        animationType="slide"
        onRequestClose={onClose}
      >
        <TouchableOpacity accessibilityRole="button"
          style={styles.overlay}
          activeOpacity={1}
          onPress={onClose}
        >
          <TouchableOpacity accessibilityRole="button"
            style={[styles.bottomSheet, { paddingBottom: Math.max(spacing.xl, insets.bottom) }]}
            activeOpacity={1}
            onPress={(e) => e.stopPropagation()}
          >
            <View style={styles.handle} />
            <Text style={styles.title}>{UPLOAD_TEXT.title}</Text>
            <Text style={styles.subtitle}>{UPLOAD_TEXT.subtitle}</Text>

            {uploading ? (
              <View style={styles.progressContainer}>
                <View style={styles.progressBar}>
                  <View style={[styles.progressFill, { width: `${progress}%` }]} />
                </View>
                <Text style={styles.progressPercent}>{progress}%</Text>
                <Text style={styles.progressText}>{progressText}</Text>
              </View>
            ) : (
              <View style={styles.optionsContainer}>
                <TouchableOpacity accessibilityRole="button"
                  style={styles.optionButton}
                  onPress={handlePickFile}
                  activeOpacity={UPLOAD_TEXT.activeOpacity}
                  hitSlop={{ top: 2, bottom: 2, left: 0, right: 0 }}
                >
                  <Icon name={UPLOAD_TEXT.options.pickFile.icon} size={typography.title.fontSize} color={colors.textPrimary} />
                  <View style={styles.optionContent}>
                    <Text style={styles.optionTitle}>{UPLOAD_TEXT.options.pickFile.title}</Text>
                    <Text style={styles.optionDesc}>{UPLOAD_TEXT.options.pickFile.desc}</Text>
                  </View>
                  <Text style={styles.optionArrow}>{UPLOAD_TEXT.arrow}</Text>
                </TouchableOpacity>

                <TouchableOpacity accessibilityRole="button"
                  style={styles.optionButton}
                  onPress={handlePasteText}
                  activeOpacity={UPLOAD_TEXT.activeOpacity}
                  hitSlop={{ top: 2, bottom: 2, left: 0, right: 0 }}
                >
                  <Icon name={UPLOAD_TEXT.options.pasteText.icon} size={typography.title.fontSize} color={colors.textPrimary} />
                  <View style={styles.optionContent}>
                    <Text style={styles.optionTitle}>{UPLOAD_TEXT.options.pasteText.title}</Text>
                    <Text style={styles.optionDesc}>{UPLOAD_TEXT.options.pasteText.desc}</Text>
                  </View>
                  <Text style={styles.optionArrow}>{UPLOAD_TEXT.arrow}</Text>
                </TouchableOpacity>
              </View>
            )}

            {error && (
              <View style={styles.errorBox}>
                <Text style={styles.errorText}>{error}</Text>
              </View>
            )}

            {!uploading && (
              <TouchableOpacity accessibilityRole="button" style={styles.cancelBtn} onPress={onClose} hitSlop={{ top: 4, bottom: 4, left: 2, right: 2 }}>
                <Text style={styles.cancelText}>{UPLOAD_TEXT.cancel}</Text>
              </TouchableOpacity>
            )}
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>

      {/* 粘贴文本 Modal */}
      <Modal
        visible={showPasteModal}
        transparent
        animationType="fade"
        onRequestClose={() => { setPasteContent(''); setShowPasteModal(false); }}
      >
        <TouchableOpacity accessibilityRole="button"
          style={styles.overlay}
          activeOpacity={1}
          onPress={() => { setPasteContent(''); setShowPasteModal(false); }}
        >
          <TouchableOpacity accessibilityRole="button"
            style={styles.pasteModal}
            activeOpacity={1}
            onPress={(e) => e.stopPropagation()}
          >
            <Text style={styles.pasteTitle}>{UPLOAD_TEXT.pasteTitle}</Text>
            <TextInput
              accessibilityLabel="粘贴作品内容"
              accessibilityHint="粘贴或输入要导入的作品内容"
              style={styles.pasteInput}
              value={pasteContent}
              onChangeText={setPasteContent}
              placeholder={UPLOAD_TEXT.pastePlaceholder}
              placeholderTextColor={colors.textDisabled}
              multiline
              textAlignVertical="top"
            />
            <View style={styles.pasteActions}>
              <TouchableOpacity accessibilityRole="button"
                style={styles.cancelBtn}
                onPress={() => { setPasteContent(''); setShowPasteModal(false); }}
                hitSlop={{ top: 4, bottom: 4, left: 2, right: 2 }}
              >
                <Text style={styles.cancelText}>{UPLOAD_TEXT.cancel}</Text>
              </TouchableOpacity>
              <TouchableOpacity accessibilityRole="button" style={styles.pasteConfirmBtn} onPress={handlePasteConfirm} hitSlop={{ top: 4, bottom: 4, left: 2, right: 2 }}>
                <Text style={styles.pasteConfirmText}>{UPLOAD_TEXT.pasteConfirm}</Text>
              </TouchableOpacity>
            </View>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>
    </>
  );
}

function getStyles(colors: ThemeColors) {
  const sheetBtns = sheetButtonStyles(colors);
  return StyleSheet.create({
    overlay: {
      flex: 1,
      backgroundColor: colors.overlayStrong,
      justifyContent: 'flex-end',
    },
    bottomSheet: {
      backgroundColor: colors.bgApp,
      borderTopLeftRadius: radius.xxl,
      borderTopRightRadius: radius.xxl,
      paddingTop: spacing.md,
      paddingBottom: spacing.xl,
    },
    handle: {
      width: spacing.xxxl,
      height: 4,
      borderRadius: radius.xs,
      backgroundColor: colors.borderSolid,
      alignSelf: 'center',
      marginBottom: spacing.base,
    },
    title: {
      fontSize: typography.xl.fontSize,
      fontWeight: '600',
      color: colors.textPrimary,
      textAlign: 'center',
      marginBottom: spacing.sm,
    },
    subtitle: {
      fontSize: typography.base.fontSize,
      color: colors.textTertiary,
      textAlign: 'center',
      marginBottom: spacing.lg2,
    },
    optionsContainer: {
      paddingHorizontal: spacing.lg,
      gap: spacing.base,
    },
    optionButton: {
      flexDirection: 'row',
      alignItems: 'center',
      padding: spacing.lg,
      backgroundColor: colors.bgSoftest,
      borderRadius: radius.lg,
      gap: spacing.base,
    },
    optionIcon: {
      fontSize: typography.title.fontSize,
    },
    optionContent: {
      flex: 1,
    },
    optionTitle: {
      fontSize: typography.lg.fontSize,
      fontWeight: '500',
      color: colors.textPrimary,
      marginBottom: spacing.xs,
    },
    optionDesc: {
      fontSize: typography.headingXs.fontSize,
      color: colors.textTertiary,
    },
    optionArrow: {
      fontSize: typography.xxl.fontSize + 4,
      color: colors.textDisabled,
    },
    progressContainer: {
      paddingHorizontal: spacing.xl,
      paddingVertical: spacing.lg2,
      alignItems: 'center',
    },
    progressBar: {
      width: '100%',
      height: spacing.md,
      backgroundColor: colors.borderSolid,
      borderRadius: radius.sm,
      marginBottom: spacing.base,
      overflow: 'hidden',
    },
    progressFill: {
      height: '100%',
      backgroundColor: colors.brand,
      borderRadius: radius.sm,
    },
    progressPercent: {
      fontSize: typography.title.fontSize - 4,
      fontWeight: '700',
      color: colors.textPrimary,
      marginBottom: spacing.md,
    },
    progressText: {
      fontSize: typography.base.fontSize,
      color: colors.textTertiary,
    },
    errorBox: {
      marginHorizontal: spacing.lg,
      marginTop: spacing.base,
      padding: spacing.base,
      backgroundColor: colors.dangerBg,
      borderRadius: radius.base,
    },
    errorText: {
      fontSize: typography.headingXs.fontSize,
      color: colors.dangerText,
      textAlign: 'center',
    },
    cancelBtn: {
      marginHorizontal: spacing.lg,
      marginTop: spacing.lg2,
      paddingVertical: 14,
      backgroundColor: colors.bgTint,
      borderRadius: radius.xl,
      alignItems: 'center',
    },
    cancelText: {
      fontSize: typography.lg.fontSize,
      color: colors.textSecondary,
      fontWeight: '500',
    },
    // ── 粘贴 Modal ──
    pasteModal: {
      backgroundColor: colors.bgApp,
      borderRadius: radius.xxl,
      margin: spacing.xl,
      padding: spacing.lg,
      maxHeight: '80%',
    },
    pasteTitle: {
      fontSize: typography.xl.fontSize,
      fontWeight: '600',
      color: colors.textPrimary,
      textAlign: 'center',
      marginBottom: spacing.lg,
    },
    pasteInput: {
      fontSize: typography.base.fontSize,
      color: colors.textPrimary,
      backgroundColor: colors.bgSoftest,
      borderRadius: radius.lg,
      padding: spacing.base,
      minHeight: 200,
      borderWidth: 1,
      borderColor: colors.divider,
    },
    pasteActions: {
      flexDirection: 'row',
      gap: spacing.base,
      marginTop: spacing.lg,
    },
    pasteConfirmBtn: sheetBtns.primaryBtn,
    pasteConfirmText: {
      fontSize: typography.lg.fontSize,
      color: colors.textOnBrand,
      fontWeight: '600',
    },
  });
}
