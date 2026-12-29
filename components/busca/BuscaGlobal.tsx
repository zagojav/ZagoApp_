import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  Modal,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  StyleSheet,
} from 'react-native';
import { useRouter, type Href } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSharedActivities } from '@/hooks/useSharedActivities';
import { useItensMercado } from '@/hooks/useItensMercado';
import { usePets } from '@/hooks/usePets';
import { useReminders } from '@/hooks/useReminders';
import { usePersonalTasks } from '@/hooks/usePersonalTasks';
import { useDebounce } from '@/hooks/useDebounce';
import { AvisoErro } from '@/components/aviso-erro';
import { APP_MAX_WIDTH, Radius, Sheet, Spacing, TAP_TARGET } from '@/constants/design';
import { PERSON_PROFILES } from '@/constants/personProfiles';
import { coresDoPerfil } from '@/utils/coresOrientacao';
import { buscar, montarIndice, ROTULO_TIPO, type ItemBusca } from '@/lib/busca/busca';
import type { PersonId } from '@/types/database';

interface Props {
  personId: PersonId;
  aoFechar: () => void;
}

/**
 * Busca global: afazeres, compras do Mercado, pets (e suas anotações),
 * lembretes e tarefas do PRÓPRIO perfil. Lançamentos de Finanças entram
 * quando o módulo existir (ver constants/modulos.ts). Espera 300 ms depois
 * da última letra; Enter abre o primeiro resultado; Esc fecha.
 */
