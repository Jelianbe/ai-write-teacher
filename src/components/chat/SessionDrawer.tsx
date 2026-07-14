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
        style={[styles.sessionCard, isActive && styles.sessionCardActive]}
        onPress={() => onSelect(item.id)}
        activeOpacity={0.7}
      >
        {isActive && <View style={styles.activeIndicator} />}
        <View style={styles.sessionContent}>
          <View style={styles.sessionHeader}>
            <Text
              style={[styles.sessionTitle, isActive && styles.sessionTitleActive]}
              numberOfLines={1}
            >
              {item.title || '新建会话'}
            </Text>
            {item.current_phase && (
              <View style={styles.phaseTag}>
                <Text style={styles.phaseTagText}>
                  {PHASE_LABELS[item.current_phase]}
                </Text>
              </View>
            )}
          </View>
          <Text style={styles.sessionPreview} numberOfLines={1}>
            {item.preview || '暂无消息'}
          </Text>
          <Text style={styles.sessionTime}>
            {formatRelativeTime(item.updated_at)}
          </Text>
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
            <Text style={styles.drawerTitle}>会话列表</Text>
            <TouchableOpacity
              style={styles.createButton}
              onPress={onCreate}
              activeOpacity={0.7}
            >
              <Text style={styles.createButtonText}>＋</Text>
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
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
  },
  overlayTouch: {
    flex: 1,
  },
  drawer: {
    width: DRAWER_WIDTH,
    height: '100%',
    backgroundColor: '#ffffff',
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
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  drawerTitle: {
    fontSize: 17,
    fontWeight: '600',
    color: '#1f2937',
  },
  createButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#6366f1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  createButtonText: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: '600',
    marginTop: -2,
  },
  listContent: {
    paddingVertical: 8,
  },
  emptyContainer: {
    flex: 1,
    paddingTop: 40,
  },
  sessionCard: {
    flexDirection: 'row',
    marginHorizontal: 12,
    marginVertical: 4,
    borderRadius: 10,
    backgroundColor: '#f9fafb',
    overflow: 'hidden',
  },
  sessionCardActive: {
    backgroundColor: '#eef2ff',
  },
  activeIndicator: {
    width: 4,
    backgroundColor: '#6366f1',
  },
  sessionContent: {
    flex: 1,
    padding: 12,
  },
  sessionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  sessionTitle: {
    flex: 1,
    fontSize: 15,
    fontWeight: '500',
    color: '#1f2937',
    marginRight: 8,
  },
  sessionTitleActive: {
    color: '#4f46e5',
  },
  phaseTag: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 4,
    backgroundColor: '#e0e7ff',
  },
  phaseTagText: {
    fontSize: 11,
    color: '#4f46e5',
    fontWeight: '500',
  },
  sessionPreview: {
    fontSize: 13,
    color: '#6b7280',
    marginBottom: 4,
  },
  sessionTime: {
    fontSize: 11,
    color: '#9ca3af',
  },
});
