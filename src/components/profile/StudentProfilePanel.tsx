import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Modal } from 'react-native';
import { colors } from '@/config/theme';
import type { StudentProfileView, SyndromeProfileItem, EvaluationTrend } from '@/types/display';
import { TeachingStateBadge } from '@/components/chat/TeachingStateBadge';

interface StudentProfilePanelProps {
  visible: boolean;
  profile: StudentProfileView | null;
  onClose: () => void;
  onSyndromePress?: (syndromeId: string) => void;
}

export function StudentProfilePanel({
  visible,
  profile,
  onClose,
  onSyndromePress,
}: StudentProfilePanelProps) {
  const getLevelLabel = (level: number) => {
    switch (level) {
      case 1:
        return 'L1 新手';
      case 2:
        return 'L2 入门';
      case 3:
        return 'L3 进阶';
      case 4:
        return 'L4 高手';
      case 5:
        return 'L5 专家';
      default:
        return '等级评估中';
    }
  };

  const renderSyndromeGroup = (
    title: string,
    items: SyndromeProfileItem[],
    _state: 'in_progress' | 'identified' | 'consolidating' | 'mastered',
  ) => {
    if (items.length === 0) return null;

    return (
      <View style={styles.syndromeGroup}>
        <Text style={styles.syndromeGroupTitle}>{title}</Text>
        {items.map((item) => (
          <TouchableOpacity
            key={item.syndromeId}
            style={styles.syndromeItem}
            onPress={() => onSyndromePress?.(item.syndromeId)}
            activeOpacity={0.7}
          >
            <View style={styles.syndromeItemLeft}>
              <TeachingStateBadge state={item.teachingState} size="sm" />
              <Text style={styles.syndromeItemName}>{item.syndromeName}</Text>
            </View>
            <View style={[styles.severityDot, { backgroundColor: colors.severity[item.severity] }]} />
          </TouchableOpacity>
        ))}
      </View>
    );
  };

  const getTrendIcon = (trend: EvaluationTrend) => {
    switch (trend) {
      case 'improving':
        return '📈';
      case 'worsening':
        return '📉';
      case 'stable':
        return '➡️';
      default:
        return '📊';
    }
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <View style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.headerTitle}>学员画像</Text>
          <TouchableOpacity onPress={onClose} style={styles.closeButton}>
            <Text style={styles.closeIcon}>✕</Text>
          </TouchableOpacity>
        </View>

        <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
          {!profile ? (
            <View style={styles.emptyState}>
              <Text style={styles.emptyIcon}>📊</Text>
              <Text style={styles.emptyText}>暂无画像数据</Text>
              <Text style={styles.emptyHint}>请先完成诊断以生成学员画像</Text>
            </View>
          ) : (
            <>
              <View style={styles.levelSection}>
                <View style={styles.levelHeader}>
                  <Text style={styles.levelIcon}>✍️</Text>
                  <Text style={styles.levelLabel}>{getLevelLabel(profile.writerLevel)}</Text>
                </View>
                {profile.levelProgress !== undefined && (
                  <View style={styles.progressContainer}>
                    <View style={styles.progressTrack}>
                      <View style={[styles.progressFill, { width: `${profile.levelProgress * 100}%` }]} />
                    </View>
                    <Text style={styles.progressText}>
                      距离下一等级还需 {Math.round((1 - profile.levelProgress) * 100)}%
                    </Text>
                  </View>
                )}
              </View>

              <View style={styles.styleSection}>
                <Text style={styles.sectionTitle}>认知风格</Text>
                <View style={styles.styleCard}>
                  <Text style={styles.stylePrimary}>{profile.primaryCognitiveStyle}</Text>
                  <Text style={styles.styleDesc}>{profile.cognitiveStyleDescription}</Text>
                  {profile.auxiliaryStyles.length > 0 && (
                    <View style={styles.styleTags}>
                      {profile.auxiliaryStyles.map((style, index) => (
                        <View key={index} style={styles.styleTag}>
                          <Text style={styles.styleTagText}>{style}</Text>
                        </View>
                      ))}
                    </View>
                  )}
                </View>
              </View>

              {profile.recentTrends.length > 0 && (
                <View style={styles.trendsSection}>
                  <Text style={styles.sectionTitle}>最近趋势</Text>
                  <View style={styles.trendsRow}>
                    {profile.recentTrends.slice(0, 3).map((trend, index) => (
                      <View key={index} style={styles.trendItem}>
                        <Text style={styles.trendIcon}>{getTrendIcon(trend)}</Text>
                      </View>
                    ))}
                  </View>
                </View>
              )}

              <View style={styles.syndromesSection}>
                <Text style={styles.sectionTitle}>症候总览</Text>
                {renderSyndromeGroup('练习中', profile.syndromeGroups.in_progress, 'in_progress')}
                {renderSyndromeGroup('待诊断', profile.syndromeGroups.identified, 'identified')}
                {renderSyndromeGroup('巩固中', profile.syndromeGroups.consolidating, 'consolidating')}
                {renderSyndromeGroup('已掌握', profile.syndromeGroups.mastered, 'mastered')}
              </View>
            </>
          )}
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#ffffff',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#e5e7eb',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#1f2937',
  },
  closeButton: {
    padding: 8,
  },
  closeIcon: {
    fontSize: 18,
    color: '#6b7280',
  },
  content: {
    flex: 1,
    paddingHorizontal: 16,
  },
  emptyState: {
    alignItems: 'center',
    paddingVertical: 60,
    gap: 12,
  },
  emptyIcon: {
    fontSize: 48,
    opacity: 0.5,
  },
  emptyText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#6b7280',
  },
  emptyHint: {
    fontSize: 13,
    color: '#9ca3af',
  },
  levelSection: {
    marginTop: 20,
    gap: 12,
  },
  levelHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  levelIcon: {
    fontSize: 24,
  },
  levelLabel: {
    fontSize: 20,
    fontWeight: '700',
    color: '#1f2937',
  },
  progressContainer: {
    gap: 6,
  },
  progressTrack: {
    height: 8,
    backgroundColor: '#f3f4f6',
    borderRadius: 4,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: colors.brand,
    borderRadius: 4,
  },
  progressText: {
    fontSize: 12,
    color: '#6b7280',
  },
  styleSection: {
    marginTop: 24,
    gap: 8,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#4b5563',
  },
  styleCard: {
    backgroundColor: '#f9fafb',
    borderRadius: 10,
    padding: 14,
    gap: 8,
  },
  stylePrimary: {
    fontSize: 15,
    fontWeight: '600',
    color: '#1f2937',
  },
  styleDesc: {
    fontSize: 13,
    color: '#6b7280',
    lineHeight: 18,
  },
  styleTags: {
    flexDirection: 'row',
    gap: 6,
    marginTop: 4,
  },
  styleTag: {
    backgroundColor: '#eef2ff',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  styleTagText: {
    fontSize: 12,
    color: '#6366f1',
    fontWeight: '500',
  },
  trendsSection: {
    marginTop: 24,
    gap: 8,
  },
  trendsRow: {
    flexDirection: 'row',
    gap: 12,
  },
  trendItem: {
    width: 40,
    height: 40,
    backgroundColor: '#f9fafb',
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  trendIcon: {
    fontSize: 20,
  },
  syndromesSection: {
    marginTop: 24,
    marginBottom: 30,
    gap: 12,
  },
  syndromeGroup: {
    gap: 6,
  },
  syndromeGroupTitle: {
    fontSize: 12,
    fontWeight: '600',
    color: '#6b7280',
    marginBottom: 4,
  },
  syndromeItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e5e7eb',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  syndromeItemLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  syndromeItemName: {
    fontSize: 13,
    color: '#1f2937',
    fontWeight: '500',
  },
  severityDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
});