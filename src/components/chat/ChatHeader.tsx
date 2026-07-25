import { useMemo, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Modal,
  Pressable,
  ScrollView,
} from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { AttitudeIndicator } from './AttitudeIndicator';
import { SubphaseIndicator } from './SubphaseIndicator';
import type { AttitudeLevel, TeachingPhase, TeachingSubphase } from '@/types/db';
import { spacing, radius, typography, iconSize, useThemeColors, type ThemeColors } from '@/config/theme';

const HEADER_TEXT = {
  title: '会话',
  back: '返回',
  more: '更多',
  phaseLabel: '当前阶段',
  subphaseLabel: '子阶段',
  attitudeLabel: '态度档位',
  profile: '画像',
  sessionList: '会话列表',
  start: '开始',
  entryManuscript: '诊断模式',
  entryGlobal: '自由对话',
} as const;

const HEADER_LAYOUT = {
  height: 56,
  buttonPaddingV: spacing.sm + spacing.xs, /* 6 */
} as const;

interface ChatHeaderProps {
  currentAttitude: AttitudeLevel;
  currentPhase: TeachingPhase;
  currentSubphase: TeachingSubphase | null;
  onAttitudeChange: (attitude: AttitudeLevel) => void;
  onSubphaseChange: (subphase: TeachingSubphase | null) => void;
  onNextSubphase: () => void;
  onOpenSessionDrawer: () => void;
  onOpenProfile: () => void;
  phaseLabels: Record<TeachingPhase, string>;
  subphaseDisplay: Record<TeachingSubphase, string>;
  subphaseOptions: TeachingSubphase[];
  /** 入口标识：'manuscript' 显示"诊断模式"，其他显示"自由对话" */
  entryPoint?: string;
  /** 返回上一页回调（新增） */
  onBack?: () => void;
}

