import { useEffect, useRef } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  FlatList,
  Modal,
  Animated,
  StyleSheet,
  Dimensions,
} from 'react-native';
import type { SessionWithPhase } from '@/db/dao/basic-dao';
import type { TeachingPhase } from '@/types/db';
import { formatRelativeTime } from '@/utils/time';
import { EmptyState } from '@/components/shared/EmptyState';
import { colors, spacing, radius, typography } from '@/config/theme';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const DRAWER_WIDTH = SCREEN_WIDTH * 0.8;

const PHASE_LABELS: Record<TeachingPhase, string> = {
  P0_ENGAGE: '建立投入',
  P1_WORLD: '暴露问题',
  P2_PRACTICE_LOOP: '训练循环',
  P3_TRAINING: '深度训练',
  P4_REVIEW: '复盘阶段',
};

interface SessionDrawerProps {
  visible: boolean;
  sessions: SessionWithPhase[];
  currentSessionId: string | null;
  onSelect: (sessionId: string) => void;
  onCreate: () => void;
  onClose: () => void;
}

export function SessionDrawer({
  visible,
  sessions,
  currentSessionId,
  onSelect,
  onCreate,
  onClose,
}: SessionDrawerProps) {
  const slideAnim = useRef(new Animated.Value(-DRAWER_WIDTH)).current;
  const fadeAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) {
      Animated.parallel([
        Animated.timing(fadeAnim, {
          toValue: 1,
          duration: 250,
          useNativeDriver: true,
        }),
        Animated.timing(slideAnim, {
          toValue: 0,
          duration: 280,
          useNativeDriver: true,
        }),
      ]).start();
    } else {
      Animated.parallel([
        Animated.timing(fadeAnim, {
          toValue: 0,
          duration: 200,
          useNativeDriver: true,
        }),
        Animated.timing(slideAnim, {
          toValue: -DRAWER_WIDTH,
          duration: 220,
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [visible, fadeAnim, slideAnim]);

  const renderItem = ({ item }: { item: SessionWithPhase }) => {
    const isActive = item.id === currentSessionId;
    return (
      <TouchableOpacity
        style={styles.sessionCard}
        onPress={() => onSelect(item.id)}
        activeOpacity={0.7}
      >
        <View style={[styles.avatar, isActive ? styles.avatarUnread : styles.avatarRead]}>
          <Text style={styles.avatarText}>月</Text>
        </View>
        <View style={styles.sessionContent}>
          <View style={styles.sessionHeader}>
            <Text style={styles.sessionTitle} numberOfLines={1}>
              {item.title || '新建会话'}
            </Text>
            <Text style={styles.sessionTime}>
              {formatRelativeTime(item.updated_at)}
            </Text>
          </View>
          <View style={styles.sessionMeta}>
            <Text style={styles.sessionWorkName} numberOfLines={1}>
              {item.preview || '暂无消息'}
            </Text>
            {item.current_phase && (
              <View style={[
                styles.phaseTag,
                { backgroundColor: (colors.phase as Record<string, string>)[item.current_phase] + '1A' || colors.brandSoft },
              ]}>
                <Text style={[
                  styles.phaseTagText,
                  { color: (colors.phase as Record<string, string>)[item.current_phase] || colors.brand },
                ]}>
                  {PHASE_LABELS[item.current_phase]}
                </Text>
              </View>
            )}
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      onRequestClose={onClose}
    >
      <View style={styles.container}>
        <Animated.View
          style={[styles.overlay, { opacity: fadeAnim }]}
        >
          <TouchableOpacity
            style={styles.overlayTouch}
            onPress={onClose}
            activeOpacity={1}
          />
        </Animated.View>
        <Animated.View
          style={[
            styles.drawer,
            { transform: [{ translateX: slideAnim }] },
          ]}
        >
          <View style={styles.drawerHeader}>
            <View style={styles.headerLeft} />
            <Text style={styles.drawerTitle}>对话</Text>
            <TouchableOpacity
              style={styles.searchButton}
              onPress={onClose}
              activeOpacity={0.7}
            >
              <Text style={styles.searchButtonText}>＋</Text>
            </TouchableOpacity>
          </View>
          {sessions.length === 0 ? (
            <View style={styles.emptyContainer}>
              <EmptyState
                icon="💬"
                title="还没有会话"
                description="发起你的第一次对话，开始写作诊断之旅"
                ctaText="发起第一次对话"
                onCtaPress={onCreate}
              />
            </View>
          ) : (
            <FlatList
              data={sessions}
              renderItem={renderItem}
              keyExtractor={(item) => item.id}
              contentContainerStyle={styles.listContent}
              showsVerticalScrollIndicator={false}
            />
          )}
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    flexDirection: 'row',
  },
  overlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
  },
  overlayTouch: {
    flex: 1,
  },
  drawer: {
    width: DRAWER_WIDTH,
    height: '100%',
    backgroundColor: colors.bgApp,
    shadowColor: '#000',
    shadowOffset: { width: 2, height: 0 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 5,
  },
  drawerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md + spacing.sm2,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
  },
  headerLeft: {
    width: spacing.xxxl,
  },
  drawerTitle: {
    fontSize: typography.headingSm.fontSize,
    lineHeight: typography.headingSm.lineHeight,
    fontWeight: typography.headingSm.fontWeight,
    color: colors.textPrimary,
  },
  searchButton: {
    width: spacing.xxxl,
    height: spacing.xxxl,
    borderRadius: radius.full,
    backgroundColor: colors.brand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchButtonText: {
    color: colors.textOnBrand,
    fontSize: typography.xl.fontSize,
    fontWeight: '600',
    marginTop: -2,
  },
  listContent: {
    paddingVertical: spacing.md,
  },
  emptyContainer: {
    flex: 1,
    paddingTop: spacing.xxxl,
  },
  sessionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.base,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
  },
  avatar: {
    width: spacing.xxxl,
    height: spacing.xxxl,
    borderRadius: spacing.xxxl / 2,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.base,
  },
  avatarUnread: {
    backgroundColor: colors.brand,
  },
  avatarRead: {
    backgroundColor: colors.bgSubtle,
  },
  avatarText: {
    color: colors.textOnBrand,
    fontSize: typography.headingSm.fontSize,
    fontWeight: '600',
  },
  sessionContent: {
    flex: 1,
  },
  sessionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.xs,
  },
  sessionTitle: {
    flex: 1,
    fontSize: typography.base.fontSize,
    lineHeight: typography.base.lineHeight,
    fontWeight: '600',
    color: colors.textPrimary,
    marginRight: spacing.md,
  },
  sessionTime: {
    fontSize: typography.xs.fontSize,
    color: colors.textTertiary,
    flexShrink: 0,
  },
  sessionMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sessionWorkName: {
    flex: 1,
    fontSize: typography.bodySm.fontSize,
    lineHeight: typography.bodySm.lineHeight,
    color: colors.textTertiary,
    marginRight: spacing.md,
  },
  phaseTag: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.sm,
  },
  phaseTagText: {
    fontSize: typography.sm.fontSize,
    fontWeight: '500',
  },
});
