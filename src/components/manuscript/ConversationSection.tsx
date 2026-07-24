import { useState, useEffect, useCallback, useMemo } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { listSessionsReferencing } from '@/db/dao/reference-dao';
import { logWarn } from '@/services/error-logger';
import type { ReferencingSession } from '@/types/db';
import { EmptyState } from '@/components/shared/EmptyState';
import { Icon } from '@/components/shared/Icon';
import { SkeletonList } from '@/components/shared/Skeleton';
import { formatSessionTime } from '@/components/chat/ChatSessionCard';
import { radius, spacing, typography, useThemeColors, type ThemeColors } from '@/config/theme';

const AVATAR_COLORS = ['#D2CCFF', '#CCE6FF', '#E5EAFF', '#FFECCC', '#E0E1E6'];

interface ConversationSectionProps {
  manuscriptId: string;
  onNavigateToConversation: (sessionId: string) => void;
  onStartDiagnosis?: () => void;
}

export function ConversationSection({
  manuscriptId,
  onNavigateToConversation,
  onStartDiagnosis,
}: ConversationSectionProps) {
  const { colors } = useThemeColors();
  const styles = useMemo(() => getStyles(colors), [colors]);
  const [conversations, setConversations] = useState<ReferencingSession[]>([]);
  const [loadingConversations, setLoadingConversations] = useState(false);

  const loadConversations = useCallback(async () => {
    setLoadingConversations(true);
    try {
      const sessions = await listSessionsReferencing('manuscript', manuscriptId);
      setConversations(sessions);
    } catch (e) {
      logWarn('加载对话列表失败', { context: { manuscriptId, error: e instanceof Error ? e.message : String(e) } });
    } finally {
      setLoadingConversations(false);
    }
  }, [manuscriptId]);

  useEffect(() => {
    loadConversations();
  }, [loadConversations]);

  if (loadingConversations) {
    return <SkeletonList count={4} />;
  }

  if (conversations.length === 0) {
    return (
      <EmptyState
        icon={<Icon name="chatbubble" size={48} color={colors.textTertiary} />}
        title="还没有诊断记录"
        description="选择章节发送给月笙，诊断记录会出现在这里"
        ctaText="选择章节发送给月笙"
        onCtaPress={onStartDiagnosis}
      />
    );
  }

  return (
    <>
      {conversations.map((conv, index) => (
        <TouchableOpacity accessibilityRole="button"
          key={conv.session_id}
          style={styles.conversationCard}
          onPress={() => onNavigateToConversation(conv.session_id)}
          activeOpacity={0.7}
          hitSlop={{ top: 2, bottom: 2, left: 0, right: 0 }}
        >
          <View
            style={[styles.convAvatar, { backgroundColor: AVATAR_COLORS[index % AVATAR_COLORS.length] }]}
          >
            <Text style={styles.convAvatarText}>{conv.title ? conv.title.charAt(0) : '对'}</Text>
          </View>
          <View style={styles.convContent}>
            <Text style={styles.convTitle} numberOfLines={1}>
              {conv.title || '新对话'}
            </Text>
            <Text style={styles.convPreview} numberOfLines={1}>
              {conv.preview || '开始新的写作诊断对话'}
            </Text>
            <Text style={styles.convTime}>{formatSessionTime(conv.updated_at * 1000)}</Text>
          </View>
          <Text style={styles.convArrow}>›</Text>
        </TouchableOpacity>
      ))}
    </>
  );
}

function getStyles(colors: ThemeColors) {
  return StyleSheet.create({
  conversationCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.bgSubtle,
    borderRadius: radius.lg,
    padding: spacing.lg,
    marginBottom: spacing.base,
    borderWidth: 1,
    borderColor: colors.divider,
    gap: spacing.base,
  },
  convAvatar: {
    width: spacing.xxl + spacing.sm,
    height: spacing.xxl + spacing.sm,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  convAvatarText: {
    fontSize: typography.lg.fontSize,
    fontWeight: '600',
    color: colors.brand,
  },
  convContent: {
    flex: 1,
    minWidth: 0,
  },
  convTitle: {
    fontSize: typography.headingXs.fontSize,
    fontWeight: typography.headingXs.fontWeight,
    color: colors.textPrimary,
  },
  convPreview: {
    fontSize: typography.md.fontSize,
    color: colors.textTertiary,
    marginTop: spacing.xs,
  },
  convTime: {
    fontSize: typography.sm.fontSize,
    color: colors.textTertiary,
    marginTop: spacing.md,
  },
  convArrow: {
    fontSize: 20,
    color: colors.textDisabled,
  },
  });
}
