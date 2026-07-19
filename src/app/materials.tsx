import { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  FlatList,
  StyleSheet,
  Alert,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { listAttachedFilesByRole, deleteAttachedFile } from '@/db/dao/file-dao';
import { EmptyState } from '@/components/shared/EmptyState';
import { FileViewerModal } from '@/components/manuscript/FileViewerModal';
import { colors, spacing, radius, typography } from '@/config/theme';
import type { AttachedFile } from '@/types/db';

const ROLE_ICON: Record<string, string> = {
  outline: '📄',
  material: '📝',
  general: '📋',
};

const ROLE_LABEL: Record<string, string> = {
  outline: '大纲',
  material: '素材',
  general: '常规',
};

function formatTime(sec: number): string {
  const d = new Date(sec * 1000);
  const now = new Date();
  const diffMs = now.getTime() - d.getTime();
  const diffDays = Math.floor(diffMs / 86400000);
  if (diffDays === 0) return '今天';
  if (diffDays === 1) return '昨天';
  if (diffDays < 7) return `${diffDays}天前`;
  if (diffDays < 30) return `${Math.floor(diffDays / 7)}周前`;
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes}B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)}KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)}MB`;
}

export default function MaterialsPage() {
  const router = useRouter();
  const { manuscriptId } = useLocalSearchParams<{ manuscriptId?: string }>();
  const [files, setFiles] = useState<AttachedFile[]>([]);
  const [loading, setLoading] = useState(true);
  const [viewingFileId, setViewingFileId] = useState<string | null>(null);

  const loadMaterials = useCallback(async () => {
    if (!manuscriptId) {
      setLoading(false);
      return;
    }
    try {
      const materialFiles = await listAttachedFilesByRole(manuscriptId, 'material');
      setFiles(materialFiles);
    } catch {
      // 静默失败
    } finally {
      setLoading(false);
    }
  }, [manuscriptId]);

  useEffect(() => {
    loadMaterials();
  }, [loadMaterials]);

  const handleDelete = useCallback((file: AttachedFile) => {
    Alert.alert('删除文件', `确定要删除「${file.file_name}」吗？`, [
      { text: '取消', style: 'cancel' },
      {
        text: '删除',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteAttachedFile(file.id);
            setFiles((prev) => prev.filter((f) => f.id !== file.id));
          } catch {
            Alert.alert('删除失败', '请稍后重试');
          }
        },
      },
    ]);
  }, []);

  const renderFileItem = ({ item }: { item: AttachedFile }) => (
    <TouchableOpacity
      style={styles.fileCard}
      onPress={() => setViewingFileId(item.id)}
      onLongPress={() => handleDelete(item)}
      activeOpacity={0.7}
    >
      <Text style={styles.fileIcon}>{ROLE_ICON[item.file_role] || '📋'}</Text>
      <View style={styles.fileInfo}>
        <View style={styles.fileNameRow}>
          <Text style={styles.fileName} numberOfLines={1}>
            {item.file_name}
          </Text>
          <View style={styles.roleBadge}>
            <Text style={styles.roleBadgeText}>{ROLE_LABEL[item.file_role] || '常规'}</Text>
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
      {/* Navbar */}
      <View style={styles.navbar}>
        <TouchableOpacity onPress={() => router.back()} style={styles.navBackBtn}>
          <Text style={styles.navBackText}>← 返回</Text>
        </TouchableOpacity>
        <Text style={styles.navTitle}>素材</Text>
        <View style={styles.uploadBtnPlaceholder} />
      </View>

      {/* Materials list */}
      {loading ? (
        <View style={styles.loadingContainer}>
          <Text style={styles.loadingText}>加载中...</Text>
        </View>
      ) : (
        <FlatList
          data={files}
          keyExtractor={(item) => item.id}
          renderItem={renderFileItem}
          contentContainerStyle={styles.listContent}
          ListEmptyComponent={
            <EmptyState
              icon="📎"
              title="还没有素材"
              description="在文件 Tab 中上传并标记为「素材」角色的文件会显示在这里"
            />
          }
          ItemSeparatorComponent={() => <View style={styles.separator} />}
        />
      )}

      {/* 文件查看器 */}
      <FileViewerModal
        visible={viewingFileId !== null}
        fileId={viewingFileId}
        bookId={manuscriptId || ''}
        onClose={() => setViewingFileId(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bgApp,
  },
  navbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.lg,
    borderBottomWidth: 2,
    borderBottomColor: colors.brand,
    backgroundColor: colors.bgApp,
  },
  navBackBtn: {
    paddingVertical: spacing.sm,
  },
  navBackText: {
    fontSize: typography.base.fontSize,
    color: colors.brand,
    fontWeight: '500',
  },
  navTitle: {
    fontSize: typography.headingSm.fontSize,
    fontWeight: typography.headingSm.fontWeight,
    color: colors.textPrimary,
  },
  uploadBtnPlaceholder: {
    width: spacing.xxl,
    height: spacing.xxl,
  },
  loadingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.xxl * 2,
  },
  loadingText: {
    fontSize: typography.base.fontSize,
    color: colors.textTertiary,
  },
  listContent: {
    padding: spacing.lg,
    paddingBottom: spacing.xxl * 2,
    flexGrow: 1,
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
