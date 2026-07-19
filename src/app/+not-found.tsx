import { View, Text, StyleSheet, Button } from 'react-native';
import { Link } from 'expo-router';
import { colors, spacing } from '@/config/theme';

const NOT_FOUND_TEXT = {
  title: '页面未找到',
  description: '您访问的页面不存在',
  backButton: '返回首页',
};

const NOT_FOUND_LAYOUT = {
  titleSize: 24,
  descriptionSize: 16,
};

export default function NotFoundPage() {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>{NOT_FOUND_TEXT.title}</Text>
      <Text style={styles.text}>{NOT_FOUND_TEXT.description}</Text>
      <Link href="/" asChild>
        <Button title={NOT_FOUND_TEXT.backButton} />
      </Link>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg,
    backgroundColor: colors.bgSoftest,
  },
  title: {
    fontSize: NOT_FOUND_LAYOUT.titleSize,
    fontWeight: '700',
    color: colors.textPrimary,
    marginBottom: spacing.md,
  },
  text: {
    fontSize: NOT_FOUND_LAYOUT.descriptionSize,
    color: colors.textTertiary,
    marginBottom: spacing.xl,
  },
});
