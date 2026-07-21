import { useState, useRef, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Dimensions,
} from 'react-native';
import { spacing, radius, typography, useThemeColors, type ThemeColors } from '@/config/theme';
import { Icon } from '@/components/shared/Icon';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

interface OnboardingFlowProps {
  onComplete: () => void;
}

const PAGES = [
  {
    icon: '👋',
    title: '我是月笙',
    subtitle: '你的专属写作教练',
    description: '陪你一起发现写作问题，拆解练习，持续成长',
  },
  {
    icon: '✨',
    title: '我能帮你做什么',
    subtitle: '三大核心能力',
    features: [
      { text: '智能诊断', desc: '发现写作中的问题' },
      { text: '拆解练习', desc: '针对性提升技能' },
      { text: '追踪成长', desc: '记录进步轨迹' },
    ],
  },
  {
    icon: '🚀',
    title: '开始使用',
    subtitle: '开启写作之旅',
    description: '导入你的作品，让我来帮你诊断和提升',
  },
];

export function OnboardingFlow({ onComplete }: OnboardingFlowProps) {
  const { colors } = useThemeColors();
  const styles = useMemo(() => getStyles(colors), [colors]);
  const [currentPage, setCurrentPage] = useState(0);
  const scrollViewRef = useRef<ScrollView>(null);

  const goToPage = useCallback((index: number) => {
    setCurrentPage(index);
    scrollViewRef.current?.scrollTo({ x: index * SCREEN_WIDTH, animated: true });
  }, []);

  const handleNext = useCallback(() => {
    if (currentPage < PAGES.length - 1) {
      goToPage(currentPage + 1);
    } else {
      onComplete();
    }
  }, [currentPage, goToPage, onComplete]);

  const handleScroll = useCallback((event: { nativeEvent: { contentOffset: { x: number } } }) => {
    const page = Math.round(event.nativeEvent.contentOffset.x / SCREEN_WIDTH);
    setCurrentPage(page);
  }, []);

  return (
    <View style={styles.container}>
      <TouchableOpacity accessibilityRole="button"
        accessibilityLabel="跳过引导"
        accessibilityHint="直接进入应用"
        style={styles.skipBtn}
        onPress={onComplete}
        hitSlop={{ top: 12, bottom: 12, left: 10, right: 10 }}
      >
        <Text style={styles.skipBtnText}>跳过</Text>
      </TouchableOpacity>

      <ScrollView
        ref={scrollViewRef}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onScroll={handleScroll}
        scrollEventThrottle={16}
        style={styles.scrollView}
      >
        {PAGES.map((page, index) => (
          <View key={index} style={styles.page}>
            <Text style={styles.icon}>{page.icon}</Text>
            <Text style={styles.title}>{page.title}</Text>
            <Text style={styles.subtitle}>{page.subtitle}</Text>
            
            {page.features ? (
              <View style={styles.features}>
                {page.features.map((feature, fIndex) => (
                  <View key={fIndex} style={styles.featureItem}>
                    <Text style={styles.featureText}>{feature.text}</Text>
                    <Text style={styles.featureDesc}>{feature.desc}</Text>
                  </View>
                ))}
              </View>
            ) : (
              <Text style={styles.description}>{page.description}</Text>
            )}
          </View>
        ))}
      </ScrollView>

      <View style={styles.indicatorContainer}>
        {PAGES.map((_, index) => (
          <View
            key={index}
            style={[styles.indicator, currentPage === index && styles.indicatorActive]}
          />
        ))}
      </View>

      <View style={styles.actionContainer}>
        {currentPage < PAGES.length - 1 ? (
          <TouchableOpacity accessibilityRole="button"
            accessibilityLabel="下一步"
            accessibilityHint="进入下一页引导"
            style={styles.nextBtn}
            onPress={handleNext}
          >
            <Text style={styles.nextBtnText}>下一步</Text>
            <Icon name="arrow-forward" size={typography.lg.fontSize} color={colors.textOnBrand} />
          </TouchableOpacity>
        ) : (
          <TouchableOpacity accessibilityRole="button"
            accessibilityLabel="开始使用"
            accessibilityHint="进入书架页开始使用应用"
            style={styles.startBtn}
            onPress={onComplete}
          >
            <Text style={styles.startBtnText}>开始使用</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

function getStyles(colors: ThemeColors) {
  return StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bgApp,
    paddingBottom: spacing.xxl,
  },
  skipBtn: {
    position: 'absolute',
    top: spacing.xl,
    right: spacing.lg,
    zIndex: 10,
  },
  skipBtnText: {
    fontSize: typography.base.fontSize,
    color: colors.textTertiary,
  },
  scrollView: {
    flex: 1,
  },
  page: {
    width: SCREEN_WIDTH,
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.lg2,
  },
  icon: {
    fontSize: 80,
    marginBottom: spacing.lg2,
  },
  title: {
    fontSize: typography.title.fontSize,
    fontWeight: '700',
    color: colors.textPrimary,
    marginBottom: spacing.sm,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: typography.lg.fontSize,
    fontWeight: '500',
    color: colors.brand,
    marginBottom: spacing.lg,
    textAlign: 'center',
  },
  description: {
    fontSize: typography.base.fontSize,
    color: colors.textSecondary,
    textAlign: 'center',
    lineHeight: 24,
    maxWidth: '80%',
  },
  features: {
    width: '100%',
    gap: spacing.md,
  },
  featureItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.base,
    padding: spacing.base,
    backgroundColor: colors.bgSoftest,
    borderRadius: radius.lg,
  },
  featureText: {
    fontSize: typography.base.fontSize,
    fontWeight: '600',
    color: colors.textPrimary,
    width: 80,
  },
  featureDesc: {
    fontSize: typography.base.fontSize,
    color: colors.textSecondary,
  },
  indicatorContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: spacing.sm,
    marginBottom: spacing.lg2,
  },
  indicator: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.borderSoft,
  },
  indicatorActive: {
    backgroundColor: colors.brand,
    width: 24,
  },
  actionContainer: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xxl,
  },
  nextBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.base,
    backgroundColor: colors.brand,
    borderRadius: radius.xl,
  },
  nextBtnText: {
    fontSize: typography.lg.fontSize,
    fontWeight: '600',
    color: colors.textOnBrand,
  },
  nextBtnIcon: {
    fontSize: typography.lg.fontSize,
    color: colors.textOnBrand,
  },
  startBtn: {
    paddingVertical: spacing.base,
    backgroundColor: colors.brand,
    borderRadius: radius.xl,
  },
  startBtnText: {
    fontSize: typography.lg.fontSize,
    fontWeight: '600',
    color: colors.textOnBrand,
    textAlign: 'center',
  },
  });
}