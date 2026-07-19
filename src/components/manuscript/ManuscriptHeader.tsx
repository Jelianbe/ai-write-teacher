import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { colors, radius, spacing, typography } from '@/config/theme';

const SUB_TABS = ['章节', '对话', '文件'] as const;

interface ManuscriptHeaderProps {
  title: string;
  subtitle: string;
  manuscriptId: string;
  activeTab: string;
  onTabPress: (tab: string) => void;
  onMorePress: () => void;
}

export function ManuscriptHeader({
  title,
  subtitle,
  manuscriptId,
  activeTab,
  onTabPress,
  onMorePress,
}: ManuscriptHeaderProps) {
  const router = useRouter();

  return (
    <>
      <View style={styles.navbar}>
        <TouchableOpacity onPress={() => router.back()} style={styles.navBackBtn}>
          <Text style={styles.navBackText}>← 书架</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.navMoreBtn} onPress={onMorePress}>
          <Text style={styles.navMoreIcon}>···</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.header}>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.subtitle}>{subtitle}</Text>
      </View>

      <View style={styles.subTabBar}>
        {SUB_TABS.map((tab) => (
          <TouchableOpacity
            key={tab}
            style={[styles.subTab, activeTab === tab && styles.subTabActive]}
            onPress={() => onTabPress(tab)}
          >
            <Text style={[styles.subTabText, activeTab === tab && styles.subTabTextActive]}>
              {tab}
            </Text>
          </TouchableOpacity>
        ))}
        <TouchableOpacity
          style={styles.importButton}
          onPress={() => router.push({ pathname: '/import-confirm', params: { manuscriptId, title } })}
        >
          <Text style={styles.importButtonText}>导入</Text>
        </TouchableOpacity>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  navbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.lg,
  },
  navBackBtn: {
    paddingVertical: spacing.sm,
  },
  navBackText: {
    fontSize: typography.base.fontSize,
    color: colors.brand,
    fontWeight: '500',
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
    marginBottom: spacing.lg,
  },
  title: {
    fontSize: 24,
    fontWeight: '700',
    color: colors.textPrimary,
    marginBottom: spacing.sm,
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
  importButton: {
    marginLeft: 'auto',
    paddingHorizontal: spacing.base,
    paddingVertical: spacing.md,
    backgroundColor: colors.brandSoft,
    borderRadius: radius.md,
    marginBottom: spacing.sm,
  },
  importButtonText: {
    fontSize: typography.md.fontSize,
    color: colors.brand,
    fontWeight: '500',
  },
});
