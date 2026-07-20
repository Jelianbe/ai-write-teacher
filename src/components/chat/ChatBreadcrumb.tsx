import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { colors, spacing, typography } from '@/config/theme';
import type { ReferencedItem } from '@/types/db';

const BREADCRUMB_TEXT = {
  bookshelf: '书架',
  conversation: '对话',
  work: '作品',
  chapter: '章节',
  separator: '›',
} as const;

interface ChatBreadcrumbProps {
  primaryRef?: ReferencedItem | null;
}

export function ChatBreadcrumb({ primaryRef }: ChatBreadcrumbProps) {
  const router = useRouter();
  const params = useLocalSearchParams<{
    entryPoint?: string;
    manuscriptId?: string;
    manuscriptTitle?: string;
  }>();

  if (params.entryPoint === 'manuscript') {
    return (
      <View style={styles.breadcrumbBar}>
        <TouchableOpacity accessibilityRole="button" onPress={() => router.push('/bookshelf')}>
          <Text style={styles.breadcrumbItem}>{BREADCRUMB_TEXT.bookshelf}</Text>
        </TouchableOpacity>
        <Text style={styles.breadcrumbSeparator}>{BREADCRUMB_TEXT.separator}</Text>
        <TouchableOpacity accessibilityRole="button"
          onPress={() =>
            router.push({
              pathname: '/manuscript-detail',
              params: { manuscriptId: params.manuscriptId, title: params.manuscriptTitle },
            })
          }
        >
          <Text style={styles.breadcrumbItem} numberOfLines={1}>
            {params.manuscriptTitle || BREADCRUMB_TEXT.work}
          </Text>
        </TouchableOpacity>
        <Text style={styles.breadcrumbSeparator}>{BREADCRUMB_TEXT.separator}</Text>
        <Text style={styles.breadcrumbItemActive}>{BREADCRUMB_TEXT.conversation}</Text>
      </View>
    );
  }

  if (!primaryRef) return null;

  return (
      <View style={styles.breadcrumbBar}>
        <TouchableOpacity accessibilityRole="button" onPress={() => router.push('/chat-list')}>
          <Text style={styles.breadcrumbItem}>{BREADCRUMB_TEXT.conversation}</Text>
        </TouchableOpacity>
        <Text style={styles.breadcrumbSeparator}>{BREADCRUMB_TEXT.separator}</Text>
        <Text style={styles.breadcrumbItemActive} numberOfLines={1}>
          {primaryRef.title || (primaryRef.ref_type === 'chapter' ? BREADCRUMB_TEXT.chapter : BREADCRUMB_TEXT.work)}
        </Text>
      </View>
  );
}

const styles = StyleSheet.create({
  breadcrumbBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.base,
    paddingVertical: spacing.md,
    backgroundColor: colors.bgSubtle,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
    gap: spacing.md,
  },
  breadcrumbItem: {
    fontSize: typography.base.fontSize,
    color: colors.brand,
  },
  breadcrumbSeparator: {
    fontSize: typography.base.fontSize,
    color: colors.textDisabled,
  },
  breadcrumbItemActive: {
    fontSize: typography.base.fontSize,
    color: colors.textSecondary,
    fontWeight: '500',
  },
});
