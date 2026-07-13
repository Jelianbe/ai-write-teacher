import { Stack } from 'expo-router';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { PerfMonitor } from '@/components/PerfMonitor';

export default function RootLayout() {
  return (
    <ErrorBoundary>
      <PerfMonitor name="root">
        <Stack>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="progress-detail" options={{ title: '学习进度' }} />
          <Stack.Screen name="manuscript-detail" options={{ title: '作品详情' }} />
          <Stack.Screen name="chapter-editor" options={{ title: '编辑章节' }} />
          <Stack.Screen name="+not-found" />
        </Stack>
      </PerfMonitor>
    </ErrorBoundary>
  );
}
