import { useState, useRef, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  Modal,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Dimensions,
} from 'react-native';
import { radius, spacing, typography, useThemeColors, type ThemeColors } from '@/config/theme';
import { Icon } from '@/components/shared/Icon';
import type { OnboardingData } from '@/types/profile';

interface OnboardingQuestionnaireProps {
  visible: boolean;
  onComplete: (data: OnboardingData) => void;
  onSkip: () => void;
}

const { width: SCREEN_WIDTH } = Dimensions.get('window');

const TOTAL_STEPS = 3;

const Q1_OPTIONS: Array<{ value: OnboardingData['proficiency']; sample: string; hint: string }> = [
  {
    value: 'beginner',
    sample: '今天天气很好。我去了公园。公园里有很多人在跑步。我坐在椅子上看了一会儿。',
    hint: '简单陈述句，能写但干巴巴',
  },
  {
    value: 'elementary',
    sample: '他推开门走进教室。老师在讲台上讲课。他找了个位置坐下来。',
    hint: '有主语和动作，但缺少细节',
  },
  {
    value: 'intermediate',
    sample: '雨下得很大，她站在公交站台等车。远处一辆公交车驶来，溅起一片水花。她上了车找了个靠窗的位置。',
    hint: '能搭建场景，但句子之间缺因果',
  },
  {
    value: 'advanced',
    sample: '深夜的办公室只剩李明一个人。他盯着屏幕，揉了揉发酸的眼睛，叹了口气又打开一罐咖啡。窗外的灯火通明，但他无暇顾及。',
    hint: '有场景有细节，基本通顺',
  },
];

const Q2_OPTIONS = ['人物塑造', '情节设计', '文笔修辞', '世界观构建'];

const Q3_OPTIONS: Array<{ value: OnboardingData['cognitiveStyle']; label: string }> = [
  { value: 'intuitive', label: '快速迭代，多练少讲' },
  { value: 'analytical', label: '深度讲解，先理解再练' },
  { value: 'mixed', label: '边练边讲' },
];

