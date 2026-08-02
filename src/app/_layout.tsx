import { useEffect, useState } from 'react';
import { Stack } from 'expo-router';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ErrorBoundary } from '@/components/shared/ErrorBoundary';
import { PerfMonitor } from '@/components/dev/PerfMonitor';
import { setupGlobalErrorHandlers } from '@/services/error-logger';
import { OnboardingFlow } from '@/components/onboarding/OnboardingFlow';
import { getOnboardingCompleted, setOnboardingCompleted } from '@/db/dao/basic-dao';
import { ToastContainer } from '@/components/shared/Toast';
import { ThemeProvider } from '@/config/theme';

export default function RootLayout() {
  const [showOnboarding, setShowOnboarding] = useState<boolean | null>(null);

  useEffect(() => {
    setupGlobalErrorHandlers();
    checkOnboarding();
  }, []);

  const checkOnboarding = async () => {
    const completed = await getOnboardingCompleted();
    setShowOnboarding(!completed);
  };

  const handleOnboardingComplete = async () => {
    await setOnboardingCompleted(true);
    setShowOnboarding(false);
  };

  if (showOnboarding === null) {
    return null;
  }

  if (showOnboarding) {
    return <OnboardingFlow onComplete={handleOnboardingComplete} />;
  }

  return (
    <ErrorBoundary componentName="RootLayout">
      <SafeAreaProvider>
        <ThemeProvider>
          <PerfMonitor name="root">
            <View style={{ flex: 1 }}>
              <Stack>
                <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
                <Stack.Screen name="progress-detail" options={{ headerShown: false }} />
                <Stack.Screen name="growth-detail" options={{ headerShown: false }} />
                <Stack.Screen name="manuscript-detail" options={{ headerShown: false }} />
                <Stack.Screen name="chapter-editor" options={{ headerShown: false }} />
                <Stack.Screen name="chat-list" options={{ headerShown: false }} />
                <Stack.Screen name="create-project" options={{ headerShown: false }} />
                <Stack.Screen name="project-settings" options={{ headerShown: false }} />
                <Stack.Screen name="materials" options={{ headerShown: false }} />
                <Stack.Screen name="settings" options={{ headerShown: false }} />
                <Stack.Screen name="import-confirm" options={{ headerShown: false }} />
                <Stack.Screen name="card-list" options={{ headerShown: false }} />
                <Stack.Screen name="+not-found" />
              </Stack>
              <ToastContainer />
            </View>
          </PerfMonitor>
        </ThemeProvider>
      </SafeAreaProvider>
    </ErrorBoundary>
  );
}
