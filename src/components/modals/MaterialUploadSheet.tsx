import { useState, useMemo } from 'react';
import {
  View,
  Text,
  Modal,
  TouchableOpacity,
  TextInput,
  StyleSheet,
  Alert,
} from 'react-native';
import { pickDocument, readFileContent } from '@/services/file-parser';
import { createAttachedFile } from '@/db/dao/file-dao';
import { useBookStore } from '@/store/book-store';
import { spacing, radius, typography, useThemeColors, type ThemeColors } from '@/config/theme';
import { Icon } from '@/components/shared/Icon';
import type { FileRole } from '@/types/db';

interface MaterialUploadSheetProps {
  visible: boolean;
  onClose: () => void;
  bookId: string;
  bookTitle: string;
}

const FILE_ROLES: { key: FileRole; label: string }[] = [
  { key: 'general', label: '常规' },
  { key: 'outline', label: '大纲' },
  { key: 'material', label: '素材' },
];

const UPLOAD_TEXT = {
  title: (name: string) => `添加素材到《${name}》`,
  options: {
    pickFile: { title: '选择文件', desc: '从手机选择 .txt .md 素材文件', icon: 'attach' },
    pasteText: { title: '粘贴文本', desc: '直接粘贴或输入素材内容', icon: 'pencil' },
  },
  roleLabel: '素材类型：',
  fileNameLabel: '素材名称：',
  cancel: '取消',
  save: '保存',
  pasteTitle: '粘贴文本',
  pastePlaceholder: '在此输入或粘贴素材内容...',
  readingFile: (name: string) => `正在读取: ${name}`,
  saving: '正在保存...',
  fileReadError: '文件读取失败',
  saveFailed: '保存失败',
  emptyContent: '素材内容为空，无法保存',
  arrow: '›',
  activeOpacity: 0.7,
} as const;

