import { useMemo } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { spacing, radius, typography, useThemeColors, type ThemeColors } from '@/config/theme';
import { PHASE_LABELS } from '@/config/phase-constants';
import { getAvatarColor, TIME_CONSTANTS } from '@/config/shared-constants';
import type { SessionWithPhase } from '@/db/dao/basic-dao';

/** ── 卡片级 fallback 文案（可通过 props 覆盖，避免组件间不一致）── */
const CARD_DEFAULTS = {
  noTitle: '新对话',
  noPreview: '开始新的写作诊断对话',
  defaultAvatarChar: '对',
} as const;

interface ChatSessionCardProps {
  session: SessionWithPhase;
  onPress: (session: SessionWithPhase) => void;
  manuscriptTitle?: string;
}

export { getAvatarColor };

export function formatSessionTime(timestamp: number): string {
  const now = Date.now();
  const diff = now - timestamp;
  const mins = Math.floor(diff / TIME_CONSTANTS.MS_PER_MINUTE);
  if (mins < 1) return '刚刚';
  if (mins < TIME_CONSTANTS.MINUTES_PER_HOUR) return `${mins}分钟前`;
  const hours = Math.floor(mins / TIME_CONSTANTS.MINUTES_PER_HOUR);
  if (hours < TIME_CONSTANTS.HOURS_PER_DAY) return `${hours}小时前`;
  const days = Math.floor(hours / TIME_CONSTANTS.HOURS_PER_DAY);
  if (days < TIME_CONSTANTS.DAYS_PER_WEEK) return `${days}天前`;
  const date = new Date(timestamp);
  return `${date.getMonth() + 1}月${date.getDate()}日`;
}

export function ChatSessionCard({ session, onPress, manuscriptTitle }: ChatSessionCardProps) {
  const { colors } = useThemeColors();
  const styles = useMemo(() => getStyles(colors), [colors]);
  const phaseLabel = session.current_phase ? PHASE_LABELS[session.current_phase] : null;
  const hasUnread = session.diagnosis_summary
    ? (() => {
        try {
          const summary = JSON.parse(session.diagnosis_summary);
          return (summary.total_problems || 0) > 0;
        } catch {
          return false;
        }
      })()
    : false;

  const firstChar = session.title ? session.title.charAt(0) : CARD_DEFAULTS.defaultAvatarChar;
  const avatarColor = getAvatarColor(session.id.charCodeAt(0) || 0);

  return (
    <TouchableOpacity accessibilityRole="button"
      style={styles.card}
      onPress={() => onPress(session)}
      activeOpacity={0.7}
      hitSlop={{ top: 2, bottom: 2, left: 0, right: 0 }}
    >
      {/* 头像 */}
      <View style={[styles.avatar, { backgroundColor: avatarColor }]}>
        <Text style={styles.avatarText}>{firstChar}</Text>
      </View>

      {/* 内容 */}
      <View style={styles.content}>
        <View style={styles.titleRow}>
          <Text style={styles.title} numberOfLines={1}>
            {session.title || CARD_DEFAULTS.noTitle}
          </Text>
          {hasUnread && (
            <View style={styles.unreadBadge}>
              <Text style={styles.unreadText}>新诊断</Text>
            </View>
          )}
        </View>
        {manuscriptTitle ? (
          <Text style={styles.manuscriptTag} numberOfLines={1}>
            《{manuscriptTitle}》
          </Text>
        ) : null}
        <Text style={styles.preview} numberOfLines={1}>
          {session.preview || CARD_DEFAULTS.noPreview}
        </Text>
        <View style={styles.metaRow}>
          {phaseLabel && <Text style={styles.phase}>{phaseLabel}</Text>}
          <Text style={styles.dot}>·</Text>
          <Text style={styles.time}>{formatSessionTime(session.updated_at)}</Text>
        </View>
      </View>
    </TouchableOpacity>
  );
}

const CARD = {
  /** 头像尺寸 (spacing.xxl + spacing.sm = 32 + 4) */
  avatarSize: 36,
} as const;

function getStyles(colors: ThemeColors) {
  return StyleSheet.create({
    card: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      backgroundColor: colors.bgSubtle,
      borderRadius: radius.lg,
      padding: spacing.lg,
      marginBottom: spacing.base,
      borderWidth: 1,
      borderColor: colors.divider,
      gap: spacing.base,
    },
    avatar: {
      width: CARD.avatarSize,
      height: CARD.avatarSize,
      borderRadius: radius.full,
      alignItems: 'center',
      justifyContent: 'center',
      flexShrink: 0,
      marginTop: spacing.xs,
    },
    avatarText: {
      fontSize: typography.lg.fontSize,
      fontWeight: '600',
      color: colors.brand,
    },
    content: {
      flex: 1,
      minWidth: 0,
    },
    titleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
    },
    title: {
      fontSize: typography.headingXs.fontSize,
      fontWeight: typography.headingXs.fontWeight,
      color: colors.textPrimary,
      flex: 1,
    },
    unreadBadge: {
      backgroundColor: colors.brandSoft,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.xs,
      borderRadius: radius.md,
    },
    unreadText: {
      fontSize: typography.sm.fontSize,
      fontWeight: '500',
      color: colors.brand,
    },
    preview: {
      fontSize: typography.md.fontSize,
      color: colors.textTertiary,
      marginTop: spacing.xs,
    },
    manuscriptTag: {
      fontSize: typography.sm.fontSize,
      color: colors.brand,
      marginTop: spacing.xs,
    },
    metaRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      marginTop: spacing.md,
    },
    phase: {
      fontSize: typography.sm.fontSize,
      color: colors.textTertiary,
    },
    dot: {
      fontSize: typography.sm.fontSize,
      color: colors.textDisabled,
    },
    time: {
      fontSize: typography.sm.fontSize,
      color: colors.textTertiary,
    },
  });
}
