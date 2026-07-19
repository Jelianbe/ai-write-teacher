import { useEffect } from 'react';
import { Stack } from 'expo-router';
import { ErrorBoundary } from '@/components/shared/ErrorBoundary';
import { PerfMonitor } from '@/components/dev/PerfMonitor';
import { setupGlobalErrorHandlers } from '@/services/error-logger';

const SCREEN_TITLES = {
  progressDetail: '学习进度',
  manuscriptDetail: '作品详情',
  chapterEditor: '编辑章节',
  chatList: '对话记录',
  createProject: '新建作品',
  projectSettings: '项目设置',
  materials: '素材',
  importConfirm: '导入章节',
  settings: '设置',
};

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
          <Stack.Screen name="progress-detail" options={{ title: SCREEN_TITLES.progressDetail }} />
          <Stack.Screen name="manuscript-detail" options={{ title: SCREEN_TITLES.manuscriptDetail }} />
          <Stack.Screen name="chapter-editor" options={{ title: SCREEN_TITLES.chapterEditor }} />
          <Stack.Screen name="chat-list" options={{ title: SCREEN_TITLES.chatList }} />
          <Stack.Screen name="create-project" options={{ title: SCREEN_TITLES.createProject }} />
          <Stack.Screen name="project-settings" options={{ title: SCREEN_TITLES.projectSettings }} />
          <Stack.Screen name="materials" options={{ title: SCREEN_TITLES.materials }} />
          <Stack.Screen name="import-confirm" options={{ title: SCREEN_TITLES.importConfirm }} />
          <Stack.Screen name="settings" options={{ title: SCREEN_TITLES.settings }} />
          <Stack.Screen name="+not-found" />
        </Stack>
      </PerfMonitor>
    </ErrorBoundary>
  );
}
