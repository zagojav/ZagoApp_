import { useEffect, useState, type ComponentType } from 'react';
import { Platform } from 'react-native';

/**
 * Métricas reais de performance (Core Web Vitals) no painel da Vercel —
 * gratuito, só web. Import dinâmico: no nativo, o pacote nem entra no
 * bundle (mesmo padrão de services/notifications.ts, ao contrário).
 */
export function VercelSpeedInsights() {
  const [Componente, setComponente] = useState<ComponentType | null>(null);

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    import('@vercel/speed-insights/react').then((m) => setComponente(() => m.SpeedInsights));
  }, []);

  if (!Componente) return null;
  const C = Componente;
  return <C />;
}