export function MaterialUploadSheet({ visible, onClose, bookId, bookTitle }: MaterialUploadSheetProps) {
  const { colors } = useThemeColors();
  const styles = useMemo(() => getStyles(colors), [colors]);
  const [uploading, setUploading] = useState(false);
  const [progressText, setProgressText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [showPasteModal, setShowPasteModal] = useState(false);

  const [fileRole, setFileRole] = useState<FileRole>('general');
  const [fileName, setFileName] = useState('');
  const [pasteContent, setPasteContent] = useState('');
  const [pendingContent, setPendingContent] = useState<string | null>(null);

  const { addFile } = useBookStore();

  const resetState = () => {
    setUploading(false);
    setProgressText('');
    setError(null);
    setFileRole('general');
    setFileName('');
    setPasteContent('');
    setPendingContent(null);
    setShowPasteModal(false);
  };

  // ---------- 选择文件 ----------
  const handlePickFile = async () => {
    try {
      setError(null);
      setUploading(true);
      setProgressText('正在选择文件...');

      const result = await pickDocument();
      if (!result || result.canceled) {
        setUploading(false);
        return;
      }

      const doc = result.assets?.[0];
      if (!doc || !doc.uri) {
        throw new Error(UPLOAD_TEXT.fileReadError);
      }

      setProgressText(UPLOAD_TEXT.readingFile(doc.name));
      const content = await readFileContent(doc.uri);

      if (!content.trim()) {
        throw new Error(UPLOAD_TEXT.emptyContent);
      }

      // 用文件名填充（去掉扩展名）作为预填文件名
      const baseName = doc.name.replace(/\.[^/.]+$/, '');
      setFileName(baseName);
      setPendingContent(content);
      setUploading(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : UPLOAD_TEXT.fileReadError);
      setUploading(false);
    }
  };

  // ---------- 粘贴文本 ----------
  const handlePasteText = () => {
    setShowPasteModal(true);
  };

  const handlePasteConfirm = () => {
    if (!pasteContent.trim()) {
      Alert.alert('提示', UPLOAD_TEXT.emptyContent);
      return;
    }
    // 用首行或前 30 字符作为预填文件名
    const firstLine = pasteContent.trim().split(/\r?\n/)[0].slice(0, 30);
    setFileName(firstLine || '未命名');
    setPendingContent(pasteContent);
    setShowPasteModal(false);
  };

  // ---------- 保存 ----------
  const handleSave = async () => {
    if (!pendingContent || !pendingContent.trim()) {
      Alert.alert('提示', UPLOAD_TEXT.emptyContent);
      return;
    }

    try {
      setUploading(true);
      setProgressText(UPLOAD_TEXT.saving);
      setError(null);

      const finalName = fileName.trim() || '未命名文件';
      const file = await createAttachedFile({
        bookId,
        fileName: finalName,
        fileRole,
        content: pendingContent,
      });

      addFile(bookId, file);
      resetState();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : UPLOAD_TEXT.saveFailed);
      setUploading(false);
    }
  };

  return (
    <>
      {/* 主 BottomSheet */}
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
            style={styles.bottomSheet}
            activeOpacity={1}
            onPress={(e) => e.stopPropagation()}
          >
            <View style={styles.handle} />
            <Text style={styles.title}>{UPLOAD_TEXT.title(bookTitle)}</Text>

            {uploading ? (
              <View style={styles.progressContainer}>
                <Text style={styles.progressText}>{progressText}</Text>
              </View>
            ) : (
              <>
                <View style={styles.optionsContainer}>
                  {/* 选择文件 */}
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

                  {/* 粘贴文本 */}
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

                {/* 角色选择 */}
                {pendingContent && (
                  <View style={styles.formSection}>
                    <Text style={styles.fieldLabel}>{UPLOAD_TEXT.roleLabel}</Text>
                    <View style={styles.roleRow}>
                      {FILE_ROLES.map((role) => (
                        <TouchableOpacity accessibilityRole="button"
                          key={role.key}
                          style={[
                            styles.roleChip,
                            fileRole === role.key && styles.roleChipActive,
                          ]}
                          onPress={() => setFileRole(role.key)}
                          activeOpacity={0.7}
                          hitSlop={{ top: 6, bottom: 6, left: 2, right: 2 }}
                        >
                          <Text
                            style={[
                              styles.roleChipText,
                              fileRole === role.key && styles.roleChipTextActive,
                            ]}
                          >
                            {role.label}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>

                    <Text style={styles.fieldLabel}>{UPLOAD_TEXT.fileNameLabel}</Text>
                    <TextInput
                      accessibilityLabel="文件名"
                      accessibilityHint="输入素材文件的名称"
                      style={styles.fileNameInput}
                      value={fileName}
                      onChangeText={setFileName}
                      placeholder="请输入文件名"
                      placeholderTextColor={colors.textDisabled}
                    />
                  </View>
                )}
              </>
            )}

            {error && (
              <View style={styles.errorBox}>
                <Text style={styles.errorText}>{error}</Text>
              </View>
            )}

            <View style={styles.actionRow}>
              <TouchableOpacity accessibilityRole="button" style={styles.cancelBtn} onPress={() => { resetState(); onClose(); }}>
                <Text style={styles.cancelText}>{UPLOAD_TEXT.cancel}</Text>
              </TouchableOpacity>
              {pendingContent && !uploading && (
                <TouchableOpacity accessibilityRole="button" style={styles.saveBtn} onPress={handleSave}>
                  <Text style={styles.saveText}>{UPLOAD_TEXT.save}</Text>
                </TouchableOpacity>
              )}
            </View>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>

      {/* 粘贴文本 Modal */}
      <Modal
        visible={showPasteModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowPasteModal(false)}
      >
        <TouchableOpacity accessibilityRole="button"
          style={styles.overlay}
          activeOpacity={1}
          onPress={() => setShowPasteModal(false)}
        >
          <TouchableOpacity accessibilityRole="button"
            style={styles.pasteModal}
            activeOpacity={1}
            onPress={(e) => e.stopPropagation()}
          >
            <Text style={styles.pasteTitle}>{UPLOAD_TEXT.pasteTitle}</Text>
            <TextInput
              accessibilityLabel="粘贴内容"
              accessibilityHint="粘贴或输入要保存为素材的文字内容"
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
              >
                <Text style={styles.cancelText}>{UPLOAD_TEXT.cancel}</Text>
              </TouchableOpacity>
              <TouchableOpacity accessibilityRole="button" style={styles.saveBtn} onPress={handlePasteConfirm}>
                <Text style={styles.saveText}>确认</Text>
              </TouchableOpacity>
            </View>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>
    </>
  );
}

function getStyles(colors: ThemeColors) {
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
    paddingHorizontal: spacing.lg,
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
    marginBottom: spacing.lg2,
  },
  optionsContainer: {
    gap: spacing.base,
    marginBottom: spacing.lg,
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
  formSection: {
    marginTop: spacing.md,
    gap: spacing.md,
  },
  fieldLabel: {
    fontSize: typography.md.fontSize,
    color: colors.textSecondary,
    fontWeight: '500',
  },
  roleRow: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  roleChip: {
    paddingHorizontal: spacing.base,
    paddingVertical: spacing.md,
    borderRadius: radius.xl,
    backgroundColor: colors.bgSoftest,
    borderWidth: 1,
    borderColor: colors.divider,
  },
  roleChipActive: {
    backgroundColor: colors.brandSoft,
    borderColor: colors.brand,
  },
  roleChipText: {
    fontSize: typography.md.fontSize,
    color: colors.textTertiary,
    fontWeight: '500',
  },
  roleChipTextActive: {
    color: colors.brand,
    fontWeight: '600',
  },
  fileNameInput: {
    fontSize: typography.base.fontSize,
    color: colors.textPrimary,
    backgroundColor: colors.bgSoftest,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.base,
    paddingVertical: spacing.md,
    borderWidth: 1,
    borderColor: colors.divider,
  },
  progressContainer: {
    paddingVertical: spacing.xxl,
    alignItems: 'center',
  },
  progressText: {
    fontSize: typography.base.fontSize,
    color: colors.textTertiary,
  },
  errorBox: {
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
  actionRow: {
    flexDirection: 'row',
    gap: spacing.base,
    marginTop: spacing.lg2,
  },
  cancelBtn: {
    flex: 1,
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
  saveBtn: {
    flex: 1,
    paddingVertical: 14,
    backgroundColor: colors.brand,
    borderRadius: radius.xl,
    alignItems: 'center',
  },
  saveText: {
    fontSize: typography.lg.fontSize,
    color: colors.textOnBrand,
    fontWeight: '600',
  },
  // 粘贴 Modal
  pasteModal: {
    backgroundColor: colors.bgApp,
    borderRadius: radius.xxl,
    margin: spacing.xl,
    padding: spacing.lg,
    maxHeight: '70%',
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
  });
}
