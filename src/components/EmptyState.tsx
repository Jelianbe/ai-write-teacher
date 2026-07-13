import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';

interface EmptyStateProps {
  icon?: string;
  title: string;
  description?: string;
  ctaText?: string;
  onCtaPress?: () => void;
  variant?: 'default' | 'gradient';
}

export function EmptyState({
  icon = '📭',
  title,
  description,
  ctaText,
  onCtaPress,
  variant = 'default',
}: EmptyStateProps) {
  return (
    <View style={[styles.container, variant === 'gradient' && styles.gradientContainer]}>
      <Text style={styles.icon}>{icon}</Text>
      <Text style={styles.title}>{title}</Text>
      {description && <Text style={styles.description}>{description}</Text>}
      {ctaText && onCtaPress && (
        <TouchableOpacity style={styles.ctaButton} onPress={onCtaPress} activeOpacity={0.8}>
          <Text style={styles.ctaText}>{ctaText}</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
  },
  gradientContainer: {
    backgroundColor: '#faf5ff',
  },
  icon: {
    fontSize: 48,
    marginBottom: 16,
    opacity: 0.8,
  },
  title: {
    fontSize: 18,
    fontWeight: '600',
    color: '#374151',
    marginBottom: 8,
    textAlign: 'center',
  },
  description: {
    fontSize: 14,
    color: '#6b7280',
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 24,
  },
  ctaButton: {
    backgroundColor: '#6366f1',
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 10,
  },
  ctaText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#ffffff',
  },
});