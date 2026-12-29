import { useMemo, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, TextInput, TouchableOpacity, View, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useActiveProfile } from '@/hooks/useActiveProfile';
import { useDebounce } from '@/hooks/useDebounce';
import { TOPICOS_AJUDA } from '@/constants/ajuda';
import { HEADER_MENU_SLOT, Radius, Spacing, TAP_TARGET } from '@/constants/design';
import { coresDoPerfil } from '@/utils/coresOrientacao';
import { reabrirTours } from '@/utils/orientacao';
import { registrarErro } from '@/utils/erros';
import { showAlert } from '@/utils/alert';
import { filtrarAjuda } from '@/lib/orientacao/orientacao';
import { PROFILE_THEMES } from '@/constants/profileTheme';

/**
 * Central de Ajuda: busca (com espera de 300 ms depois de parar de digitar) e
 * passo a passo em linguagem simples. O texto fica em constants/ajuda.ts.
 */
export default function AjudaScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { activeProfileId, loading } = useActiveProfile();
  const [consulta, setConsulta] = useState('');
  const [aberto, setAberto] = useState<string | null>(null);
  const [refazendo, setRefazendo] = useState(false);
  const termo = useDebounce(consulta, 300);
  const resultados = useMemo(() => filtrarAjuda(TOPICOS_AJUDA, termo), [termo]);

  if (loading || !activeProfileId) {
    return (
      <View style={[styles.centro, { backgroundColor: PROFILE_THEMES.guilherme.page }]}>
        <ActivityIndicator accessibilityLabel="Carregando a ajuda" />
      </View>
    );
  }
  const cores = coresDoPerfil(activeProfileId);
  const pesquisando = consulta.trim() !== termo.trim();

  const rever = async () => {
    if (refazendo) return;
    setRefazendo(true);
    try {
      await reabrirTours(activeProfileId);
      showAlert('Tours reativados', 'As dicas voltam a aparecer na próxima vez que você abrir cada tela.');
    } catch (e) {
      const erro = registrarErro('[AJUDA]', 'rever-tours', e);
      showAlert('Não foi possível reativar os tours', `${erro.mensagem}\n\ncódigo: ${erro.codigo}`);
    } finally {
      setRefazendo(false);
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: cores.pagina }]}>
      <View style={[styles.cabecalho, { paddingTop: insets.top + 14, paddingRight: HEADER_MENU_SLOT + Spacing.md }]}>
        <Text style={[styles.titulo, { color: cores.textoPagina }]} accessibilityRole="header">
          Ajuda
        </Text>
        <Text style={[styles.subtitulo, { color: cores.mudoPagina }]}>Passo a passo de cada tela, em poucas palavras.</Text>
      </View>

      <ScrollView contentContainerStyle={[styles.conteudo, { paddingBottom: insets.bottom + Spacing.xxl }]} keyboardShouldPersistTaps="handled">
        <TextInput
          value={consulta}
          onChangeText={setConsulta}
          placeholder="O que você quer saber?"
          placeholderTextColor={cores.mudo}
          style={[styles.busca, { backgroundColor: cores.cartao, color: cores.texto, borderColor: cores.linha }]}
          accessibilityLabel="Procurar na ajuda"
          returnKeyType="search"
          autoCorrect={false}
        />

        <View style={styles.atalhos}>
          <TouchableOpacity
            style={[styles.atalho, { backgroundColor: cores.botaoFundo }]}
            onPress={() => router.push('/(home)/comecar')}
            accessibilityRole="button"
            accessibilityLabel="Abrir Começar aqui"
          >
            <Text style={[styles.atalhoTexto, { color: cores.botaoTexto }]}>Começar aqui</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.atalho, { backgroundColor: cores.cartao, borderColor: cores.linha, borderWidth: 1 }]}
            onPress={rever}
            disabled={refazendo}
            accessibilityRole="button"
            accessibilityLabel="Rever os tours guiados"
            accessibilityState={{ busy: refazendo, disabled: refazendo }}
          >
            {refazendo ? <ActivityIndicator color={cores.texto} /> : <Text style={[styles.atalhoTexto, { color: cores.destaque }]}>Rever os tours</Text>}
          </TouchableOpacity>
        </View>

        {pesquisando ? (
          <View accessibilityRole="progressbar" accessibilityLabel="Procurando">
            {[0, 1, 2].map((i) => (
              <View key={i} style={[styles.esqueleto, { backgroundColor: cores.trilha }]} />
            ))}
          </View>
        ) : resultados.length === 0 ? (
          <View style={[styles.vazio, { backgroundColor: cores.cartao, borderColor: cores.linha }]}>
            <Text style={[styles.vazioTitulo, { color: cores.texto }]}>Não achei nada para &quot;{termo.trim()}&quot;</Text>
            <Text style={[styles.vazioTexto, { color: cores.mudo }]}>Tente uma palavra mais simples, como foto, PIN, mercado ou lembrete.</Text>
            <TouchableOpacity
              style={[styles.atalho, { backgroundColor: cores.botaoFundo, marginTop: Spacing.md }]}
              onPress={() => setConsulta('')}
              accessibilityRole="button"
              accessibilityLabel="Limpar a busca e ver todos os assuntos"
            >
              <Text style={[styles.atalhoTexto, { color: cores.botaoTexto }]}>Ver todos os assuntos</Text>
            </TouchableOpacity>
          </View>
        ) : (
          resultados.map((t) => {
            const expandido = aberto === t.id || (termo.trim() !== '' && resultados.length === 1);
            return (
              <View key={t.id} style={[styles.cartao, { backgroundColor: cores.cartao, borderColor: cores.linha }]}>
                <TouchableOpacity
                  style={styles.cartaoTopo}
                  onPress={() => setAberto(expandido ? null : t.id)}
                  accessibilityRole="button"
                  accessibilityLabel={`${t.titulo}. ${t.resumo}`}
                  accessibilityState={{ expanded: expandido }}
                >
                  <View style={styles.cartaoTextos}>
                    <Text style={[styles.cartaoTitulo, { color: cores.texto }]}>{t.titulo}</Text>
                    <Text style={[styles.cartaoResumo, { color: cores.mudo }]}>{t.resumo}</Text>
                  </View>
                  <Text style={[styles.seta, { color: cores.mudo }]} importantForAccessibility="no">
                    {expandido ? '−' : '+'}
                  </Text>
                </TouchableOpacity>
                {expandido ? (
                  <View style={styles.passos}>
                    {t.passos.map((p, i) => (
                      <View key={i} style={styles.passo}>
                        <Text style={[styles.passoNumero, { color: cores.destaque }]}>{i + 1}.</Text>
                        <Text style={[styles.passoTexto, { color: cores.texto }]}>{p}</Text>
                      </View>
                    ))}
                  </View>
                ) : null}
              </View>
            );
          })
        )}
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
  busca: { minHeight: TAP_TARGET, borderWidth: 1, borderRadius: Radius.md, paddingHorizontal: Spacing.lg, fontSize: 15 },
  atalhos: { flexDirection: 'row', gap: Spacing.sm, marginVertical: Spacing.md },
  atalho: { flex: 1, minHeight: TAP_TARGET, borderRadius: Radius.md, alignItems: 'center', justifyContent: 'center', paddingHorizontal: Spacing.md },
  atalhoTexto: { fontSize: 14, fontWeight: '700' },
  esqueleto: { height: 64, borderRadius: Radius.md, marginBottom: Spacing.sm, opacity: 0.5 },
  vazio: { borderWidth: 1, borderRadius: Radius.lg, padding: Spacing.lg },
  vazioTitulo: { fontSize: 15, fontWeight: '700' },
  vazioTexto: { fontSize: 13, lineHeight: 18, marginTop: Spacing.xs },
  cartao: { borderWidth: 1, borderRadius: Radius.lg, marginBottom: Spacing.sm },
  cartaoTopo: { minHeight: TAP_TARGET + 12, flexDirection: 'row', alignItems: 'center', padding: Spacing.lg },
  cartaoTextos: { flex: 1 },
  cartaoTitulo: { fontSize: 15, fontWeight: '700' },
  cartaoResumo: { fontSize: 13, lineHeight: 18, marginTop: 2 },
  seta: { fontSize: 24, width: 32, textAlign: 'center' },
  passos: { paddingHorizontal: Spacing.lg, paddingBottom: Spacing.lg },
  passo: { flexDirection: 'row', marginTop: Spacing.sm },
  passoNumero: { width: 24, fontSize: 14, fontWeight: '700' },
  passoTexto: { flex: 1, fontSize: 14, lineHeight: 21 },
});
