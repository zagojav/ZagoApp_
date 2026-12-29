import { useEffect, useMemo, useState } from 'react';
import { collection, getDocs, limit, query } from 'firebase/firestore';
import { db } from '@/services/firebase';
import { withTimeout } from '@/utils/withTimeout';
import { ActivityIndicator, ScrollView, Text, TouchableOpacity, View, StyleSheet } from 'react-native';
import { useRouter, type Href } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useActiveProfile } from '@/hooks/useActiveProfile';
import { useFamily } from '@/hooks/useFamily';
import { useSharedActivities } from '@/hooks/useSharedActivities';
import { useItensMercado } from '@/hooks/useItensMercado';
import { AvisoErro } from '@/components/aviso-erro';
import { FINANCAS_DISPONIVEL } from '@/constants/modulos';
import { HEADER_MENU_SLOT, Radius, Spacing, TAP_TARGET } from '@/constants/design';
import { PERSON_PROFILES } from '@/constants/personProfiles';
import { PROFILE_THEMES } from '@/constants/profileTheme';
import { coresDoPerfil } from '@/utils/coresOrientacao';
import { calcularProgresso, type PassoProgresso } from '@/lib/orientacao/orientacao';

// Para onde cada passo leva.
const ROTA: Record<PassoProgresso['id'], string> = {
  pin: '/(home)/settings',
  foto: '/(home)/inicio',
  afazer: '/(home)/afazeres',
  lista: '/listas/mercado',
  lancamento: '/(home)/financas',
};

