import { Tabs } from 'expo-router/js-tabs';
import { Platform } from 'react-native';

import { Icon, type IconName } from '@/components/icon';
import { useTheme } from '@/hooks/use-theme';

const TABS: { name: string; title: string; icon: IconName }[] = [
  { name: 'index', title: 'Home', icon: 'home' },
  { name: 'payments', title: 'Payments', icon: 'pay' },
  { name: 'budgets', title: 'Budgets', icon: 'budgets' },
  { name: 'assistant', title: 'Assistant', icon: 'assistant' },
  { name: 'more', title: 'More', icon: 'more' },
];

export default function TabLayout() {
  const c = useTheme();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: c.primary,
        tabBarInactiveTintColor: c.textTertiary,
        tabBarStyle: {
          backgroundColor: c.dark ? 'rgba(10,10,12,0.94)' : 'rgba(255,255,255,0.94)',
          borderTopColor: c.line,
          ...(Platform.OS === 'web' ? { height: 60, paddingBottom: 6 } : {}),
        },
        tabBarLabelStyle: { fontSize: 11, fontWeight: '500' },
      }}>
      {TABS.map((t) => (
        <Tabs.Screen
          key={t.name}
          name={t.name}
          options={{ title: t.title, tabBarIcon: ({ color }) => <Icon name={t.icon} size={22} color={color} /> }}
        />
      ))}
    </Tabs>
  );
}
