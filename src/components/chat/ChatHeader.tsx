import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { AttitudeIndicator } from './AttitudeIndicator';
import { SubphaseIndicator } from './SubphaseIndicator';
import type { AttitudeLevel, TeachingPhase, TeachingSubphase } from '@/types/db';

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
          <Text style={styles.sessionButtonText}>会话</Text>
        </TouchableOpacity>
        <Text style={styles.phaseLabel}>
          {phaseLabels[currentPhase]}
        </Text>
        {isP2Phase && currentSubphase && (
          <SubphaseIndicator subphase={currentSubphase} />
        )}
      </View>
      <View style={{ flex: 1 }} />
      {isP2Phase && (
        <TouchableOpacity
          style={styles.subphaseSwitch}
          onPress={onNextSubphase}
        >
          <Text style={styles.subphaseSwitchText}>
            {currentSubphase ? subphaseDisplay[currentSubphase] : '开始'}
          </Text>
        </TouchableOpacity>
      )}
      <TouchableOpacity
        style={styles.profileButton}
        onPress={onOpenProfile}
      >
        <Text style={styles.profileButtonText}>画像</Text>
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
    height: 44,
    paddingHorizontal: 12,
    backgroundColor: '#ffffff',
    borderBottomWidth: 1,
    borderBottomColor: '#e5e7eb',
    gap: 8,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sessionButton: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    backgroundColor: '#eef2ff',
    borderRadius: 8,
  },
  sessionButtonText: {
    fontSize: 13,
    color: '#4f46e5',
    fontWeight: '500',
  },
  profileButton: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    backgroundColor: '#f0fdf4',
    borderRadius: 8,
    marginRight: 4,
  },
  profileButtonText: {
    fontSize: 13,
    color: '#16a34a',
    fontWeight: '500',
  },
  phaseLabel: {
    fontSize: 13,
    color: '#6b7280',
    fontWeight: '500',
  },
  subphaseSwitch: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    backgroundColor: '#f3f4f6',
    borderRadius: 8,
  },
  subphaseSwitchText: {
    fontSize: 12,
    color: '#374151',
    fontWeight: '500',
  },
});
