import { View, Text, StyleSheet } from 'react-native';
import type { TeachingSubphase } from '../types/db';

interface SubphaseIndicatorProps {
  subphase: TeachingSubphase | null;
}

const SUBPHASE_LABELS: Record<TeachingSubphase, string> = {
  DIAGNOSIS: '诊断中',
  PRACTICE: '练习中',
  FEEDBACK: '反馈中',
};

const SUBPHASE_COLORS: Record<TeachingSubphase, { bg: string; text: string; dot: string }> = {
  DIAGNOSIS: { bg: '#dbeafe', text: '#1d4ed8', dot: '#3b82f6' },
  PRACTICE: { bg: '#ffedd5', text: '#b45309', dot: '#f97316' },
  FEEDBACK: { bg: '#dcfce7', text: '#166534', dot: '#22c55e' },
};

export function SubphaseIndicator({ subphase }: SubphaseIndicatorProps) {
  if (!subphase) return null;

  const colors = SUBPHASE_COLORS[subphase];

  return (
    <View style={[styles.container, { backgroundColor: colors.bg }]}>
      <View style={[styles.dot, { backgroundColor: colors.dot }]} />
      <Text style={[styles.label, { color: colors.text }]}>{SUBPHASE_LABELS[subphase]}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  label: {
    fontSize: 13,
    fontWeight: '500',
  },
});