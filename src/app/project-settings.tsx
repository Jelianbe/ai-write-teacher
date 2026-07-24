import { useEffect, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Alert,
  StyleSheet,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  getManuscript,
  updateManuscript,
  deleteManuscript,
} from '@/db/dao/basic-dao';
import { useBookStore } from '@/store/book-store';
import { PageHeader } from '@/components/shared/PageHeader';
import { SkeletonForm } from '@/components/shared/Skeleton';
import type { Manuscript } from '@/types/db';
import { colors, spacing, radius, typography } from '@/config/theme';
import { showToast } from '@/store/toast-store';

const GENRES = ['长篇小说', '中篇', '短篇'];

export default function ProjectSettingsPage() {
  const router = useRouter();
  const { updateManuscriptInfo, removeManuscript } = useBookStore();
  const { manuscriptId, title: initialTitle } = useLocalSearchParams<{
    manuscriptId: string;
    title?: string;
  }>();

  const [manuscript, setManuscript] = useState<Manuscript | null>(null);
  const [name, setName] = useState(initialTitle || '');
  const [genre, setGenre] = useState('');
  const [description, setDescription] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (manuscriptId) loadManuscript();
  }, [manuscriptId]);

  const loadManuscript = async () => {
    if (!manuscriptId) return;
    try {
      const m = await getManuscript(manuscriptId);
      if (m) {
        setManuscript(m);
        setName(m.title);
        setGenre(m.genre || '');
        setDescription(m.description || '');
        // Tags parsing from genre if applicable, or set manually
        setTags(m.genre ? [m.genre] : []);
      }
    } catch (e) {
      console.warn('加载作品失败', e);
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    if (!name.trim()) {
      Alert.alert('提示', '请输入作品名称');
      return;
    }
    if (!manuscriptId) return;
    try {
      await updateManuscript(manuscriptId, {
        title: name.trim(),
        genre,
        description: description.trim(),
      });
      // 通知 book-store 稿件信息已变更
      updateManuscriptInfo(manuscriptId, {
        title: name.trim(),
        genre,
        description: description.trim(),
      });
      showToast('设置已保存', 'success');
      setTimeout(() => router.back(), 800);
    } catch (e) {
      showToast(e instanceof Error ? e.message : '请稍后重试', 'error');
    }
  };

  const handleDelete = () => {
    Alert.alert(
      '删除项目',
      '删除后将无法恢复，所有章节和诊断记录也将一并删除。确定继续吗？',
      [
        { text: '取消', style: 'cancel' },
        {
          text: '删除',
          style: 'destructive',
          onPress: async () => {
            if (!manuscriptId) return;
            try {
              await deleteManuscript(manuscriptId);
              removeManuscript(manuscriptId);
              router.replace('/bookshelf');
            } catch (e) {
              Alert.alert('删除失败', e instanceof Error ? e.message : '请稍后重试');
            }
          },
        },
      ],
    );
  };

  const addTag = () => {
    if (Alert.prompt) {
      Alert.prompt('添加标签', '输入标签名称', (text) => {
        if (text && text.trim() && !tags.includes(text.trim())) {
          setTags([...tags, text.trim()]);
        }
      });
    } else {
      // Fallback when Alert.prompt not available
      setTags([...tags, `标签${tags.length + 1}`]);
    }
  };

  const removeTag = (index: number) => {
    setTags(tags.filter((_, i) => i !== index));
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <SkeletonForm />
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.scrollContent}
      keyboardShouldPersistTaps="handled"
    >
      <PageHeader
        title="项目设置"
        onBack={() => router.back()}
        breadcrumbs={['书架', name || '作品', '设置']}
        rightAction={{
          label: '保存',
          onPress: handleSave,
        }}
      />

      {/* 作品名称 */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>作品信息</Text>

        <Text style={styles.inputLabel}>作品名称</Text>
        <TextInput
          accessibilityLabel="作品名称"
          accessibilityHint="修改作品的名称"
          style={styles.textInput}
          value={name}
          onChangeText={setName}
          placeholder="作品名称"
          placeholderTextColor={colors.textDisabled}
        />

        <Text style={styles.inputLabel}>体裁</Text>
        <View style={styles.chipGroup}>
          {GENRES.map((g) => (
            <TouchableOpacity accessibilityRole="button"
              key={g}
              style={[styles.chip, genre === g && styles.chipActive]}
              onPress={() => setGenre(g)}
              activeOpacity={0.7}
              hitSlop={{ top: 6, bottom: 6, left: 2, right: 2 }}
            >
              <Text style={[styles.chipText, genre === g && styles.chipTextActive]}>
                {g}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <Text style={styles.inputLabel}>简介</Text>
        <TextInput
          accessibilityLabel="作品简介"
          accessibilityHint="修改作品的简介描述"
          style={[styles.textInput, styles.textArea]}
          value={description}
          onChangeText={setDescription}
          placeholder="简要描述..."
          placeholderTextColor={colors.textDisabled}
          multiline
          numberOfLines={3}
          textAlignVertical="top"
        />
      </View>

      {/* 标签 */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>标签</Text>
        <View style={styles.tagContainer}>
          {tags.map((tag, i) => (
            <View key={i} style={styles.tag}>
              <Text style={styles.tagText}>{tag}</Text>
              <TouchableOpacity accessibilityRole="button" onPress={() => removeTag(i)} style={styles.tagRemove} hitSlop={{ top: 13, bottom: 13, left: 13, right: 13 }}>
                <Text style={styles.tagRemoveText}>×</Text>
              </TouchableOpacity>
            </View>
          ))}
          <TouchableOpacity accessibilityRole="button" style={styles.addTagBtn} onPress={addTag} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}>
            <Text style={styles.addTagText}>+ 添加标签</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* 统计信息 */}
      {manuscript && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>统计信息</Text>
          <View style={styles.statCard}>
            <Text style={styles.statText}>
              创建于 {new Date(manuscript.created_at).toLocaleDateString('zh-CN')}
            </Text>
          </View>
        </View>
      )}

      {/* 危险区 */}
      <View style={styles.section}>
        <Text style={[styles.sectionTitle, styles.dangerSectionTitle]}>危险区</Text>
        <TouchableOpacity accessibilityRole="button" style={styles.deleteBtn} onPress={handleDelete} hitSlop={{ top: 4, bottom: 4, left: 2, right: 2 }}>
          <Text style={styles.deleteBtnText}>删除项目</Text>
        </TouchableOpacity>
        <Text style={styles.deleteWarning}>
          删除后数据不可恢复，请谨慎操作
        </Text>
      </View>

      <View style={styles.bottomSpacer} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bgApp,
  },
  scrollContent: {
    padding: spacing.lg,
  },
  loadingContainer: {
    flex: 1,
    backgroundColor: colors.bgApp,
  },
  section: {
    marginBottom: spacing.xl,
  },
  sectionTitle: {
    fontSize: typography.headingXs.fontSize,
    fontWeight: typography.headingXs.fontWeight,
    color: colors.textSecondary,
    marginBottom: spacing.base,
  },
  dangerSectionTitle: {
    color: colors.danger,
  },
  inputLabel: {
    fontSize: typography.base.fontSize,
    fontWeight: '500',
    color: colors.textSecondary,
    marginBottom: spacing.md,
    marginTop: spacing.base,
  },
  textInput: {
    borderWidth: 1,
    borderColor: colors.divider,
    borderRadius: radius.base,
    paddingHorizontal: spacing.base,
    paddingVertical: spacing.md,
    fontSize: typography.base.fontSize,
    color: colors.textPrimary,
    backgroundColor: colors.bgSubtle,
  },
  textArea: {
    minHeight: 80,
  },
  chipGroup: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  chip: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.divider,
    backgroundColor: colors.bgSubtle,
  },
  chipActive: {
    borderColor: colors.brand,
    backgroundColor: colors.brandSoft,
  },
  chipText: {
    fontSize: typography.base.fontSize,
    color: colors.textSecondary,
    fontWeight: '500',
  },
  chipTextActive: {
    color: colors.brand,
  },
  tagContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
  },
  tag: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.brandSoft,
    borderRadius: radius.xl,
    paddingHorizontal: spacing.base,
    paddingVertical: spacing.sm,
    gap: spacing.sm,
  },
  tagText: {
    fontSize: typography.md.fontSize,
    color: colors.brand,
    fontWeight: '500',
  },
  tagRemove: {
    width: 18,
    height: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tagRemoveText: {
    fontSize: 14,
    color: colors.brand,
    fontWeight: '600',
  },
  addTagBtn: {
    paddingHorizontal: spacing.base,
    paddingVertical: spacing.sm,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.divider,
    borderStyle: 'dashed',
  },
  addTagText: {
    fontSize: typography.md.fontSize,
    color: colors.textTertiary,
  },
  statCard: {
    backgroundColor: colors.bgSubtle,
    borderRadius: radius.base,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.divider,
  },
  statText: {
    fontSize: typography.base.fontSize,
    color: colors.textTertiary,
  },
  deleteBtn: {
    backgroundColor: colors.dangerBg,
    borderRadius: radius.base,
    paddingVertical: spacing.lg2,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.danger,
  },
  deleteBtnText: {
    fontSize: typography.base.fontSize,
    fontWeight: '600',
    color: colors.danger,
  },
  deleteWarning: {
    fontSize: typography.md.fontSize,
    color: colors.textTertiary,
    textAlign: 'center',
    marginTop: spacing.md,
  },
  bottomSpacer: {
    height: spacing.xxl * 2,
  },
});
