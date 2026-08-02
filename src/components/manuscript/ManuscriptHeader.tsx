import { useMemo } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { radius, spacing, typography, iconSize, useThemeColors, type ThemeColors } from '@/config/theme';

const SUB_TABS = ['章节', '对话', '文件', '卡片'] as const;

interface ManuscriptHeaderProps {
  title: string;
  subtitle: string;
  chapterCount: number;
  manuscriptId?: string;
  activeTab: string;
  onTabPress: (tab: string) => void;
  onMorePress: () => void;
}

export function ManuscriptHeader({
  title,
  subtitle,
  chapterCount,
  activeTab,
  onTabPress,
  onMorePress,
}: ManuscriptHeaderProps) {
  const { colors } = useThemeColors();
  const insets = useSafeAreaInsets();
  const styles = useMemo(() => getStyles(colors, insets.top), [colors, insets.top]);
  const router = useRouter();

  return (
    <>
      <View style={styles.navbar}>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel="返回书架" accessibilityHint="返回到书架页面" onPress={() => router.back()} style={styles.navBackBtn} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
          <Ionicons name="chevron-back" size={iconSize.lg} color={colors.textPrimary} />
        </TouchableOpacity>
        <TouchableOpacity accessibilityRole="button" style={styles.navMoreBtn} onPress={onMorePress} hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}>
          <Text style={styles.navMoreIcon}>···</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.header}>
        <View style={styles.titleRow}>
          <Text style={styles.title} numberOfLines={1}>{title}</Text>
          <View style={styles.chapterCountBadge}>
            <Text style={styles.chapterCountText}>{chapterCount} 章</Text>
          </View>
        </View>
        {!!subtitle && <Text style={styles.subtitle}>{subtitle}</Text>}
      </View>

      <View style={styles.subTabBar}>
        {SUB_TABS.map((tab) => (
          <TouchableOpacity accessibilityRole="button"
            key={tab}
            style={[styles.subTab, activeTab === tab && styles.subTabActive]}
            onPress={() => onTabPress(tab)}
            hitSlop={{ top: 2, bottom: 2, left: 0, right: 0 }}
          >
            <Text style={[styles.subTabText, activeTab === tab && styles.subTabTextActive]}>
              {tab}
            </Text>
          </TouchableOpacity>
        ))}
      </View>
    </>
  );
}

function getStyles(colors: ThemeColors, safeTop: number) {
  return StyleSheet.create({
  navbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
    paddingTop: safeTop,
  },
  navBackBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 44,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.sm,
  },
  navMoreBtn: {
    width: spacing.xxl,
    height: spacing.xxl,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.base,
  },
  navMoreIcon: {
    fontSize: 20,
    fontWeight: '700',
    color: colors.textSecondary,
    letterSpacing: -2,
  },
  header: {
    marginBottom: spacing.md,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    marginBottom: spacing.sm,
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
    color: colors.textPrimary,
    flex: 1,
  },
  chapterCountBadge: {
    backgroundColor: colors.bgSubtle,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.divider,
  },
  chapterCountText: {
    fontSize: typography.md.fontSize,
    color: colors.textSecondary,
    fontWeight: '500',
  },
  subtitle: {
    fontSize: typography.base.fontSize,
    color: colors.textTertiary,
  },
  subTabBar: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
    marginBottom: spacing.base,
  },
  subTab: {
    paddingVertical: spacing.base,
    paddingHorizontal: spacing.lg,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  subTabActive: {
    borderBottomColor: colors.brand,
  },
  subTabText: {
    fontSize: typography.base.fontSize,
    color: colors.textTertiary,
    fontWeight: '500',
  },
  subTabTextActive: {
    color: colors.brand,
    fontWeight: '600',
  },
  });
}

