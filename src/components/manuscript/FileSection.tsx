import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  FlatList,
  StyleSheet,
  Alert,
} from 'react-native';
import { deleteAttachedFile } from '@/db/dao/file-dao';
import { useBookStore } from '@/store/book-store';
import { EmptyState } from '@/components/shared/EmptyState';
import { Icon } from '@/components/shared/Icon';
import { MaterialUploadSheet } from '@/components/modals/MaterialUploadSheet';
import { FileViewerModal } from '@/components/manuscript/FileViewerModal';
import { spacing, radius, typography, useThemeColors, type ThemeColors } from '@/config/theme';
import type { AttachedFile, FileRole } from '@/types/db';

interface FileSectionProps {
  manuscriptId: string;
  manuscriptTitle: string;
}

const ROLE_LABEL: Record<FileRole, string> = {
  outline: '大纲',
  material: '素材',
  general: '常规',
};

const ROLE_ICON: Record<FileRole, string> = {
  outline: 'document',
  material: 'create',
  general: 'clipboard',
};

export function FileSection({ manuscriptId, manuscriptTitle }: FileSectionProps) {
  const { colors } = useThemeColors();
  const styles = useMemo(() => getStyles(colors), [colors]);
  const { filesCache, loadFiles, removeFile } = useBookStore();
  const [showUploadSheet, setShowUploadSheet] = useState(false);
  const [viewingFileId, setViewingFileId] = useState<string | null>(null);

  const files = filesCache[manuscriptId] || [];

  useEffect(() => {
    if (manuscriptId) {
      loadFiles(manuscriptId);
    }
  }, [manuscriptId]);

  const handleDelete = useCallback((file: AttachedFile) => {
    Alert.alert('删除文件', `确定要删除「${file.file_name}」吗？`, [
      { text: '取消', style: 'cancel' },
      {
        text: '删除',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteAttachedFile(file.id);
            removeFile(manuscriptId, file.id);
          } catch {
            Alert.alert('删除失败', '请稍后重试');
          }
        },
      },
    ]);
  }, [manuscriptId, removeFile]);

  const formatTime = (sec: number) => {
    const d = new Date(sec * 1000);
    const now = new Date();
    const diffMs = now.getTime() - d.getTime();
    const diffDays = Math.floor(diffMs / 86400000);
    if (diffDays === 0) return '今天';
    if (diffDays === 1) return '昨天';
    if (diffDays < 7) return `${diffDays}天前`;
    if (diffDays < 30) return `${Math.floor(diffDays / 7)}周前`;
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  };

  const formatSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes}B`;
    if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)}KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)}MB`;
  };

  const renderFileItem = ({ item }: { item: AttachedFile }) => (
    <TouchableOpacity accessibilityRole="button"
      style={styles.fileCard}
      onPress={() => setViewingFileId(item.id)}
      onLongPress={() => handleDelete(item)}
      activeOpacity={0.7}
      hitSlop={{ top: 2, bottom: 2, left: 0, right: 0 }}
    >
      <Icon name={ROLE_ICON[item.file_role]} size={28} color={colors.textTertiary} />
      <View style={styles.fileInfo}>
        <View style={styles.fileNameRow}>
          <Text style={styles.fileName} numberOfLines={1}>
            {item.file_name}
          </Text>
          <View style={styles.roleBadge}>
            <Text style={styles.roleBadgeText}>{ROLE_LABEL[item.file_role]}</Text>
          </View>
        </View>
        <Text style={styles.fileMeta}>
          {formatSize(item.byte_size)} · {formatTime(item.updated_at)}
        </Text>
      </View>
      <Text style={styles.viewArrow}>›</Text>
    </TouchableOpacity>
  );

  return (
    <View style={styles.container}>
      {/* Section Header */}
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>素材文件</Text>
        <TouchableOpacity accessibilityRole="button"
          style={styles.uploadBtn}
          onPress={() => setShowUploadSheet(true)}
          activeOpacity={0.7}
          hitSlop={{ top: 6, bottom: 6, left: 2, right: 2 }}
        >
          <View style={styles.uploadBtnContent}>
            <Icon name="attach" size={typography.md.fontSize} color={colors.brand} />
            <Text style={styles.uploadBtnText}>添加素材</Text>
          </View>
        </TouchableOpacity>
      </View>

      {files.length === 0 ? (
        <EmptyState
          icon={<Icon name="folder-open" size={48} color={colors.textTertiary} />}
          title="还没有素材文件"
          description="上传大纲、人物表、世界观等参考文档，在对话中引用后 AI 可以读取这些内容"
          ctaText="上传素材"
          onCtaPress={() => setShowUploadSheet(true)}
        />
      ) : (
        <FlatList
          data={files}
          keyExtractor={(item) => item.id}
          renderItem={renderFileItem}
          scrollEnabled={false}
          contentContainerStyle={styles.listContent}
          ItemSeparatorComponent={() => <View style={styles.separator} />}
        />
      )}

      {/* 上传 BottomSheet */}
      <MaterialUploadSheet
        visible={showUploadSheet}
        onClose={() => setShowUploadSheet(false)}
        bookId={manuscriptId}
        bookTitle={manuscriptTitle}
      />

      {/* 文件查看器 */}
      <FileViewerModal
        visible={viewingFileId !== null}
        fileId={viewingFileId}
        bookId={manuscriptId}
        onClose={() => setViewingFileId(null)}
      />
    </View>
  );
}

function getStyles(colors: ThemeColors) {
  return StyleSheet.create({
  container: {
    minHeight: 300,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.base,
  },
  sectionTitle: {
    fontSize: typography.lg.fontSize,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  uploadBtn: {
    paddingHorizontal: spacing.base,
    paddingVertical: spacing.md,
    backgroundColor: colors.brandSoft,
    borderRadius: radius.md,
  },
  uploadBtnContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  uploadBtnText: {
    fontSize: typography.md.fontSize,
    color: colors.brand,
    fontWeight: '500',
  },
  listContent: {
    gap: 0,
  },
  separator: {
    height: spacing.md,
  },
  fileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.lg,
    backgroundColor: colors.bgSubtle,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.divider,
    gap: spacing.base,
  },
  fileIcon: {
    fontSize: 28,
  },
  fileInfo: {
    flex: 1,
  },
  fileNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginBottom: spacing.xs,
  },
  fileName: {
    fontSize: typography.base.fontSize,
    fontWeight: '600',
    color: colors.textPrimary,
    flex: 1,
  },
  roleBadge: {
    paddingHorizontal: spacing.md,
    paddingVertical: 2,
    backgroundColor: colors.brandSoft,
    borderRadius: radius.md,
  },
  roleBadgeText: {
    fontSize: typography.sm.fontSize,
    color: colors.brand,
    fontWeight: '600',
  },
  fileMeta: {
    fontSize: typography.headingXs.fontSize,
    color: colors.textTertiary,
  },
  viewArrow: {
    fontSize: 24,
    color: colors.textDisabled,
  },
  });
}