export function ChatHeader({
  currentAttitude,
  currentPhase,
  currentSubphase,
  onAttitudeChange,
  onNextSubphase,
  onOpenSessionDrawer,
  onOpenProfile,
  phaseLabels,
  subphaseDisplay,
  entryPoint,
  onBack,
}: ChatHeaderProps) {
  const { colors } = useThemeColors();
  const styles = useMemo(() => getStyles(colors), [colors]);
  const [menuVisible, setMenuVisible] = useState(false);
  const isP2Phase = currentPhase === 'P2_PRACTICE_LOOP';
  const isManuscriptEntry = entryPoint === 'manuscript';
  const entryLabel = isManuscriptEntry ? HEADER_TEXT.entryManuscript : HEADER_TEXT.entryGlobal;

  const handleBack = () => {
    if (onBack) {
      onBack();
    }
    setMenuVisible(false);
  };

  const handleProfile = () => {
    setMenuVisible(false);
    onOpenProfile();
  };

  const handleSessionList = () => {
    setMenuVisible(false);
    onOpenSessionDrawer();
  };

  const handleSubphaseSwitch = () => {
    onNextSubphase();
  };

  return (
    <>
      <View style={styles.headerBar}>
        {/* 左：返回 */}
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={HEADER_TEXT.back}
          accessibilityHint="返回上一页"
          onPress={handleBack}
          style={styles.backButton}
          activeOpacity={0.7}
        >
          <MaterialIcons name="chevron-left" size={iconSize.xl} color={colors.textPrimary} />
        </TouchableOpacity>

        {/* 中：标题 */}
        <View style={styles.titleContainer}>
          <Text style={styles.titleText} numberOfLines={1}>
            {HEADER_TEXT.title}
          </Text>
          <View style={[styles.entryBadge, isManuscriptEntry && styles.entryBadgeManuscript]}>
            <Text style={[styles.entryBadgeText, isManuscriptEntry && styles.entryBadgeTextManuscript]}>
              {entryLabel}
            </Text>
          </View>
        </View>

        {/* 右：会话列表 + 更多 */}
        <View style={styles.rightActions}>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={HEADER_TEXT.sessionList}
            accessibilityHint="查看所有会话"
            onPress={handleSessionList}
            style={styles.iconButton}
            activeOpacity={0.7}
          >
            <MaterialIcons name="list" size={iconSize.lg} color={colors.textPrimary} />
          </TouchableOpacity>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={HEADER_TEXT.more}
            accessibilityHint="打开更多菜单"
            onPress={() => setMenuVisible(true)}
            style={styles.iconButton}
            activeOpacity={0.7}
          >
            <MaterialIcons name="more-horiz" size={iconSize.lg} color={colors.textPrimary} />
          </TouchableOpacity>
        </View>
      </View>

      {/* 更多菜单 Modal */}
      <Modal
        visible={menuVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setMenuVisible(false)}
      >
        <Pressable
          accessibilityRole="button"
          style={styles.overlay}
          onPress={() => setMenuVisible(false)}
        >
          <Pressable
            accessibilityRole="none"
            style={styles.menuSheet}
            onPress={(e) => e.stopPropagation()}
          >
            <ScrollView showsVerticalScrollIndicator={false}>
              {/* 阶段（只读） */}
              <View style={styles.menuSection}>
                <Text style={styles.menuSectionLabel}>{HEADER_TEXT.phaseLabel}</Text>
                <Text style={styles.phaseValue}>{phaseLabels[currentPhase]}</Text>
              </View>

              {/* 子阶段（显示 + 切换） */}
              <View style={styles.menuSection}>
                <Text style={styles.menuSectionLabel}>{HEADER_TEXT.subphaseLabel}</Text>
                <View style={styles.subphaseRow}>
                  {isP2Phase && currentSubphase ? (
                    <>
                      <SubphaseIndicator subphase={currentSubphase} />
                      <TouchableOpacity
                        accessibilityRole="button"
                        style={styles.subphaseSwitchBtn}
                        onPress={handleSubphaseSwitch}
                        activeOpacity={0.7}
                        hitSlop={{ top: 7, bottom: 7, left: 2, right: 2 }}
                      >
                        <Text style={styles.subphaseSwitchBtnText}>
                          {currentSubphase ? subphaseDisplay[currentSubphase] : HEADER_TEXT.start}
                        </Text>
                      </TouchableOpacity>
                    </>
                  ) : (
                    <Text style={styles.subphaseInactive}>—</Text>
                  )}
                </View>
              </View>

              {/* 态度档位 */}
              <View style={styles.menuSection}>
                <Text style={styles.menuSectionLabel}>{HEADER_TEXT.attitudeLabel}</Text>
                <AttitudeIndicator
                  currentAttitude={currentAttitude}
                  onSelect={onAttitudeChange}
                />
              </View>

              {/* 画像 */}
              <TouchableOpacity
                accessibilityRole="button"
                style={styles.menuAction}
                onPress={handleProfile}
                activeOpacity={0.7}
              >
                <MaterialIcons name="person-outline" size={iconSize.lg} color={colors.textPrimary} />
                <Text style={styles.menuActionText}>{HEADER_TEXT.profile}</Text>
              </TouchableOpacity>
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

function getStyles(colors: ThemeColors) {
  return StyleSheet.create({
    headerBar: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      height: HEADER_LAYOUT.height,
      paddingHorizontal: spacing.sm,
      backgroundColor: colors.bgApp,
      borderBottomWidth: 1,
      borderBottomColor: colors.divider,
    },
    backButton: {
      width: 44,
      height: 44,
      alignItems: 'center',
      justifyContent: 'center',
    },
    titleContainer: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.sm2,
      paddingHorizontal: spacing.sm,
    },
    titleText: {
      fontSize: typography.base.fontSize,
      fontWeight: '600',
      color: colors.textPrimary,
    },
    entryBadge: {
      paddingHorizontal: spacing.sm + spacing.xs,
      paddingVertical: spacing.xs,
      borderRadius: radius.sm,
      backgroundColor: colors.bgSubtle,
      borderWidth: 1,
      borderColor: colors.divider,
    },
    entryBadgeManuscript: {
      backgroundColor: colors.severityBg.L2,
      borderColor: colors.severity.L2,
    },
    entryBadgeText: {
      fontSize: typography.sm.fontSize,
      color: colors.textTertiary,
      fontWeight: '500',
    },
    entryBadgeTextManuscript: {
      color: colors.severity.L2,
    },
    rightActions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
    },
    iconButton: {
      width: 44,
      height: 44,
      alignItems: 'center',
      justifyContent: 'center',
    },
    overlay: {
      flex: 1,
      justifyContent: 'flex-end',
      backgroundColor: colors.overlayMedium,
    },
    menuSheet: {
      backgroundColor: colors.bgApp,
      borderTopLeftRadius: radius.xxxl,
      borderTopRightRadius: radius.xxxl,
      padding: spacing.lg2,
      paddingBottom: 36,
      maxHeight: '70%',
    },
    menuSection: {
      marginBottom: spacing.lg,
      paddingBottom: spacing.base,
      borderBottomWidth: 1,
      borderBottomColor: colors.divider,
    },
    menuSectionLabel: {
      fontSize: typography.sm.fontSize,
      color: colors.textTertiary,
      fontWeight: '500',
      marginBottom: spacing.sm2,
    },
    phaseValue: {
      fontSize: typography.lg.fontSize,
      fontWeight: '600',
      color: colors.textPrimary,
    },
    subphaseRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.base,
    },
    subphaseSwitchBtn: {
      paddingHorizontal: spacing.md2,
      paddingVertical: HEADER_LAYOUT.buttonPaddingV,
      backgroundColor: colors.bgSubtle,
      borderRadius: radius.base,
    },
    subphaseSwitchBtnText: {
      fontSize: typography.md.fontSize,
      color: colors.textSecondary,
      fontWeight: '500',
    },
    subphaseInactive: {
      fontSize: typography.md.fontSize,
      color: colors.textDisabled,
    },
    menuAction: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingVertical: spacing.md3,
      gap: spacing.md2,
    },
    menuActionText: {
      fontSize: typography.lg.fontSize,
      color: colors.textPrimary,
      fontWeight: '500',
    },
  });
}
