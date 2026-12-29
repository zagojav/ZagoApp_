// Aba Finanças: Resumo, Lançamentos, Planejar, Metas e Mais, com botão "+"
// sempre visível para lançar. Os dados são privados por perfil (regras do
// Firestore só deixam o dono ler e escrever em usuarios/{perfil}/financas).
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { Redirect } from 'expo-router';
import { useIsFocused } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DrawerMenuButton } from '@/components/drawer-menu-button';
import { LancamentosTela } from '@/components/financas/LancamentosTela';
import { MaisTela } from '@/components/financas/MaisTela';
import { MetasTela } from '@/components/financas/MetasTela';
import { PlanejarTela } from '@/components/financas/PlanejarTela';
import { ResumoTela } from '@/components/financas/ResumoTela';
import { Botao, Cartao, Segmentado, SkeletonLista, Texto } from '@/components/financas/ui';
import { UiProvider } from '@/components/financas/UiProvider';
import { useUi } from '@/components/financas/uiContexto';
import { HEADER_MENU_SLOT, Spacing, TAP_TARGET, shadow } from '@/constants/design';
import { FinancasProvider, useFinancas } from '@/context/FinancasContext';
import { useSessao } from '@/context/SessaoContext';
import { toqueLeve } from '@/services/financas/haptico';

type Aba = 'resumo' | 'lancamentos' | 'planejar' | 'metas' | 'mais';

export default function FinancasScreen() {
  // Mudar a chave recria o provedor: religa os listeners depois de uma falha.
  const [tentativa, setTentativa] = useState(0);
  // O menu lateral mantém as telas montadas; fora de foco, desliga os listeners (e esconde os valores).
  const focada = useIsFocused();
  const { perfilDaSessao, carregando } = useSessao();
  if (carregando) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator size="large" />
      </View>
    );
  }
  if (!perfilDaSessao) return <Redirect href="/(auth)/profile-select" />;
  if (!focada) return null;
  return (
    <FinancasProvider key={tentativa}>
      <UiProvider>
        <Conteudo aoTentarDeNovo={() => setTentativa((t) => t + 1)} />
      </UiProvider>
      <DrawerMenuButton />
    </FinancasProvider>
  );
}

function Conteudo({ aoTentarDeNovo }: { aoTentarDeNovo: () => void }) {
  const f = useFinancas();
  const { tema, tk, carregando, config, categorias, contas, erro } = f;
  const { abrirLancar, abrirOnboarding } = useUi();
  const insets = useSafeAreaInsets();
  const [aba, setAba] = useState<Aba>('resumo');
  const onboardingAberto = useRef(false);

  // Primeira vez: abre a configuração inicial (dá para pular).
  useEffect(() => {
    if (!carregando && !config.onboardingFeito && categorias.length > 0 && contas.length > 0 && !onboardingAberto.current) {
      onboardingAberto.current = true;
      abrirOnboarding();
    }
  }, [carregando, config.onboardingFeito, categorias.length, contas.length, abrirOnboarding]);

  return (
    <View style={{ flex: 1, backgroundColor: tema.page }}>
      <View style={{ paddingTop: insets.top + 10, paddingLeft: Spacing.lg, paddingRight: HEADER_MENU_SLOT + Spacing.sm, paddingBottom: Spacing.sm, flexDirection: 'row', alignItems: 'center', gap: Spacing.sm }}>
        <View style={{ flex: 1 }}>
          <Text accessibilityRole="header" style={{ color: tema.onPage, fontSize: 24, fontWeight: '300', fontStyle: 'italic', letterSpacing: 0.6 }}>
            Finanças
          </Text>
        </View>
        <Pressable
          onPress={f.alternarOculto}
          accessibilityRole="button"
          accessibilityLabel={f.oculto ? 'Mostrar valores' : 'Ocultar valores'}
          accessibilityState={{ selected: f.oculto }}
          style={{ minWidth: TAP_TARGET, height: TAP_TARGET, borderRadius: 22, borderWidth: 1.5, borderColor: tema.line, backgroundColor: tema.card, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10, flexDirection: 'row', gap: 4 }}
        >
          <Text style={{ fontSize: 18 }}>{f.oculto ? '🙈' : '👁️'}</Text>
          <Text style={{ color: tema.text, fontSize: 12, fontWeight: '700' }}>{f.oculto ? 'Oculto' : 'Visível'}</Text>
        </Pressable>
      </View>

      <View style={{ paddingHorizontal: Spacing.lg, paddingBottom: Spacing.sm }}>
        <Segmentado
          rotulo="Seções das finanças"
          valor={aba}
          onChange={setAba}
          opcoes={[
            { id: 'resumo', rotulo: 'Resumo' },
            { id: 'lancamentos', rotulo: 'Lançamentos' },
            { id: 'planejar', rotulo: 'Planejar' },
            { id: 'metas', rotulo: 'Metas' },
            { id: 'mais', rotulo: 'Mais' },
          ]}
        />
      </View>

      {erro ? (
        <View style={{ paddingHorizontal: Spacing.lg, paddingBottom: Spacing.sm }}>
          <Cartao estilo={{ backgroundColor: tk.despesaSuave, borderColor: tk.despesa, gap: 4 }}>
            <Texto v="subtitulo" cor="despesa">
              ⚠ Problema para carregar
            </Texto>
            <Texto v="corpo" cor="despesa">
              {erro.mensagem} (código {erro.codigo})
            </Texto>
            <Botao titulo="Tentar de novo" onPress={aoTentarDeNovo} tipo="secundario" />
          </Cartao>
        </View>
      ) : null}

      <View style={{ flex: 1 }}>
        {aba === 'resumo' ? <ResumoTela /> : null}
        {aba === 'lancamentos' ? <LancamentosTela /> : null}
        {carregando && aba !== 'resumo' && aba !== 'lancamentos' ? <SkeletonLista /> : null}
        {!carregando && aba === 'planejar' ? <PlanejarTela /> : null}
        {!carregando && aba === 'metas' ? <MetasTela /> : null}
        {!carregando && aba === 'mais' ? <MaisTela /> : null}
      </View>

      <Pressable
        onPress={() => {
          toqueLeve();
          abrirLancar();
        }}
        accessibilityRole="button"
        accessibilityLabel="Lançar gasto ou ganho"
        style={({ pressed }) => ({
          position: 'absolute',
          right: Spacing.lg,
          bottom: insets.bottom + Spacing.lg,
          width: 64,
          height: 64,
          borderRadius: 32,
          backgroundColor: tema.accent,
          alignItems: 'center',
          justifyContent: 'center',
          opacity: pressed ? 0.85 : 1,
          zIndex: 1000,
          ...shadow(3),
        })}
      >
        <Text style={{ color: tk.sobreDestaque, fontSize: 36, fontWeight: '400', lineHeight: 40 }}>+</Text>
      </Pressable>
    </View>
  );
}