export function OnboardingQuestionnaire({
  visible,
  onComplete,
  onSkip,
}: OnboardingQuestionnaireProps) {
  const { colors } = useThemeColors();
  const styles = useMemo(() => getStyles(colors), [colors]);
  const [step, setStep] = useState(0);
  const [proficiency, setProficiency] = useState<OnboardingData['proficiency'] | null>(null);
  const [focusAreas, setFocusAreas] = useState<string[]>([]);
  const [cognitiveStyle, setCognitiveStyle] = useState<OnboardingData['cognitiveStyle'] | null>(null);
  const scrollViewRef = useRef<ScrollView>(null);

  const goToStep = useCallback((index: number) => {
    setStep(index);
    scrollViewRef.current?.scrollTo({ x: index * SCREEN_WIDTH, animated: true });
  }, []);

  const handleNext = useCallback(() => {
    if (step < TOTAL_STEPS - 1) {
      goToStep(step + 1);
    }
  }, [step, goToStep]);

  const handlePrev = useCallback(() => {
    if (step > 0) {
      goToStep(step - 1);
    }
  }, [step, goToStep]);

  const handleComplete = useCallback(() => {
    if (proficiency && cognitiveStyle) {
      onComplete({
        proficiency,
        focusAreas,
        cognitiveStyle,
        writingGoal: '',
        completedAt: Math.floor(Date.now() / 1000),
      });
    }
  }, [proficiency, focusAreas, cognitiveStyle, onComplete]);

  const toggleFocusArea = useCallback((area: string) => {
    setFocusAreas((prev) =>
      prev.includes(area) ? prev.filter((a) => a !== area) : [...prev, area],
    );
  }, []);

  const canProceed = (index: number) => {
    switch (index) {
      case 0:
        return proficiency !== null;
      case 1:
        return true;
      case 2:
        return cognitiveStyle !== null;
      default:
        return false;
    }
  };

  const isLastStep = step === TOTAL_STEPS - 1;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onSkip}>
      <View style={styles.overlay}>
        <View style={styles.bottomSheet}>
          <View style={styles.handle} />

          {/* Header */}
          <View style={styles.header}>
            <Text style={styles.headerTitle}>写作偏好问卷</Text>
            <TouchableOpacity accessibilityRole="button" onPress={onSkip} activeOpacity={0.7} hitSlop={{ top: 12, bottom: 12, left: 10, right: 10 }}>
              <Text style={styles.skipText}>跳过问卷</Text>
            </TouchableOpacity>
          </View>

          {/* Progress */}
          <View style={styles.progressRow}>
            {Array.from({ length: TOTAL_STEPS }).map((_, i) => (
              <View
                key={i}
                style={[
                  styles.progressDot,
                  i === step && styles.progressDotActive,
                  i < step && styles.progressDotCompleted,
                ]}
              />
            ))}
          </View>

          {/* Questions */}
          <ScrollView
            ref={scrollViewRef}
            horizontal
            pagingEnabled
            scrollEnabled={false}
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.scrollContent}
          >
            {/* Q1 */}
            <View style={styles.page}>
              <Text style={styles.questionTitle}>Q1. 下面哪段文字最接近你的写作水平？</Text>
              <Text style={styles.questionSubtitle}>选一个最接近的就行</Text>
              <ScrollView style={styles.q1ScrollList} contentContainerStyle={styles.optionsList}>
                {Q1_OPTIONS.map((opt) => {
                  const selected = proficiency === opt.value;
                  return (
                    <TouchableOpacity accessibilityRole="button"
                      key={opt.value}
                      style={[styles.sampleCard, selected && styles.sampleCardActive]}
                      onPress={() => setProficiency(opt.value)}
                      activeOpacity={0.7}
                      hitSlop={{ top: 4, bottom: 4, left: 2, right: 2 }}
                    >
                      <View style={[styles.radioCircle, selected && styles.radioCircleActive]}>
                        {selected && <View style={styles.radioCircleInner} />}
                      </View>
                      <View style={styles.sampleContent}>
                        <Text style={[styles.sampleText, selected && styles.sampleTextActive]}>
                          {opt.sample}
                        </Text>
                        <Text style={styles.sampleHint}>{opt.hint}</Text>
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            </View>

            {/* Q2 */}
            <View style={styles.page}>
              <Text style={styles.questionTitle}>Q2. 你最想提升哪方面？</Text>
              <Text style={styles.questionSubtitle}>可多选</Text>
              <View style={styles.optionsList}>
                {Q2_OPTIONS.map((opt) => {
                  const selected = focusAreas.includes(opt);
                  return (
                    <TouchableOpacity accessibilityRole="button"
                      key={opt}
                      style={[styles.checkCard, selected && styles.checkCardActive]}
                      onPress={() => toggleFocusArea(opt)}
                      activeOpacity={0.7}
                      hitSlop={{ top: 4, bottom: 4, left: 2, right: 2 }}
                    >
                      <View style={[styles.checkBox, selected && styles.checkBoxActive]}>
                        {selected && <Icon name="checkmark" size={14} color={colors.bgCard} />}
                      </View>
                      <Text style={[styles.checkLabel, selected && styles.checkLabelActive]}>
                        {opt}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            {/* Q3 */}
            <View style={styles.page}>
              <Text style={styles.questionTitle}>Q3. 你的学习偏好？</Text>
              <Text style={styles.questionSubtitle}>选择最适合你的学习方式</Text>
              <View style={styles.optionsList}>
                {Q3_OPTIONS.map((opt) => {
                  const selected = cognitiveStyle === opt.value;
                  return (
                    <TouchableOpacity accessibilityRole="button"
                      key={opt.value}
                      style={[styles.radioCard, selected && styles.radioCardActive]}
                      onPress={() => setCognitiveStyle(opt.value)}
                      activeOpacity={0.7}
                      hitSlop={{ top: 4, bottom: 4, left: 2, right: 2 }}
                    >
                      <View style={[styles.radioCircle, selected && styles.radioCircleActive]}>
                        {selected && <View style={styles.radioCircleInner} />}
                      </View>
                      <Text style={[styles.radioLabel, selected && styles.radioLabelActive]}>
                        {opt.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          </ScrollView>

          {/* Footer Navigation */}
          <View style={styles.footer}>
            {step > 0 ? (
              <TouchableOpacity accessibilityRole="button" style={styles.navButtonSecondary} onPress={handlePrev} activeOpacity={0.7} hitSlop={{ top: 4, bottom: 4, left: 2, right: 2 }}>
                <Text style={styles.navButtonSecondaryText}>上一题</Text>
              </TouchableOpacity>
            ) : (
              <View style={styles.navButtonPlaceholder} />
            )}

            {isLastStep ? (
              <TouchableOpacity accessibilityRole="button"
                style={[styles.navButtonPrimary, !canProceed(step) && styles.navButtonDisabled]}
                onPress={handleComplete}
                disabled={!canProceed(step)}
                activeOpacity={0.7}
                hitSlop={{ top: 4, bottom: 4, left: 2, right: 2 }}
              >
                <Text style={styles.navButtonPrimaryText}>开始写作之旅</Text>
              </TouchableOpacity>
            ) : (
              <TouchableOpacity accessibilityRole="button"
                style={[styles.navButtonPrimary, !canProceed(step) && styles.navButtonDisabled]}
                onPress={handleNext}
                disabled={!canProceed(step)}
                activeOpacity={0.7}
                hitSlop={{ top: 4, bottom: 4, left: 2, right: 2 }}
              >
                <Text style={styles.navButtonPrimaryText}>下一题</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      </View>
    </Modal>
  );
}

function getStyles(colors: ThemeColors) {
  return StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: colors.overlayStrong,
    justifyContent: 'flex-end',
  },
  bottomSheet: {
    backgroundColor: colors.bgCard,
    borderTopLeftRadius: radius.xxl,
    borderTopRightRadius: radius.xxl,
    paddingTop: spacing.sm,
    paddingBottom: spacing.xxxl,
    height: '85%',
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.border,
    alignSelf: 'center',
    marginBottom: spacing.md,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  headerTitle: {
    fontSize: typography.xxl.fontSize,
    fontWeight: typography.xxl.fontWeight,
    color: colors.textPrimary,
  },
  skipText: {
    fontSize: typography.base.fontSize,
    color: colors.textMuted,
  },
  progressRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: spacing.sm,
    marginVertical: spacing.lg,
  },
  progressDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.border,
  },
  progressDotActive: {
    width: 24,
    borderRadius: 4,
    backgroundColor: colors.brand,
  },
  progressDotCompleted: {
    backgroundColor: colors.brand,
  },
  scrollContent: {
    flexGrow: 1,
  },
  page: {
    width: SCREEN_WIDTH,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
  },
  questionTitle: {
    fontSize: typography.xl.fontSize,
    fontWeight: typography.xl.fontWeight,
    color: colors.textPrimary,
    marginBottom: spacing.xs,
  },
  questionSubtitle: {
    fontSize: typography.base.fontSize,
    color: colors.textMuted,
    marginBottom: spacing.xl,
  },
  optionsList: {
    gap: spacing.md,
  },
  q1ScrollList: {
    flex: 1,
  },
  sampleCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    padding: spacing.lg,
    backgroundColor: colors.bgSubtle,
    borderRadius: radius.lg,
    borderWidth: 2,
    borderColor: 'transparent',
    gap: spacing.md,
  },
  sampleCardActive: {
    borderColor: colors.brand,
    backgroundColor: colors.brandSoft,
  },
  sampleContent: {
    flex: 1,
  },
  sampleText: {
    fontSize: typography.sm.fontSize,
    lineHeight: 20,
    color: colors.textSecondary,
  },
  sampleTextActive: {
    color: colors.textPrimary,
  },
  sampleHint: {
    fontSize: typography.xs.fontSize,
    color: colors.textMuted,
    marginTop: spacing.xs,
  },
  radioCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.lg,
    backgroundColor: colors.bgSubtle,
    borderRadius: radius.lg,
    borderWidth: 2,
    borderColor: 'transparent',
    gap: spacing.md,
  },
  radioCardActive: {
    borderColor: colors.brand,
    backgroundColor: colors.brandSoft,
  },
  radioCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: colors.textDisabled,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioCircleActive: {
    borderColor: colors.brand,
  },
  radioCircleInner: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: colors.brand,
  },
  radioLabel: {
    fontSize: typography.md.fontSize,
    fontWeight: typography.md.fontWeight,
    color: colors.textSecondary,
  },
  radioLabelActive: {
    color: colors.brand,
  },
  checkCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.lg,
    backgroundColor: colors.bgSubtle,
    borderRadius: radius.lg,
    borderWidth: 2,
    borderColor: 'transparent',
    gap: spacing.md,
  },
  checkCardActive: {
    borderColor: colors.brand,
    backgroundColor: colors.brandSoft,
  },
  checkBox: {
    width: 22,
    height: 22,
    borderRadius: radius.sm,
    borderWidth: 2,
    borderColor: colors.textDisabled,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkBoxActive: {
    borderColor: colors.brand,
    backgroundColor: colors.brand,
  },
  checkMark: {
    color: colors.bgCard,
    fontSize: 14,
    fontWeight: '700',
  },
  checkLabel: {
    fontSize: typography.md.fontSize,
    fontWeight: typography.md.fontWeight,
    color: colors.textSecondary,
  },
  checkLabelActive: {
    color: colors.brand,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    gap: spacing.md,
  },
  navButtonPrimary: {
    flex: 1,
    paddingVertical: spacing.base,
    backgroundColor: colors.brand,
    borderRadius: radius.md,
    alignItems: 'center',
  },
  navButtonDisabled: {
    backgroundColor: colors.bgMuted,
  },
  navButtonPrimaryText: {
    fontSize: typography.md.fontSize,
    fontWeight: typography.md.fontWeight,
    color: colors.bgCard,
  },
  navButtonSecondary: {
    flex: 1,
    paddingVertical: spacing.base,
    backgroundColor: colors.bgMuted,
    borderRadius: radius.md,
    alignItems: 'center',
  },
  navButtonSecondaryText: {
    fontSize: typography.md.fontSize,
    fontWeight: typography.md.fontWeight,
    color: colors.textSecondary,
  },
  navButtonPlaceholder: {
    flex: 1,
  },
  });
}
