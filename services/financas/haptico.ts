// Vibração leve de confirmação. Na web não existe; erros são ignorados.
import { Platform } from 'react-native';
import * as Haptics from 'expo-haptics';

export function toqueLeve(): void {
  if (Platform.OS === 'web') return;
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
}

export function toqueDeSucesso(): void {
  if (Platform.OS === 'web') return;
  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
}
