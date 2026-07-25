import { Tabs } from 'expo-router';
import { MaterialIcons } from '@expo/vector-icons';
import { colors, typography, iconSize } from '@/config/theme';

export default function TabLayout() {
  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: colors.brand,
        tabBarInactiveTintColor: colors.textTertiary,
        tabBarStyle: {
          paddingBottom: 16,
          paddingTop: 8,
          height: 80,
          borderTopWidth: 1,
          borderTopColor: colors.divider,
          backgroundColor: colors.bgApp,
        },
        tabBarLabelStyle: {
          fontSize: typography.xs.fontSize,
          fontWeight: '500',
        },
        tabBarIconStyle: {
          width: iconSize.lg,
          height: iconSize.lg,
        },
        headerShown: false,
      }}
    >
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
