import React, { useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { AppProvider, useApp } from './src/store/AppContext';
import { colors, radii, spacing } from './src/theme/tokens';
import { AppTab, HomeScreen } from './src/screens/HomeScreen';
import { MealsScreen } from './src/screens/MealsScreen';
import { FormLabScreen } from './src/screens/FormLabScreen';
import { ScheduleScreen } from './src/screens/ScheduleScreen';
import { ChatScreen } from './src/screens/ChatScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';

const TABS: Array<{ id: AppTab; label: string; icon: string }> = [
  { id: 'home', label: '홈', icon: '🏠' },
  { id: 'meals', label: '식단', icon: '🥗' },
  { id: 'form', label: '자세랩', icon: '🎥' },
  { id: 'schedule', label: '일정', icon: '📅' },
  { id: 'chat', label: '상담', icon: '💬' },
  { id: 'settings', label: '설정', icon: '⚙️' },
];

const AppShell: React.FC = () => {
  const { isHydrated, activePersona } = useApp();
  const [activeTab, setActiveTab] = useState<AppTab>('home');

  if (!isHydrated) {
    return (
      <View style={styles.loadingScreen}>
        <Text style={styles.loadingLogo}>💪 MuscleMemory</Text>
        <ActivityIndicator color={colors.primary} style={{ marginTop: 12 }} />
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <StatusBar style="light" />
      <View style={styles.frame}>
        <View style={styles.screenArea}>
          {activeTab === 'home' && <HomeScreen onNavigate={setActiveTab} />}
          {activeTab === 'meals' && <MealsScreen />}
          {activeTab === 'form' && <FormLabScreen />}
          {activeTab === 'schedule' && <ScheduleScreen />}
          {activeTab === 'chat' && <ChatScreen />}
          {activeTab === 'settings' && <SettingsScreen />}
        </View>

        <View style={styles.tabBar}>
          {TABS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <Pressable
                key={tab.id}
                onPress={() => setActiveTab(tab.id)}
                style={[
                  styles.tabItem,
                  active && {
                    backgroundColor: `${activePersona.accentColor}24`,
                    borderWidth: 1,
                    borderColor: `${activePersona.accentColor}66`,
                  },
                ]}
              >
                <Text style={styles.tabIcon}>{tab.icon}</Text>
                <Text
                  style={[
                    styles.tabLabel,
                    active && { color: activePersona.accentColor },
                  ]}
                >
                  {tab.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>
    </SafeAreaView>
  );
};

export default function App() {
  return (
    <SafeAreaProvider>
      <AppProvider>
        <AppShell />
      </AppProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.bg,
    alignItems: Platform.OS === 'web' ? 'center' : 'stretch',
  },
  frame: {
    flex: 1,
    width: '100%',
    maxWidth: Platform.OS === 'web' ? 540 : undefined,
    backgroundColor: colors.bg,
    ...(Platform.OS === 'web'
      ? {
          borderLeftWidth: 1,
          borderRightWidth: 1,
          borderColor: colors.surfaceBorder,
        }
      : {}),
  },
  screenArea: {
    flex: 1,
  },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.surfaceBorder,
    paddingHorizontal: spacing.xs,
    paddingVertical: 6,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 6,
    borderRadius: radii.md,
    gap: 2,
  },
  tabItemActive: {
    backgroundColor: colors.primarySoft,
  },
  tabIcon: {
    fontSize: 17,
  },
  tabLabel: {
    color: colors.textMuted,
    fontSize: 10,
    fontWeight: '700',
  },
  tabLabelActive: {
    color: colors.primary,
  },
  loadingScreen: {
    flex: 1,
    backgroundColor: colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingLogo: {
    color: colors.text,
    fontSize: 24,
    fontWeight: '800',
  },
});
