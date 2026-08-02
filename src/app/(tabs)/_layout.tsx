import { useMemo } from 'react';
import { Tabs } from 'expo-router';
import { MaterialIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, typography, iconSize } from '@/config/theme';

export default function TabLayout() {
  const insets = useSafeAreaInsets();

  const screenOptions = useMemo(() => {
    const safeBottom = insets.bottom;
    return {
      tabBarActiveTintColor: colors.brand,
      tabBarInactiveTintColor: colors.textTertiary,
      tabBarStyle: {
        paddingBottom: Math.max(16, safeBottom),
        paddingTop: 8,
        height: 80 + Math.max(0, safeBottom - 16),
        borderTopWidth: 1,
        borderTopColor: colors.divider,
        backgroundColor: colors.bgApp,
      },
      tabBarLabelStyle: {
        fontSize: typography.xs.fontSize,
        fontWeight: '500' as const,
      },
      tabBarIconStyle: {
        width: iconSize.lg,
        height: iconSize.lg,
      },
      headerShown: false,
    };
  }, [insets.bottom]);

  return (
    <Tabs screenOptions={screenOptions}>
      <Tabs.Screen
        name="bookshelf"
        options={{
          title: '书架',
          tabBarIcon: ({ color }) => (
            <MaterialIcons name="menu-book" size={iconSize.lg} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="index"
        options={{
          title: '写作',
          tabBarIcon: ({ color }) => (
            <MaterialIcons name="edit" size={iconSize.lg} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="growth"
        options={{
          title: '成长',
          tabBarIcon: ({ color }) => (
            <MaterialIcons name="trending-up" size={iconSize.lg} color={color} />
          ),
        }}
      />
    </Tabs>
  );
}
