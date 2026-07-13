import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import type { AttitudeSuggestion } from '../store/chat-store';
import { getAttitudeLabel } from '../services/attitude-advisor.service';

interface AttitudeSuggestionBannerProps {
  suggestion: AttitudeSuggestion;
  onAccept: () => void;
  onDismiss: () => void;
}

export function AttitudeSuggestionBanner({
  suggestion,
  onAccept,
  onDismiss,
}: AttitudeSuggestionBannerProps) {
  const isUpgrade = suggestion.direction === 'upgrade';
  const targetLabel = getAttitudeLabel(suggestion.targetLevel);

  return (
    <View style={[styles.banner, isUpgrade ? styles.upgradeBanner : styles.downgradeBanner]}>
      <View style={styles.iconCol}>
        <Text style={styles.icon}>{isUpgrade ? '⬆️' : '⬇️'}</Text>
      </View>
      <View style={styles.content}>
        <Text style={styles.title}>
          {isUpgrade ? '建议提升指导强度' : '建议调整为轻松模式'}
        </Text>
        <Text style={styles.reason} numberOfLines={2}>
          {suggestion.reason}
        </Text>
        <View style={styles.actions}>
          <TouchableOpacity
            style={styles.acceptButton}
            onPress={onAccept}
            activeOpacity={0.8}
          >
            <Text style={styles.acceptText}>切换到{targetLabel}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.dismissButton}
            onPress={onDismiss}
            activeOpacity={0.7}
          >
            <Text style={styles.dismissText}>暂不</Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    padding: 12,
    marginHorizontal: 12,
    marginTop: 8,
    borderRadius: 12,
    borderWidth: 1,
    gap: 10,
  },
  upgradeBanner: {
    backgroundColor: '#fef3c7',
    borderColor: '#fcd34d',
  },
  downgradeBanner: {
    backgroundColor: '#dbeafe',
    borderColor: '#93c5fd',
  },
  iconCol: {
    justifyContent: 'flex-start',
    paddingTop: 2,
  },
  icon: {
    fontSize: 22,
  },
  content: {
    flex: 1,
    gap: 6,
  },
  title: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1f2937',
  },
  reason: {
    fontSize: 13,
    color: '#4b5563',
    lineHeight: 18,
  },
  actions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 2,
  },
  acceptButton: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    backgroundColor: '#1f2937',
    borderRadius: 6,
  },
  acceptText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#ffffff',
  },
  dismissButton: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    backgroundColor: 'rgba(255,255,255,0.5)',
    borderRadius: 6,
  },
  dismissText: {
    fontSize: 13,
    fontWeight: '500',
    color: '#4b5563',
  },
});
