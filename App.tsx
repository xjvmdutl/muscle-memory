import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { AppProvider, useApp } from './src/store/AppContext';
import { colors, spacing } from './src/theme/tokens';
import { Icon, IconName } from './src/components/ui/Icons';
import { AppTab, HomeScreen } from './src/screens/HomeScreen';
import { MealsScreen } from './src/screens/MealsScreen';
import { FormLabScreen } from './src/screens/FormLabScreen';
import { ScheduleScreen } from './src/screens/ScheduleScreen';
import { ChatScreen } from './src/screens/ChatScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';

const TABS: Array<{ id: AppTab; label: string; icon: IconName }> = [
  { id: 'home', label: '홈', icon: 'home' },
  { id: 'meals', label: '식단', icon: 'meals' },
  { id: 'form', label: '자세', icon: 'form' },
  { id: 'schedule', label: '일정', icon: 'schedule' },
  { id: 'chat', label: '대화', icon: 'chat' },
  { id: 'settings', label: '프로필', icon: 'settings' },
];

/**
 * Tracks iOS/Android PWA visualViewport so opening the mobile keyboard shrinks
 * document.body cleanly above the keyboard instead of pushing headers under the status bar.
 */
function useMobileKeyboardLayout() {
  const [keyboardOpen, setKeyboardOpen] = useState(false);

  useEffect(() => {
    if (Platform.OS !== 'web') {
      const showSub = Keyboard.addListener('keyboardDidShow', () => setKeyboardOpen(true));
      const hideSub = Keyboard.addListener('keyboardDidHide', () => setKeyboardOpen(false));
      return () => {
        showSub.remove();
        hideSub.remove();
      };
    }

    if (typeof window === 'undefined' || !window.visualViewport) return;
    const vv = window.visualViewport;
    let baselineHeight = Math.max(window.innerHeight, vv.height);

    const sync = () => {
      if (vv.height > baselineHeight) baselineHeight = vv.height;
      const kbOpen = baselineHeight - vv.height > 120;
      setKeyboardOpen(kbOpen);

      if (typeof document !== 'undefined' && document.body) {
        document.body.classList.toggle('mm-kb-open', kbOpen);
        document.body.style.height = kbOpen ? `${Math.round(vv.height)}px` : '';
      }
      if (kbOpen && (window.scrollY > 0 || vv.offsetTop > 0)) {
        window.scrollTo(0, 0);
      }
    };

    vv.addEventListener('resize', sync);
    vv.addEventListener('scroll', sync);
    sync();

    return () => {
      vv.removeEventListener('resize', sync);
      vv.removeEventListener('scroll', sync);
      if (typeof document !== 'undefined' && document.body) {
        document.body.classList.remove('mm-kb-open');
        document.body.style.height = '';
      }
    };
  }, []);

  return { keyboardOpen };
}

const AppShell: React.FC = () => {
  const { isHydrated } = useApp();
  const [activeTab, setActiveTab] = useState<AppTab>('home');
  const { keyboardOpen } = useMobileKeyboardLayout();

  if (!isHydrated) {
    return (
      <View style={styles.loadingScreen}>
        <Text style={styles.loadingLogo}>MuscleMemory</Text>
        <ActivityIndicator color={colors.textSecondary} style={{ marginTop: 14 }} />
      </View>
    );
  }

  return (
    <SafeAreaView
      style={styles.safeArea}
      edges={keyboardOpen ? ['top'] : ['top', 'bottom']}
    >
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

        {!keyboardOpen ? (
          <View style={styles.tabBar}>
            {TABS.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <Pressable
                  key={tab.id}
                  onPress={() => setActiveTab(tab.id)}
                  style={styles.tabItem}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: active }}
                >
                  <Icon
                    name={tab.icon}
                    size={23}
                    color={active ? colors.primary : colors.textMuted}
                    filled={active}
                  />
                  <Text
                    style={[
                      styles.tabLabel,
                      active && styles.tabLabelActive,
                    ]}
                  >
                    {tab.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        ) : null}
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
    maxWidth: Platform.OS === 'web' ? 480 : undefined,
    backgroundColor: colors.bg,
    ...(Platform.OS === 'web'
      ? {
          borderLeftWidth: StyleSheet.hairlineWidth,
          borderRightWidth: StyleSheet.hairlineWidth,
          borderColor: colors.surfaceBorder,
        }
      : {}),
  },
  screenArea: {
    flex: 1,
  },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: colors.surfaceSheet,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.surfaceBorder,
    paddingHorizontal: spacing.xs,
    paddingTop: 7,
    paddingBottom: 5,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 4,
    gap: 3,
  },
  tabLabel: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '500',
  },
  tabLabelActive: {
    color: colors.primary,
    fontWeight: '600',
  },
  loadingScreen: {
    flex: 1,
    backgroundColor: colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingLogo: {
    color: colors.white,
    fontSize: 22,
    fontWeight: '700',
    letterSpacing: -0.6,
  },
});
