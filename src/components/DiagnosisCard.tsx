import { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Animated,
} from 'react-native';
import { SyndromeTag } from './SyndromeTag';
import { DiagnosisConfirmationBar } from './DiagnosisConfirmationBar';
import { colors } from '@/config/theme';
import type { Syndrome, Severity } from '../types/db';
import type { TeachingState } from '../types/profile';

interface DiagnosisCardProps {
  syndromes: Syndrome[];
  suggestedActions: string[];
  confidence: number;
  defaultExpanded?: boolean;
  onStartPractice?: () => void;
  showStartPractice?: boolean;
  onJumpToChapter?: () => void;
  showJumpButton?: boolean;
  /** P0-1: 确认状态映射 */
  confirmationStatus?: Record<string, 'pending' | 'confirmed' | 'disputed' | 'partial'>;
  /** P0-1: 确认回调 */
  onConfirmDiagnosis?: (syndromeId: string, level: 'confirmed' | 'partial') => void;
  /** P0-1: 质疑回调 */
  onDisputeDiagnosis?: (syndromeId: string) => void;
  /** P0-3: 症候教学状态映射 */
  syndromeTeachingStates?: Record<string, TeachingState>;
}

export function DiagnosisCard({
  syndromes,
  suggestedActions,
  confidence,
  defaultExpanded = false,
  onStartPractice,
  showStartPractice = false,
  onJumpToChapter,
  showJumpButton = false,
  confirmationStatus = {},
  onConfirmDiagnosis,
  onDisputeDiagnosis,
  syndromeTeachingStates = {},
}: DiagnosisCardProps) {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const expandAnim = useRef(new Animated.Value(defaultExpanded ? 1 : 0)).current;

  useEffect(() => {
    Animated.timing(expandAnim, {
      toValue: expanded ? 1 : 0,
      duration: 250,
      useNativeDriver: true,
    }).start();
  }, [expanded, expandAnim]);

  const confidencePercent = Math.round(confidence * 100);

  return (
    <View style={styles.card}>
      <TouchableOpacity
        style={styles.header}
        onPress={() => setExpanded(!expanded)}
        activeOpacity={0.7}
      >
        <View style={styles.headerLeft}>
          <Text style={styles.headerIcon}>📊</Text>
          <Text style={styles.headerTitle}>本次诊断</Text>
        </View>
        <View style={styles.headerRight}>
          <Text style={styles.headerMeta}>
            {syndromes.length} 个问题
          </Text>
          <Text style={styles.headerMetaDot}>·</Text>
          <Text style={styles.headerMeta}>
            {confidencePercent}% 信心
          </Text>
          <Animated.Text
            style={[
              styles.expandIcon,
              {
                transform: [{
                  rotate: expandAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: ['0deg', '180deg'],
                  }),
                }],
              },
            ]}
          >
            ▾
          </Animated.Text>
        </View>
      </TouchableOpacity>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.tagRow}
      >
        {syndromes.map((s) => (
          <View key={s.syndrome_id} style={styles.tagWrapper}>
            <SyndromeTag name={s.name} severity={s.severity} size="sm" teachingState={syndromeTeachingStates[s.syndrome_id]} />
          </View>
        ))}
      </ScrollView>

      {expanded && (
        <Animated.View style={[styles.details, { opacity: expandAnim }]}>
          {syndromes.map((s, index) => (
            <View
              key={s.syndrome_id}
              style={[
                styles.syndromeBlock,
                { borderLeftColor: colors.severity[s.severity as Severity] },
              ]}
            >
              <View style={styles.syndromeHeader}>
                <SyndromeTag name={s.name} severity={s.severity} teachingState={syndromeTeachingStates[s.syndrome_id]} />
              </View>
              <View style={styles.evidenceSection}>
                <Text style={styles.sectionLabel}>证据：</Text>
                {s.evidence.map((e, i) => (
                  <View key={i} style={styles.evidenceItem}>
                    <Text style={styles.evidenceBullet}>·</Text>
                    <Text style={styles.evidenceText} numberOfLines={2}>
                      "{e}"
                    </Text>
                  </View>
                ))}
              </View>
              <Text style={styles.explanation}>{s.explanation}</Text>

              {/* P0-1: 诊断确认交互条 */}
              {onConfirmDiagnosis && onDisputeDiagnosis && (
                <DiagnosisConfirmationBar
                  syndromeId={s.syndrome_id}
                  syndromeName={s.name}
                  severity={s.severity}
                  confirmationStatus={confirmationStatus[s.syndrome_id] || 'pending'}
                  onConfirm={(level) => onConfirmDiagnosis(s.syndrome_id, level)}
                  onDispute={() => onDisputeDiagnosis(s.syndrome_id)}
                />
              )}

              {index < syndromes.length - 1 && <View style={styles.divider} />}
            </View>
          ))}

          {suggestedActions.length > 0 && (
            <View style={styles.suggestionsBlock}>
              <Text style={styles.suggestionsTitle}>💡 建议动作</Text>
              {suggestedActions.map((action, i) => (
                <View key={i} style={styles.suggestionItem}>
                  <Text style={styles.suggestionNum}>{i + 1}.</Text>
                  <Text style={styles.suggestionText}>{action}</Text>
                </View>
              ))}
            </View>
          )}

          {(showStartPractice || showJumpButton) && syndromes.length > 0 && (
            <View style={styles.buttonRow}>
              {showStartPractice && onStartPractice && (
                <TouchableOpacity
                  style={styles.startPracticeButton}
                  onPress={onStartPractice}
                  activeOpacity={0.8}
                >
                  <Text style={styles.startPracticeIcon}>🚀</Text>
                  <Text style={styles.startPracticeText}>开始练习</Text>
                </TouchableOpacity>
              )}
              {showJumpButton && onJumpToChapter && (
                <TouchableOpacity
                  style={styles.jumpToChapterButton}
                  onPress={onJumpToChapter}
                  activeOpacity={0.8}
                >
                  <Text style={styles.jumpToChapterIcon}>🔗</Text>
                  <Text style={styles.jumpToChapterText}>跳转到章节</Text>
                </TouchableOpacity>
              )}
            </View>
          )}
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    marginTop: 8,
    marginBottom: 4,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  headerIcon: {
    fontSize: 16,
  },
  headerTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1f2937',
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  headerMeta: {
    fontSize: 12,
    color: '#6b7280',
  },
  headerMetaDot: {
    fontSize: 12,
    color: '#9ca3af',
  },
  expandIcon: {
    fontSize: 12,
    color: '#9ca3af',
    marginLeft: 4,
  },
  tagRow: {
    paddingHorizontal: 14,
    paddingBottom: 12,
    gap: 6,
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  tagWrapper: {
    marginRight: 6,
  },
  details: {
    borderTopWidth: 1,
    borderTopColor: '#f0f0f0',
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 12,
  },
  syndromeBlock: {
    gap: 8,
    borderLeftWidth: 4,
    paddingLeft: 10,
  },
  syndromeHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  evidenceSection: {
    gap: 4,
  },
  sectionLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#4b5563',
    marginBottom: 2,
  },
  evidenceItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
    paddingLeft: 4,
  },
  evidenceBullet: {
    fontSize: 14,
    color: '#9ca3af',
    marginTop: -1,
  },
  evidenceText: {
    flex: 1,
    fontSize: 13,
    color: '#6b7280',
    fontStyle: 'italic',
    lineHeight: 18,
  },
  explanation: {
    fontSize: 13,
    color: '#4b5563',
    lineHeight: 19,
    paddingLeft: 4,
  },
  divider: {
    height: 1,
    backgroundColor: '#f0f0f0',
    marginTop: 4,
  },
  suggestionsBlock: {
    backgroundColor: '#fefce8',
    borderRadius: 8,
    padding: 12,
    gap: 6,
  },
  suggestionsTitle: {
    fontSize: 13,
    fontWeight: '600',
    color: '#854d0e',
    marginBottom: 2,
  },
  suggestionItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
  },
  suggestionNum: {
    fontSize: 13,
    color: '#ca8a04',
    fontWeight: '500',
  },
  suggestionText: {
    flex: 1,
    fontSize: 13,
    color: '#713f12',
    lineHeight: 18,
  },
  buttonRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  startPracticeButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#6366f1',
    borderRadius: 10,
    paddingVertical: 12,
    gap: 6,
  },
  startPracticeIcon: {
    fontSize: 16,
  },
  startPracticeText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#ffffff',
  },
  jumpToChapterButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#6366f1',
    borderRadius: 10,
    paddingVertical: 12,
    gap: 6,
  },
  jumpToChapterIcon: {
    fontSize: 16,
  },
  jumpToChapterText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#6366f1',
  },
});
