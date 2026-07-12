import { View, Text, StyleSheet, Button } from 'react-native';
import { Link } from 'expo-router';

export default function NotFoundPage() {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>页面未找到</Text>
      <Text style={styles.text}>您访问的页面不存在</Text>
      <Link href="/" asChild>
        <Button title="返回首页" />
      </Link>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
    backgroundColor: '#f9f8fb',
  },
  title: {
    fontSize: 24,
    fontWeight: '700',
    color: '#1f2937',
    marginBottom: 8,
  },
  text: {
    fontSize: 16,
    color: '#6b7280',
    marginBottom: 24,
  },
});
