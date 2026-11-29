import React from 'react';
import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useDeck } from '../../src/context/DeckContext';
import { useThemeColors } from '../../src/theme/colors';

export default function TabLayout() {
  const colors = useThemeColors();
  const { dueCards } = useDeck();

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.muted,
        tabBarStyle: {
          backgroundColor: colors.card,
          borderTopColor: colors.border,
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Study',
          tabBarBadge: dueCards.length > 0 ? dueCards.length : undefined,
          tabBarBadgeStyle: {
            backgroundColor: colors.primary,
            color: colors.primaryForeground,
            fontSize: 11,
          },
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="sparkles-outline" size={size} color={typeof color === 'string' ? color : colors.muted} />
          ),
        }}
      />
      <Tabs.Screen
        name="deck"
        options={{
          title: 'Deck (25)',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="images-outline" size={size} color={typeof color === 'string' ? color : colors.muted} />
          ),
        }}
      />
      <Tabs.Screen
        name="stats"
        options={{
          title: 'FSRS & JSON',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="stats-chart-outline" size={size} color={typeof color === 'string' ? color : colors.muted} />
          ),
        }}
      />
    </Tabs>
  );
}
