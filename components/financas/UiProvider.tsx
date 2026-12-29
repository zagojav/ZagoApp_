// Hospeda o "Lançar", o onboarding e o aviso rápido (com "Desfazer"), para
// qualquer tela da aba poder abri-los.
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Animated, Platform, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { APP_MAX_WIDTH, Radius, Spacing, TAP_TARGET, shadow } from '@/constants/design';
import { useFinancas } from '@/context/FinancasContext';
import { LancarModal } from './LancarModal';
import { Onboarding } from './Onboarding';
import { UiContexto, type AbrirLancar, type Aviso, type UiFinancas } from './uiContexto';
import { useReduzirMovimento } from './ui';

export function UiProvider({ children }: { children: ReactNode }) {
  const [lancar, setLancar] = useState<{ aberto: boolean; config: AbrirLancar }>({ aberto: false, config: {} });
  const [aviso, setAviso] = useState<(Aviso & { chave: number }) | null>(null);
  const [onboarding, setOnboarding] = useState(false);
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null);

  const mostrarAviso = useCallback((a: Aviso) => {
    if (temporizador.current) clearTimeout(temporizador.current);
    setAviso({ ...a, chave: Date.now() });
    temporizador.current = setTimeout(() => setAviso(null), a.duracao ?? 5000);
  }, []);

  useEffect(() => () => { if (temporizador.current) clearTimeout(temporizador.current); }, []);

  const valor = useMemo<UiFinancas>(
    () => ({
      abrirLancar: (config = {}) => setLancar({ aberto: true, config }),
      mostrarAviso,
      abrirOnboarding: () => setOnboarding(true),
    }),
    [mostrarAviso]
  );

  return (
    <UiContexto.Provider value={valor}>
      {children}
      <LancarModal aberto={lancar.aberto} config={lancar.config} onFechar={() => setLancar((l) => ({ ...l, aberto: false }))} />
      <Onboarding aberto={onboarding} onFechar={() => setOnboarding(false)} />
      {aviso ? <Toast aviso={aviso} onFechar={() => setAviso(null)} /> : null}
    </UiContexto.Provider>
  );
}

function Toast({ aviso, onFechar }: { aviso: Aviso & { chave: number }; onFechar: () => void }) {
  const { tema, tk } = useFinancas();
  const insets = useSafeAreaInsets();
  const reduzir = useReduzirMovimento();
  const opacidade = useRef(new Animated.Value(reduzir ? 1 : 0)).current;
  useEffect(() => {
    if (reduzir) {
      opacidade.setValue(1);
      return;
    }
    Animated.timing(opacidade, { toValue: 1, duration: 160, useNativeDriver: Platform.OS !== 'web' }).start();
  }, [aviso.chave, reduzir, opacidade]);

  const erro = aviso.tom === 'erro';
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom: insets.bottom + 96, alignItems: 'center', zIndex: 2000 }}>
      <Animated.View
        accessibilityRole="alert"
        accessibilityLiveRegion="polite"
        style={{
          opacity: opacidade,
          width: '92%',
          maxWidth: APP_MAX_WIDTH - 32,
          flexDirection: 'row',
          alignItems: 'center',
          backgroundColor: erro ? tk.despesaSuave : tema.statsBg,
          borderRadius: Radius.md,
          borderWidth: erro ? 1.5 : 0,
          borderColor: tk.despesa,
          paddingLeft: Spacing.lg,
          ...shadow(3),
        }}
      >
        <Text style={{ flex: 1, color: erro ? tk.despesa : tema.statsText, fontSize: 15, fontWeight: '600', paddingVertical: Spacing.md }}>
          {erro ? '⚠ ' : '✓ '}
          {aviso.texto}
        </Text>
        {aviso.acao ? (
          <Pressable
            onPress={() => {
              const acao = aviso.acao;
              onFechar();
              acao?.onPress();
            }}
            accessibilityRole="button"
            accessibilityLabel={aviso.acao.rotulo}
            style={{ minHeight: TAP_TARGET, paddingHorizontal: Spacing.lg, justifyContent: 'center' }}
          >
            <Text style={{ color: erro ? tk.despesa : tema.statsLabel, fontSize: 15, fontWeight: '800', textDecorationLine: 'underline' }}>{aviso.acao.rotulo}</Text>
          </Pressable>
        ) : (
          <Pressable onPress={onFechar} accessibilityRole="button" accessibilityLabel="Dispensar aviso" style={{ width: TAP_TARGET, height: TAP_TARGET, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ color: erro ? tk.despesa : tema.statsLabel, fontSize: 18 }}>✕</Text>
          </Pressable>
        )}
      </Animated.View>
    </View>
  );
}
