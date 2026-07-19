import { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Alert,
  StyleSheet,
} from 'react-native';
import { useRouter } from 'expo-router';
import { createManuscript } from '@/db/dao/basic-dao';
import { useBookStore } from '@/store/book-store';
import { colors, spacing, radius, typography } from '@/config/theme';

const GENRES = ['长篇小说', '中篇小说', '短篇'] as const;
const LANGUAGES = ['中文', 'English'] as const;

export default function CreateProjectPage() {
  const router = useRouter();
  const { addManuscript } = useBookStore();
  const [title, setTitle] = useState('');
  const [genre, setGenre] = useState<string>('长篇小说');
  const [description, setDescription] = useState('');
  const [language, setLanguage] = useState<string>('中文');

  const handleCreate = async () => {
    if (!title.trim()) {
      Alert.alert('提示', '请输入作品名称');
      return;
    }
    try {
      const id = await createManuscript({
        title: title.trim(),
        genre,
        description: description.trim() || undefined,
        language,
      });
      // 乐观推入 book-store 缓存，bookshelf 页使用 focus 刷新时会加载全量
      addManuscript({
        id,
        title: title.trim(),
        description: description.trim() || '',
        genre,
        language,
        status: 'active',
        sort_order: 0,
        created_at: Date.now() / 1000,
        updated_at: Date.now() / 1000,
      });
      router.replace('/bookshelf');
    } catch (e) {
      Alert.alert('创建失败', e instanceof Error ? e.message : '请稍后重试');
    }
  };

  const handleCancel = () => {
    router.back();
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.scrollContent}
      keyboardShouldPersistTaps="handled"
    >
      {/* Navbar */}
      <View style={styles.navbar}>
        <TouchableOpacity onPress={handleCancel} style={styles.navBackBtn}>
          <Text style={styles.navBackText}>← 返回</Text>
        </TouchableOpacity>
        <Text style={styles.navTitle}>新建作品</Text>
        <View style={styles.navSpacer} />
      </View>

      {/* Section 1: 作品信息 */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>作品信息</Text>

        <Text style={styles.inputLabel}>作品名称</Text>
        <TextInput
          style={styles.textInput}
          value={title}
          onChangeText={setTitle}
          placeholder="给你的作品起个名字"
          placeholderTextColor={colors.textDisabled}
          autoFocus
        />

        <Text style={styles.inputLabel}>体裁</Text>
        <View style={styles.chipGroup}>
          {GENRES.map((g) => (
            <TouchableOpacity
              key={g}
              style={[styles.chip, genre === g && styles.chipActive]}
              onPress={() => setGenre(g)}
              activeOpacity={0.7}
            >
              <Text style={[styles.chipText, genre === g && styles.chipTextActive]}>
                {g}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <Text style={styles.inputLabel}>简介</Text>
        <TextInput
          style={[styles.textInput, styles.textArea]}
          value={description}
          onChangeText={setDescription}
          placeholder="简要描述这部作品的构思..."
          placeholderTextColor={colors.textDisabled}
          multiline
          numberOfLines={3}
          textAlignVertical="top"
        />
      </View>

      {/* Section 2: 初始设置 */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>初始设置</Text>

        <Text style={styles.inputLabel}>默认语言</Text>
        <View style={styles.chipGroup}>
          {LANGUAGES.map((l) => (
            <TouchableOpacity
              key={l}
              style={[styles.chip, language === l && styles.chipActive]}
              onPress={() => setLanguage(l)}
              activeOpacity={0.7}
            >
              <Text style={[styles.chipText, language === l && styles.chipTextActive]}>
                {l}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {/* Section 3: 导入已有内容 */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>导入已有内容</Text>
        <TouchableOpacity
          style={styles.importZone}
          onPress={() => router.push('/import-confirm')}
          activeOpacity={0.7}
        >
          <Text style={styles.importIcon}>📂</Text>
          <Text style={styles.importTitle}>点击上传或拖拽文件</Text>
          <Text style={styles.importHint}>支持 .txt .docx .md 格式</Text>
        </TouchableOpacity>
      </View>

      {/* Bottom buttons */}
      <View style={styles.bottomButtons}>
        <TouchableOpacity style={styles.cancelBtn} onPress={handleCancel}>
          <Text style={styles.cancelBtnText}>取 消</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.createBtn} onPress={handleCreate}>
          <Text style={styles.createBtnText}>创建作品</Text>
        </TouchableOpacity>
      </View>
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
    paddingBottom: spacing.xxl * 2,
  },
  navbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.lg2,
    paddingVertical: spacing.md,
  },
  navBackBtn: {
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.sm,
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
  navSpacer: {
    width: spacing.xxl,
  },
  section: {
    marginBottom: spacing.xl,
  },
  sectionTitle: {
    fontSize: typography.headingXs.fontSize,
    fontWeight: typography.headingXs.fontWeight,
    color: colors.textSecondary,
    marginBottom: spacing.md,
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
  importZone: {
    borderWidth: 2,
    borderColor: colors.divider,
    borderStyle: 'dashed',
    borderRadius: radius.xl,
    paddingVertical: spacing.xxl,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
  },
  importIcon: {
    fontSize: 32,
  },
  importTitle: {
    fontSize: typography.base.fontSize,
    color: colors.textSecondary,
    fontWeight: '500',
  },
  importHint: {
    fontSize: typography.md.fontSize,
    color: colors.textTertiary,
  },
  bottomButtons: {
    flexDirection: 'row',
    gap: spacing.base,
    marginTop: spacing.md,
  },
  cancelBtn: {
    flex: 1,
    backgroundColor: colors.bgSubtle,
    borderRadius: radius.base,
    paddingVertical: spacing.lg2,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.divider,
  },
  cancelBtnText: {
    fontSize: typography.base.fontSize,
    fontWeight: '500',
    color: colors.textSecondary,
  },
  createBtn: {
    flex: 2,
    backgroundColor: colors.brand,
    borderRadius: radius.base,
    paddingVertical: spacing.lg2,
    alignItems: 'center',
  },
  createBtnText: {
    fontSize: typography.base.fontSize,
    fontWeight: '600',
    color: colors.textOnBrand,
  },
});
