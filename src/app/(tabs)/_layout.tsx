import { Tabs } from 'expo-router';
import MessageCircle from '@expo/vector-icons/FontAwesome';
import BookOpen from '@expo/vector-icons/MaterialIcons';
import Grid3x3 from '@expo/vector-icons/Entypo';
import { colors, typography, iconSize } from '@/config/theme';

export default function TabLayout() {
  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: colors.brand,
        tabBarInactiveTintColor: colors.textTertiary,
        tabBarStyle: {
          paddingBottom: 10,
          paddingTop: 10,
          height: 65,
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
            <BookOpen size={iconSize.lg} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="index"
        options={{
          title: '对话',
          tabBarIcon: ({ color }) => (
            <MessageCircle size={iconSize.lg} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="apps"
        options={{
          title: '应用',
          tabBarIcon: ({ color }) => (
            <Grid3x3 size={iconSize.lg} color={color} />
          ),
        }}
      />
    </Tabs>
  );
}