export function BuscaGlobal({ personId, aoFechar }: Props) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const cores = useMemo(() => coresDoPerfil(personId), [personId]);
  const [texto, setTexto] = useState('');
  const consulta = useDebounce(texto, 300);
  const [semMovimento, setSemMovimento] = useState(false);
  const entrada = useRef<TextInput>(null);

  const { activities, loading: l1, error: e1 } = useSharedActivities();
  const { itens, loading: l2, error: e2 } = useItensMercado();
  const { pets, loading: l3, error: e3 } = usePets();
  const { reminders, completed, loading: l4, error: e4 } = useReminders(personId);
  const { tasks, loading: l5, error: e5 } = usePersonalTasks(personId);
  const carregando = l1 || l2 || l3 || l4 || l5;
  const erro = e1 ?? e2 ?? e3 ?? e4 ?? e5;

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setSemMovimento).catch(() => setSemMovimento(false));
  }, []);

  const indice = useMemo(
    () =>
      montarIndice({
        afazeres: activities,
        itensCompras: itens,
        pets,
        lembretes: [...reminders, ...completed],
        tarefas: tasks,
        nomeDaPessoa: (id) => PERSON_PROFILES[id as PersonId]?.name ?? '',
        rotaInicio: '/(home)/inicio',
      }),
    [activities, itens, pets, reminders, completed, tasks]
  );
  const resultados = useMemo(() => buscar(indice, consulta), [indice, consulta]);
  const digitando = texto.trim() !== consulta.trim();

  const abrir = (r: ItemBusca) => {
    aoFechar();
    router.push(r.rota as Href);
  };

  return (
    <Modal transparent visible animationType={semMovimento ? 'none' : 'fade'} onRequestClose={aoFechar} statusBarTranslucent accessibilityViewIsModal>
      <View style={[styles.fundo, { backgroundColor: Sheet.scrim, paddingTop: insets.top + Spacing.lg, paddingBottom: insets.bottom + Spacing.lg }]}>
        <View style={[styles.folha, { backgroundColor: cores.cartao, borderColor: cores.linha }]} accessibilityLabel="Busca">
          <View style={styles.topo}>
            <TextInput
              ref={entrada}
              autoFocus
              value={texto}
              onChangeText={setTexto}
              placeholder="Procurar afazeres, compras, pets..."
              placeholderTextColor={cores.mudo}
              style={[styles.campo, { color: cores.texto, borderColor: cores.linha }]}
              accessibilityLabel="Procurar em tudo"
              returnKeyType="search"
              autoCorrect={false}
              onSubmitEditing={() => resultados[0] && abrir(resultados[0])}
            />
            <TouchableOpacity style={styles.fechar} onPress={aoFechar} accessibilityRole="button" accessibilityLabel="Fechar a busca">
              <Text style={[styles.fecharTexto, { color: cores.destaque }]}>Fechar</Text>
            </TouchableOpacity>
          </View>

          <AvisoErro erro={erro} titulo="Parte dos dados não carregou" corTexto={cores.texto} corFundo={cores.cartao} />

          <ScrollView keyboardShouldPersistTaps="handled" style={styles.lista}>
            {texto.trim() === '' ? (
              <Text style={[styles.dica, { color: cores.mudo }]}>
                Digite parte do nome. Não precisa de acento nem de maiúscula. Dica: no computador, Ctrl e K abrem esta busca.
              </Text>
            ) : carregando || digitando ? (
              <ActivityIndicator color={cores.destaque} style={styles.espera} accessibilityLabel="Procurando" />
            ) : resultados.length === 0 ? (
              <View>
                <Text style={[styles.vazioTitulo, { color: cores.texto }]}>Nada encontrado para &quot;{consulta.trim()}&quot;</Text>
                <Text style={[styles.dica, { color: cores.mudo }]}>
                  Tente outra palavra. Você também pode criar um afazer novo se não existir.
                </Text>
                <TouchableOpacity
                  style={[styles.acao, { backgroundColor: cores.botaoFundo }]}
                  onPress={() => {
                    aoFechar();
                    router.push('/(home)/afazeres' as Href);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel="Ir para Afazeres e criar um novo"
                >
                  <Text style={[styles.acaoTexto, { color: cores.botaoTexto }]}>Criar um afazer</Text>
                </TouchableOpacity>
              </View>
            ) : (
              resultados.map((r) => (
                <TouchableOpacity
                  key={`${r.tipo}:${r.id}`}
                  style={[styles.resultado, { borderBottomColor: cores.linha }]}
                  onPress={() => abrir(r)}
                  accessibilityRole="button"
                  accessibilityLabel={`${ROTULO_TIPO[r.tipo]}: ${r.titulo}. ${r.detalhe}`}
                >
                  <Text style={[styles.tipo, { color: cores.destaque }]}>{ROTULO_TIPO[r.tipo]}</Text>
                  <Text style={[styles.titulo, { color: cores.texto }]} numberOfLines={2}>
                    {r.titulo}
                  </Text>
                  {r.detalhe ? (
                    <Text style={[styles.detalhe, { color: cores.mudo }]} numberOfLines={1}>
                      {r.detalhe}
                    </Text>
                  ) : null}
                </TouchableOpacity>
              ))
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fundo: { flex: 1, alignItems: 'center', paddingHorizontal: Spacing.lg },
  folha: { width: '100%', maxWidth: APP_MAX_WIDTH, maxHeight: '100%', borderRadius: Radius.xl, borderWidth: 1, padding: Spacing.lg },
  topo: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  campo: { flex: 1, minHeight: TAP_TARGET, borderWidth: 1, borderRadius: Radius.md, paddingHorizontal: Spacing.md, fontSize: 15 },
  fechar: { minHeight: TAP_TARGET, minWidth: TAP_TARGET, justifyContent: 'center', alignItems: 'center' },
  fecharTexto: { fontSize: 13, fontWeight: '700' },
  lista: { marginTop: Spacing.md, flexGrow: 0 },
  dica: { fontSize: 13, lineHeight: 19, marginTop: Spacing.xs },
  espera: { marginVertical: Spacing.lg },
  vazioTitulo: { fontSize: 15, fontWeight: '700' },
  acao: { minHeight: TAP_TARGET, borderRadius: Radius.md, alignItems: 'center', justifyContent: 'center', marginTop: Spacing.md },
  acaoTexto: { fontSize: 14, fontWeight: '700' },
  resultado: { minHeight: TAP_TARGET + 8, justifyContent: 'center', paddingVertical: Spacing.sm, borderBottomWidth: StyleSheet.hairlineWidth },
  tipo: { fontSize: 11, fontWeight: '700', letterSpacing: 0.3 },
  titulo: { fontSize: 15, fontWeight: '600', marginTop: 1 },
  detalhe: { fontSize: 12, marginTop: 2 },
});
