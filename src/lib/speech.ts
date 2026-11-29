import * as Speech from 'expo-speech';
import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

export function speakSpanish(text: string, rate = 1.0): void {
  Speech.stop();
  Speech.speak(text, {
    language: 'es-MX',
    rate,
    pitch: 1.0,
  });
}

export function triggerHaptic(kind: 'light' | 'success' | 'warning' | 'error' = 'light'): void {
  if (Platform.OS === 'web') return;
  if (kind === 'light') {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
  } else if (kind === 'success') {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  } else if (kind === 'warning') {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
  } else {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
  }
}
