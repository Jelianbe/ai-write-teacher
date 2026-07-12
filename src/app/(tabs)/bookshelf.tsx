import { View, Text, StyleSheet, ScrollView } from 'react-native';

export default function BookshelfPage() {
  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>书架</Text>
        <Text style={styles.subtitle}>我的作品</Text>
      </View>
      <View style={styles.content}>
        <Text style={styles.text}>这里是书架页面</Text>
        <Text style={styles.hint}>P0 阶段：后续接入作品列表 + 章节管理</Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 16,
    backgroundColor: '#f9f8fb',
  },
  header: {
    marginBottom: 24,
  },
  title: {
    fontSize: 28,
    fontWeight: '700',
    color: '#1f2937',
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 16,
    color: '#6b7280',
  },
  content: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
  },
  text: {
    fontSize: 16,
    color: '#374151',
    marginBottom: 12,
  },
  hint: {
    fontSize: 14,
    color: '#9ca3af',
    fontStyle: 'italic',
  },
});
