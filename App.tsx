import React from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import Ionicons from '@expo/vector-icons/Ionicons';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { AppProvider, useApp } from './lib/AppContext';
import { LayoutShell } from './components/LayoutShell';
import { TaskFormModal } from './components/TaskFormModal';
import { TaskDetailModal } from './components/TaskDetailModal';
import { ConfirmModal } from './components/ConfirmModal';
import { Toast } from './components/Toast';
import { HomeScreen } from './screens/HomeScreen';
import { TasksScreen } from './screens/TasksScreen';
import { AIPlannerScreen } from './screens/AIPlannerScreen';
import { CalendarScreen } from './screens/CalendarScreen';
import { ProgressScreen } from './screens/ProgressScreen';
import { SettingsScreen } from './screens/SettingsScreen';

const MainRouter: React.FC = () => {
  const { loading, activeRoute, colors, isDark } = useApp();

  if (loading) {
    return (
      <View style={[styles.loadingScreen, { backgroundColor: colors.bg }]}>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={[styles.loadingText, { color: colors.textSecondary }]}>
          Loading DailyFlow...
        </Text>
      </View>
    );
  }

  const renderScreen = () => {
    switch (activeRoute) {
      case 'Home':
        return <HomeScreen />;
      case 'Tasks':
        return <TasksScreen />;
      case 'AIPlanner':
        return <AIPlannerScreen />;
      case 'Calendar':
        return <CalendarScreen />;
      case 'Progress':
        return <ProgressScreen />;
      case 'Settings':
        return <SettingsScreen />;
      default:
        return <HomeScreen />;
    }
  };

  return (
    <>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <LayoutShell>
        {renderScreen()}
        <TaskFormModal />
        <TaskDetailModal />
        <ConfirmModal />
        <Toast />
      </LayoutShell>
    </>
  );
};

export default function App() {
  const [fontsLoaded] = useFonts({
    ...Ionicons.font,
  });

  if (!fontsLoaded) {
    return null;
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <AppProvider>
          <MainRouter />
        </AppProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  loadingScreen: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  loadingText: {
    fontSize: 14,
    fontWeight: '600',
  },
});
