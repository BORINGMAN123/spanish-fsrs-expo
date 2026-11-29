import { useColorScheme } from 'react-native';

export const lightColors = {
  background: '#F8F7F4',
  card: '#FFFFFF',
  secondary: '#F1EFE9',
  border: '#E2DFD7',
  foreground: '#1C1917',
  muted: '#57534E',
  placeholder: '#A8A29E',
  primary: '#C2410C',
  primaryForeground: '#FFFFFF',
  link: '#0369A1',
  success: '#15803D',
  warning: '#B45309',
  error: '#B91C1C',
  chartNew: '#0284C7',
  chartLearning: '#D97706',
  chartReview: '#16A34A',
  chartRelearning: '#DC2626',
};

export const darkColors = {
  background: '#141210',
  card: '#1E1B18',
  secondary: '#292521',
  border: '#3A342E',
  foreground: '#F5F5F4',
  muted: '#A8A29E',
  placeholder: '#78716C',
  primary: '#EA580C',
  primaryForeground: '#FFFFFF',
  link: '#38BDF8',
  success: '#4ADE80',
  warning: '#FBBF24',
  error: '#F87171',
  chartNew: '#38BDF8',
  chartLearning: '#FBBF24',
  chartReview: '#4ADE80',
  chartRelearning: '#F87171',
};

export type ThemeColors = typeof lightColors;

export function useThemeColors(): ThemeColors {
  const scheme = useColorScheme();
  return scheme === 'dark' ? darkColors : lightColors;
}
