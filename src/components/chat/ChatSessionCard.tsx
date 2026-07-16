import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { colors, spacing, radius, typography } from '@/config/theme';
import type { SessionWithPhase } from '@/db/dao/basic-dao';

const PHASE_LABELS: Record<string, string> = {
  P0_ENGAGE: '建立投入',
  P1_WORLD: '暴露问题',
  P2_PRACTICE_LOOP: '训练循环',
  P3_TRAINING: '深度训练',
  P4_REVIEW: '复盘阶段',
};

interface ChatSessionCardProps {
  session: SessionWithPhase;
  onPress: (session: SessionWithPhase) => void;
}

/** 会话头像色板 */
const AVATAR_COLORS = ['#D2CCFF', '#CCE6FF', '#E5EAFF', '#FFECCC', '#E0E1E6'];

export function getAvatarColor(index: number): string {
  return AVATAR_COLORS[index % AVATAR_COLORS.length];
}

export function formatSessionTime(timestamp: number): string {
  const now = Date.now();
  const diff = now - timestamp;
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return '刚刚';
  if (mins < 60) return `${mins}分钟前`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}小时前`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}天前`;
  const date = new Date(timestamp);
  return `${date.getMonth() + 1}月${date.getDate()}日`;
}

export function ChatSessionCard({ session, onPress }: ChatSessionCardProps) {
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

  const firstChar = session.title ? session.title.charAt(0) : '对';
  const avatarColor = getAvatarColor(session.id.charCodeAt(0) || 0);

  return (
    <TouchableOpacity
      style={styles.card}
      onPress={() => onPress(session)}
      activeOpacity={0.7}
    >
      {/* 头像 */}
      <View style={[styles.avatar, { backgroundColor: avatarColor }]}>
        <Text style={styles.avatarText}>{firstChar}</Text>
      </View>

      {/* 内容 */}
      <View style={styles.content}>
        <View style={styles.titleRow}>
          <Text style={styles.title} numberOfLines={1}>
            {session.title || '新对话'}
          </Text>
          {hasUnread && (
            <View style={styles.unreadBadge}>
              <Text style={styles.unreadText}>新诊断</Text>
            </View>
          )}
        </View>
        <Text style={styles.preview} numberOfLines={1}>
          {session.preview || '开始新的写作诊断对话'}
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

const styles = StyleSheet.create({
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
    width: spacing.xxl + spacing.sm,
    height: spacing.xxl + spacing.sm,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    marginTop: 2,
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