/** "Começar aqui": checklist de primeiros passos do perfil, com a barra de progresso. */
export default function ComecarScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { activeProfileId, loading: carregandoPerfil } = useActiveProfile();
  const { members, loading: carregandoFamilia, error: erroFamilia } = useFamily();
  const { activities, loading: carregandoAfazeres, error: erroAfazeres } = useSharedActivities();
  const { itens, loading: carregandoItens, error: erroItens } = useItensMercado();
  // "Primeiro lançamento": basta existir 1 transação (lê 1 documento só).
  const [fezLancamento, setFezLancamento] = useState(false);
  useEffect(() => {
    if (!activeProfileId || !FINANCAS_DISPONIVEL) return;
    let ativo = true;
    withTimeout(getDocs(query(collection(db, 'usuarios', activeProfileId, 'financas', 'dados', 'transacoes'), limit(1))), 10000)
      .then((r) => ativo && setFezLancamento(!r.empty))
      .catch((e: { code?: string }) => console.error('[COMECAR]', JSON.stringify({ etapa: 'lancamento', codigo: e?.code })));
    return () => {
      ativo = false;
    };
  }, [activeProfileId]);

  const progresso = useMemo(() => {
    if (!activeProfileId) return null;
    return calcularProgresso({
      // Quem está dentro do app já criou/usou o PIN para entrar.
      entrouComPin: true,
      temFoto: Boolean(members.find((m) => m.id === activeProfileId)?.photoUrl),
      criouAfazer: activities.some((a) => a.createdBy === activeProfileId),
      criouItemDeLista: itens.some((i) => i.addedBy === activeProfileId),
      financasDisponivel: FINANCAS_DISPONIVEL,
      fezLancamento,
    });
  }, [activeProfileId, members, activities, itens, fezLancamento]);

  if (carregandoPerfil || !activeProfileId || !progresso) {
    return (
      <View style={[styles.centro, { backgroundColor: PROFILE_THEMES.guilherme.page }]}>
        <ActivityIndicator accessibilityLabel="Carregando" />
      </View>
    );
  }
  const cores = coresDoPerfil(activeProfileId);
  const carregando = carregandoFamilia || carregandoAfazeres || carregandoItens;
  const nome = PERSON_PROFILES[activeProfileId].name;

  return (
    <View style={[styles.container, { backgroundColor: cores.pagina }]}>
      <View style={[styles.cabecalho, { paddingTop: insets.top + 14, paddingRight: HEADER_MENU_SLOT + Spacing.md }]}>
        <Text style={[styles.titulo, { color: cores.textoPagina }]} accessibilityRole="header">
          Começar aqui
        </Text>
        <Text style={[styles.subtitulo, { color: cores.mudoPagina }]}>Primeiros passos de {nome}.</Text>
      </View>

      <ScrollView contentContainerStyle={[styles.conteudo, { paddingBottom: insets.bottom + Spacing.xxl }]}>
        <AvisoErro erro={erroFamilia ?? erroAfazeres ?? erroItens} titulo="Não foi possível conferir o seu progresso" corTexto={cores.texto} corFundo={cores.cartao} />

        <View style={[styles.cartao, { backgroundColor: cores.cartao, borderColor: cores.linha }]}>
          <Text
            style={[styles.progresso, { color: cores.texto }]}
            accessibilityLiveRegion="polite"
            accessibilityLabel={carregando ? 'Conferindo o progresso' : `${progresso.feitos} de ${progresso.total} passos feitos`}
          >
            {carregando ? 'Conferindo...' : progresso.completo ? 'Tudo pronto! Você fez todos os passos.' : `${progresso.feitos} de ${progresso.total} passos feitos`}
          </Text>
          <View style={[styles.trilha, { backgroundColor: cores.trilha }]} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: carregando ? 0 : progresso.percentual }}>
            <View style={[styles.preenchimento, { backgroundColor: cores.preenchimento, width: `${carregando ? 0 : progresso.percentual}%` }]} />
          </View>
        </View>

        {progresso.passos.map((p) => (
          <View key={p.id} style={[styles.passo, { backgroundColor: cores.cartao, borderColor: cores.linha, opacity: p.desativado ? 0.7 : 1 }]}>
            <View style={[styles.marca, { borderColor: cores.destaque, backgroundColor: p.feito ? cores.botaoFundo : 'transparent' }]} importantForAccessibility="no">
              <Text style={{ color: p.feito ? cores.botaoTexto : cores.destaque, fontSize: 14, fontWeight: '800' }}>{p.feito ? '✓' : ''}</Text>
            </View>
            <View style={styles.passoTextos}>
              <Text style={[styles.passoTitulo, { color: cores.texto }]}>{p.titulo}</Text>
              <Text style={[styles.passoDica, { color: cores.mudo }]}>{p.dica}</Text>
            </View>
            {p.feito || p.desativado ? (
              <Text style={[styles.estado, { color: cores.mudo }]}>{p.feito ? 'Feito' : 'Em breve'}</Text>
            ) : (
              <TouchableOpacity
                style={[styles.ir, { backgroundColor: cores.botaoFundo }]}
                onPress={() => router.push(ROTA[p.id] as Href)}
                accessibilityRole="button"
                accessibilityLabel={`Fazer agora: ${p.titulo}`}
                accessibilityState={{ disabled: carregando }}
                disabled={carregando}
              >
                <Text style={[styles.irTexto, { color: cores.botaoTexto }]}>Ir</Text>
              </TouchableOpacity>
            )}
          </View>
        ))}

        <TouchableOpacity
          style={[styles.ajuda, { borderColor: cores.linha }]}
          onPress={() => router.push('/(home)/ajuda')}
          accessibilityRole="button"
          accessibilityLabel="Abrir a Central de Ajuda"
        >
          <Text style={[styles.ajudaTexto, { color: cores.textoPagina }]}>Precisa de mais ajuda? Abrir a Ajuda</Text>
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  centro: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  cabecalho: { paddingHorizontal: Spacing.xl, paddingBottom: Spacing.md },
  titulo: { fontSize: 22, fontWeight: '300', fontStyle: 'italic', letterSpacing: 0.6 },
  subtitulo: { fontSize: 13, marginTop: Spacing.xs },
  conteudo: { paddingHorizontal: Spacing.xl },
  cartao: { borderWidth: 1, borderRadius: Radius.lg, padding: Spacing.lg, marginBottom: Spacing.md },
  progresso: { fontSize: 15, fontWeight: '700', marginBottom: Spacing.sm },
  trilha: { height: 10, borderRadius: 5, overflow: 'hidden' },
  preenchimento: { height: '100%', borderRadius: 5 },
  passo: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderRadius: Radius.lg, padding: Spacing.md, marginBottom: Spacing.sm, minHeight: TAP_TARGET + 16 },
  marca: { width: 26, height: 26, borderRadius: 13, borderWidth: 2, alignItems: 'center', justifyContent: 'center', marginRight: Spacing.md },
  passoTextos: { flex: 1 },
  passoTitulo: { fontSize: 14, fontWeight: '700' },
  passoDica: { fontSize: 12, lineHeight: 17, marginTop: 2 },
  estado: { fontSize: 12, fontWeight: '700', marginLeft: Spacing.sm },
  ir: { minWidth: TAP_TARGET, minHeight: TAP_TARGET, borderRadius: Radius.md, alignItems: 'center', justifyContent: 'center', marginLeft: Spacing.sm },
  irTexto: { fontSize: 14, fontWeight: '700' },
  ajuda: { minHeight: TAP_TARGET, borderWidth: 1, borderRadius: Radius.md, alignItems: 'center', justifyContent: 'center', marginTop: Spacing.md },
  ajudaTexto: { fontSize: 14, fontWeight: '700' },
});
