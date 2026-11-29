import React from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { DeckProvider } from '../src/context/DeckContext';

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <DeckProvider>
        <StatusBar style="auto" />
        <Stack screenOptions={{ headerShown: false }}>
          <Stack.Screen name="(tabs)" />
        </Stack>
      </DeckProvider>
    </SafeAreaProvider>
  );
}
