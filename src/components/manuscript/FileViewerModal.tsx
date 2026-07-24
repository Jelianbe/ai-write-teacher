import { View, Text, Modal, TouchableOpacity, ScrollView, StyleSheet, Alert } from 'react-native';
import { useState, useEffect, useMemo } from 'react';
import { getAttachedFile, deleteAttachedFile, updateAttachedFile } from '@/db/dao/file-dao';
import { useBookStore } from '@/store/book-store';
import { spacing, radius, typography, useThemeColors, type ThemeColors } from '@/config/theme';
import { Skeleton } from '@/components/shared/Skeleton';
import type { AttachedFile, FileRole } from '@/types/db';

interface FileViewerModalProps {
  visible: boolean;
  fileId: string | null;
  bookId: string;
  onClose: () => void;
}

const ROLE_LABEL: Record<FileRole, string> = {
  outline: '大纲',
  material: '素材',
  general: '常规',
};

export function FileViewerModal({ visible, fileId, bookId, onClose }: FileViewerModalProps) {
  const { colors } = useThemeColors();
  const styles = useMemo(() => getStyles(colors), [colors]);
  const [file, setFile] = useState<AttachedFile | null>(null);
  const [loading, setLoading] = useState(false);
  const { removeFile } = useBookStore();

  useEffect(() => {
    if (visible && fileId) {
      loadFile();
    } else if (!visible) {
      setFile(null);
    }
  }, [visible, fileId]);

  const loadFile = async () => {
    if (!fileId) return;
    setLoading(true);
    try {
      const data = await getAttachedFile(fileId);
      setFile(data);
    } catch {
      setFile(null);
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = () => {
    if (!file) return;
    Alert.alert('删除文件', `确定要删除「${file.file_name}」吗？此操作不可撤销。`, [
      { text: '取消', style: 'cancel' },
      {
        text: '删除',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteAttachedFile(file.id);
            removeFile(bookId, file.id);
            onClose();
          } catch {
            Alert.alert('删除失败', '请稍后重试');
          }
        },
      },
    ]);
  };

  const handleChangeRole = () => {
    if (!file) return;
    const roles: FileRole[] = ['outline', 'material', 'general'];
    const currentIdx = roles.indexOf(file.file_role);
    const nextRole = roles[(currentIdx + 1) % roles.length];

    Alert.alert('更改角色', `将「${file.file_name}」的角色改为「${ROLE_LABEL[nextRole]}」？`, [
      { text: '取消', style: 'cancel' },
      {
        text: '确定',
        onPress: async () => {
          try {
            await updateAttachedFile(file.id, { fileRole: nextRole });
            setFile({ ...file, file_role: nextRole, updated_at: Math.floor(Date.now() / 1000) });
          } catch {
            Alert.alert('更新失败', '请稍后重试');
          }
        },
      },
    ]);
  };

  const formatTime = (sec: number) => {
    const d = new Date(sec * 1000);
    const now = new Date();
    const diffMs = now.getTime() - d.getTime();
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffDays === 0) return '今天';
    if (diffDays === 1) return '昨天';
    if (diffDays < 7) return `${diffDays}天前`;
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };

  const formatSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes}B`;
    if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)}KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)}MB`;
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={styles.container}>
        {/* Navbar */}
        <View style={styles.navbar}>
          <TouchableOpacity accessibilityRole="button" onPress={onClose} style={styles.navBtn} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}>
            <Text style={styles.navBackText}>← 关闭</Text>
          </TouchableOpacity>
        </View>

        {loading ? (
          <View style={styles.center}>
            <Skeleton width="100%" height={200} />
          </View>
        ) : file ? (
          <>
            {/* 文件头部 */}
            <View style={styles.header}>
              <Text style={styles.fileName}>{file.file_name}</Text>
              <View style={styles.metaRow}>
                <View style={styles.roleBadge}>
                  <Text style={styles.roleText}>{ROLE_LABEL[file.file_role]}</Text>
                </View>
                <Text style={styles.metaText}>
                  {formatSize(file.byte_size)} · {formatTime(file.created_at)}
                </Text>
              </View>
            </View>

            {/* 文件内容 */}
            <ScrollView style={styles.contentArea} contentContainerStyle={styles.contentPadding}>
              <Text style={styles.contentText} selectable>
                {file.content}
              </Text>
            </ScrollView>

            {/* 底部操作栏 */}
            <View style={styles.bottomBar}>
              <TouchableOpacity accessibilityRole="button" style={styles.actionBtn} onPress={handleChangeRole} hitSlop={{ top: 4, bottom: 4, left: 2, right: 2 }}>
                <Text style={styles.actionBtnText}>更改角色</Text>
              </TouchableOpacity>
              <TouchableOpacity accessibilityRole="button" style={styles.deleteBtn} onPress={handleDelete} hitSlop={{ top: 4, bottom: 4, left: 2, right: 2 }}>
                <Text style={styles.deleteBtnText}>删除文件</Text>
              </TouchableOpacity>
            </View>
          </>
        ) : (
          <View style={styles.center}>
            <Text style={styles.emptyText}>文件不存在或已被删除</Text>
          </View>
        )}
      </View>
    </Modal>
  );
}

function getStyles(colors: ThemeColors) {
  return StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bgApp,
  },
  navbar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xxl,
    paddingBottom: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
  },
  navBtn: {
    paddingVertical: spacing.sm,
  },
  navBackText: {
    fontSize: typography.base.fontSize,
    color: colors.brand,
    fontWeight: '500',
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyText: {
    fontSize: typography.base.fontSize,
    color: colors.textTertiary,
  },
  header: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
  },
  fileName: {
    fontSize: typography.title.fontSize,
    fontWeight: '700',
    color: colors.textPrimary,
    marginBottom: spacing.md,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  roleBadge: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    backgroundColor: colors.brandSoft,
    borderRadius: radius.md,
  },
  roleText: {
    fontSize: typography.sm.fontSize,
    color: colors.brand,
    fontWeight: '600',
  },
  metaText: {
    fontSize: typography.headingXs.fontSize,
    color: colors.textTertiary,
  },
  contentArea: {
    flex: 1,
  },
  contentPadding: {
    padding: spacing.lg,
  },
  contentText: {
    fontSize: typography.base.fontSize,
    color: colors.textPrimary,
    lineHeight: typography.base.lineHeight,
  },
  bottomBar: {
    flexDirection: 'row',
    gap: spacing.base,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.lg,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
  },
  actionBtn: {
    flex: 1,
    paddingVertical: 14,
    backgroundColor: colors.bgTint,
    borderRadius: radius.xl,
    alignItems: 'center',
  },
  actionBtnText: {
    fontSize: typography.base.fontSize,
    color: colors.textSecondary,
    fontWeight: '500',
  },
  deleteBtn: {
    flex: 1,
    paddingVertical: 14,
    backgroundColor: colors.dangerBg,
    borderRadius: radius.xl,
    alignItems: 'center',
  },
  deleteBtnText: {
    fontSize: typography.base.fontSize,
    color: colors.dangerText,
    fontWeight: '500',
  },
  });
}
