import { useState } from 'react';
import { View, Text, TouchableOpacity, ScrollView, StyleSheet, Alert } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useFocusRefresh } from '@/hooks/useFocusRefresh';
import { EmptyState } from '@/components/shared/EmptyState';
import { MaterialCard, type MaterialItemData } from '@/components/materials/MaterialCard';
import { colors, spacing, radius, typography } from '@/config/theme';

const MOCK_MATERIALS: MaterialItemData[] = [
  { id: '1', name: '角色设定大纲', type: 'pdf', typeLabel: 'PDF', size: '234KB', relatedChapter: '第1章', timeAgo: '3天前' },
  { id: '2', name: '世界观地图', type: 'image', typeLabel: 'PNG', size: '1.2MB', relatedChapter: '第5章', timeAgo: '1周前' },
  { id: '3', name: '古代服饰参考', type: 'bookmark', typeLabel: '网页书签', relatedChapter: '第7章', timeAgo: '2周前' },
  { id: '4', name: '对话风格样本', type: 'text', typeLabel: 'TXT', size: '8KB', relatedChapter: '第3章', timeAgo: '3周前' },
];

const FILTERS = ['全部', '图片', '文档', '参考链接'] as const;

export default function MaterialsPage() {
  const router = useRouter();
  const { manuscriptId } = useLocalSearchParams<{ manuscriptId?: string }>();
  const [activeFilter, setActiveFilter] = useState<string>('全部');
  const [materials] = useState<MaterialItemData[]>(MOCK_MATERIALS);

  const filteredMaterials = materials.filter((m) => {
    if (activeFilter === '全部') return true;
    if (activeFilter === '图片') return m.type === 'image';
    if (activeFilter === '文档') return m.type === 'pdf' || m.type === 'text';
    if (activeFilter === '参考链接') return m.type === 'bookmark';
    return true;
  });

  return (
    <View style={styles.container}>
      {/* Navbar */}
      <View style={styles.navbar}>
        <TouchableOpacity onPress={() => router.back()} style={styles.navBackBtn}>
          <Text style={styles.navBackText}>← 返回</Text>
        </TouchableOpacity>
        <Text style={styles.navTitle}>素材</Text>
        <TouchableOpacity
          style={styles.uploadBtn}
          onPress={() => Alert.alert('提示', '上传素材功能开发中')}
        >
          <Text style={styles.uploadBtnText}>+</Text>
        </TouchableOpacity>
      </View>

      {/* Filter chips */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.filterRow}
        contentContainerStyle={styles.filterContent}
      >
        {FILTERS.map((f) => (
          <TouchableOpacity
            key={f}
            style={[styles.filterChip, activeFilter === f && styles.filterChipActive]}
            onPress={() => setActiveFilter(f)}
            activeOpacity={0.7}
          >
            <Text style={[styles.filterChipText, activeFilter === f && styles.filterChipTextActive]}>
              {f}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {/* Materials list */}
      <ScrollView contentContainerStyle={styles.listContent}>
        {filteredMaterials.length === 0 ? (
          <EmptyState
            icon="📎"
            title="还没有素材"
            description="上传写作相关的参考资料"
          />
        ) : (
          filteredMaterials.map((item) => (
            <MaterialCard
              key={item.id}
              item={item}
              onPress={(it) => Alert.alert(it.name, '文件查看器开发中')}
            />
          ))
        )}
      </ScrollView>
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
  uploadBtn: {
    width: spacing.xxl,
    height: spacing.xxl,
    borderRadius: radius.base,
    backgroundColor: colors.brand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  uploadBtnText: {
    fontSize: 18,
    color: colors.textOnBrand,
    fontWeight: '600',
  },
  filterRow: {
    maxHeight: spacing.huge,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
  },
  filterContent: {
    flexDirection: 'row',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.base,
    gap: spacing.md,
  },
  filterChip: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderRadius: radius.xl,
    backgroundColor: colors.bgSubtle,
    borderWidth: 1,
    borderColor: colors.divider,
  },
  filterChipActive: {
    backgroundColor: colors.brandSoft,
    borderColor: colors.brand,
  },
  filterChipText: {
    fontSize: typography.md.fontSize,
    color: colors.textSecondary,
    fontWeight: '500',
  },
  filterChipTextActive: {
    color: colors.brand,
  },
  listContent: {
    padding: spacing.lg,
    paddingBottom: spacing.xxl * 2,
  },
});
