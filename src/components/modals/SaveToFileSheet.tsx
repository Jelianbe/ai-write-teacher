import { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  Modal,
  TouchableOpacity,
  TextInput,
  StyleSheet,
  Alert,
} from 'react-native';
import { createAttachedFile } from '@/db/dao/file-dao';
import { useBookStore } from '@/store/book-store';
import { spacing, radius, typography, useThemeColors, type ThemeColors } from '@/config/theme';
import type { FileRole } from '@/types/db';

interface SaveToFileSheetProps {
  visible: boolean;
  onClose: () => void;
  content: string;
  bookId: string;
  bookTitle: string;
  suggestedRole?: FileRole;
  suggestedFileName?: string;
}

const FILE_ROLES: { key: FileRole; label: string }[] = [
  { key: 'general', label: '常规' },
  { key: 'outline', label: '大纲' },
  { key: 'material', label: '素材' },
];

export function SaveToFileSheet({
  visible,
  onClose,
  content,
  bookId,
  bookTitle,
  suggestedRole,
  suggestedFileName,
}: SaveToFileSheetProps) {
  const { colors } = useThemeColors();
  const styles = useMemo(() => getStyles(colors), [colors]);
  const [fileRole, setFileRole] = useState<FileRole>(suggestedRole || 'general');
  const [fileName, setFileName] = useState(suggestedFileName || '');
  const [saving, setSaving] = useState(false);

  const { addFile } = useBookStore();

  useEffect(() => {
    if (visible) {
      setFileRole(suggestedRole || 'general');
      // 预填文件名：用户指定 > 内容首行截取 > 日期默认
      if (suggestedFileName) {
        setFileName(suggestedFileName);
      } else if (content) {
        const firstLine = content.trim().split(/\r?\n/)[0].slice(0, 40);
        setFileName(firstLine || `AI 回复 - ${new Date().toLocaleDateString()}`);
      }
    }
  }, [visible, suggestedRole, suggestedFileName, content]);

  const handleSave = async () => {
    if (!content.trim()) {
      Alert.alert('提示', '内容为空，无法保存');
      return;
    }

    setSaving(true);
    try {
      const finalName = fileName.trim() || '未命名';
      const file = await createAttachedFile({
        bookId,
        fileName: finalName,
        fileRole,
        content,
      });
      addFile(bookId, file);
      onClose();
    } catch (e) {
      Alert.alert('保存失败', e instanceof Error ? e.message : '请稍后重试');
    } finally {
      setSaving(false);
    }
  };

  return (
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
          <Text style={styles.title}>保存到文件</Text>
          <Text style={styles.subtitle}>保存到《{bookTitle}》</Text>

          {/* 角色选择 */}
          <Text style={styles.fieldLabel}>文件角色</Text>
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

          {/* 文件名 */}
          <Text style={styles.fieldLabel}>文件名</Text>
          <TextInput
            accessibilityLabel="文件名"
            accessibilityHint="输入要保存的文件名称"
            style={styles.fileNameInput}
            value={fileName}
            onChangeText={setFileName}
            placeholder="请输入文件名"
            placeholderTextColor={colors.textDisabled}
          />

          {/* 操作按钮 */}
          <View style={styles.actionRow}>
            <TouchableOpacity accessibilityRole="button" style={styles.cancelBtn} onPress={onClose}>
              <Text style={styles.cancelText}>取消</Text>
            </TouchableOpacity>
            <TouchableOpacity accessibilityRole="button"
              style={[styles.saveBtn, saving && styles.saveBtnDisabled]}
              onPress={handleSave}
              disabled={saving}
            >
              <Text style={styles.saveText}>{saving ? '保存中...' : '保存'}</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </TouchableOpacity>
    </Modal>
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
    marginBottom: spacing.xs,
  },
  subtitle: {
    fontSize: typography.base.fontSize,
    color: colors.textTertiary,
    textAlign: 'center',
    marginBottom: spacing.lg2,
  },
  fieldLabel: {
    fontSize: typography.md.fontSize,
    color: colors.textSecondary,
    fontWeight: '500',
    marginBottom: spacing.md,
    marginTop: spacing.md,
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
  actionRow: {
    flexDirection: 'row',
    gap: spacing.base,
    marginTop: spacing.xl,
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
  saveBtnDisabled: {
    opacity: 0.6,
  },
  saveText: {
    fontSize: typography.lg.fontSize,
    color: colors.textOnBrand,
    fontWeight: '600',
  },
  });
}
