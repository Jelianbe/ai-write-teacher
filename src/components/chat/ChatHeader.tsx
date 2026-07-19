import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { AttitudeIndicator } from './AttitudeIndicator';
import { SubphaseIndicator } from './SubphaseIndicator';
import type { AttitudeLevel, TeachingPhase, TeachingSubphase } from '@/types/db';
import { colors, spacing, radius, typography } from '@/config/theme';

const HEADER_TEXT = {
  session: '会话',
  profile: '画像',
  start: '开始',
} as const;

const HEADER_LAYOUT = {
  height: 44,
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
}: ChatHeaderProps) {
  const isP2Phase = currentPhase === 'P2_PRACTICE_LOOP';

  return (
    <View style={styles.headerBar}>
      <View style={styles.headerLeft}>
        <TouchableOpacity
          style={styles.sessionButton}
          onPress={onOpenSessionDrawer}
        >
          <Text style={styles.sessionButtonText}>{HEADER_TEXT.session}</Text>
        </TouchableOpacity>
        <Text style={styles.phaseLabel}>
          {phaseLabels[currentPhase]}
        </Text>
        {isP2Phase && currentSubphase && (
          <SubphaseIndicator subphase={currentSubphase} />
        )}
      </View>
      <View style={styles.spacer} />
      {isP2Phase && (
        <TouchableOpacity
          style={styles.subphaseSwitch}
          onPress={onNextSubphase}
        >
          <Text style={styles.subphaseSwitchText}>
            {currentSubphase ? subphaseDisplay[currentSubphase] : HEADER_TEXT.start}
          </Text>
        </TouchableOpacity>
      )}
      <TouchableOpacity
        style={styles.profileButton}
        onPress={onOpenProfile}
      >
        <Text style={styles.profileButtonText}>{HEADER_TEXT.profile}</Text>
      </TouchableOpacity>
      <AttitudeIndicator
        currentAttitude={currentAttitude}
        onSelect={onAttitudeChange}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  headerBar: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    height: HEADER_LAYOUT.height,
    paddingHorizontal: spacing.base,
    backgroundColor: colors.bgApp,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
    gap: spacing.md,
  },
  spacer: {
    flex: 1,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  sessionButton: {
    paddingHorizontal: spacing.md2,
    paddingVertical: HEADER_LAYOUT.buttonPaddingV,
    backgroundColor: colors.brandSoft,
    borderRadius: radius.base,
  },
  sessionButtonText: {
    fontSize: typography.md.fontSize,
    color: colors.textBrand,
    fontWeight: '500',
  },
  profileButton: {
    paddingHorizontal: spacing.md2,
    paddingVertical: HEADER_LAYOUT.buttonPaddingV,
    backgroundColor: colors.severityBg.L1,
    borderRadius: radius.base,
    marginRight: spacing.sm,
  },
  profileButtonText: {
    fontSize: typography.md.fontSize,
    color: colors.success,
    fontWeight: '500',
  },
  phaseLabel: {
    fontSize: typography.md.fontSize,
    color: colors.textTertiary,
    fontWeight: '500',
  },
  subphaseSwitch: {
    paddingHorizontal: spacing.md2,
    paddingVertical: HEADER_LAYOUT.buttonPaddingV,
    backgroundColor: colors.bgSubtle,
    borderRadius: radius.base,
  },
  subphaseSwitchText: {
    fontSize: typography.md.fontSize,
    color: colors.textSecondary,
    fontWeight: '500',
  },
});
