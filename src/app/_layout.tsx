import { useEffect } from 'react';
import { Stack } from 'expo-router';
import { ErrorBoundary } from '@/components/shared/ErrorBoundary';
import { PerfMonitor } from '@/components/dev/PerfMonitor';
import { setupGlobalErrorHandlers } from '@/services/error-logger';

export default function RootLayout() {
  useEffect(() => {
    // 初始化全局错误处理器
    setupGlobalErrorHandlers();
  }, []);

  return (
    <ErrorBoundary componentName="RootLayout">
      <PerfMonitor name="root">
        <Stack>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="progress-detail" options={{ title: '学习进度' }} />
          <Stack.Screen name="manuscript-detail" options={{ title: '作品详情' }} />
          <Stack.Screen name="chapter-editor" options={{ title: '编辑章节' }} />
          <Stack.Screen name="chat-list" options={{ title: '对话记录' }} />
          <Stack.Screen name="create-project" options={{ title: '新建作品' }} />
          <Stack.Screen name="project-settings" options={{ title: '项目设置' }} />
          <Stack.Screen name="materials" options={{ title: '素材' }} />
          <Stack.Screen name="import-confirm" options={{ title: '导入章节' }} />
          <Stack.Screen name="+not-found" />
        </Stack>
      </PerfMonitor>
    </ErrorBoundary>
  );
}
