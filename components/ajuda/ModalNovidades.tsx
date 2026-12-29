import { useEffect, useMemo, useState } from 'react';
import { AccessibilityInfo, Modal, ScrollView, Text, TouchableOpacity, View, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useHidratado } from '@/hooks/useHidratado';
import { useValorSalvo } from '@/hooks/useValorSalvo';
import { NOVIDADES, VERSAO_NOVIDADES } from '@/constants/novidades';
import { APP_MAX_WIDTH, Radius, Sheet, Spacing, TAP_TARGET } from '@/constants/design';
import { coresDoPerfil } from '@/utils/coresOrientacao';
import { chaveNovidades, deveMostrarNovidades } from '@/lib/orientacao/orientacao';
import type { PersonId } from '@/types/database';

interface Props {
  personId: PersonId;
  /** Avisa a Home se o modal está aberto (o tour espera ele fechar). */
  aoMudarAberto?: (aberto: boolean) => void;
}

/** "O que há de novo": aparece uma vez por perfil a cada versão. */
export function ModalNovidades({ personId, aoMudarAberto }: Props) {
  const hidratado = useHidratado();
  const cores = useMemo(() => coresDoPerfil(personId), [personId]);
  const { valor: vista, pronto, definir } = useValorSalvo<string>(chaveNovidades(personId));
  const [fechado, setFechado] = useState(false);
  const [semMovimento, setSemMovimento] = useState(false);
  const insets = useSafeAreaInsets();

  const aberto = hidratado && pronto && !fechado && deveMostrarNovidades(vista, VERSAO_NOVIDADES);

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setSemMovimento).catch(() => setSemMovimento(false));
  }, []);
  useEffect(() => {
    // Enquanto não leu o armazenamento, o tour também espera (evita os dois juntos).
    aoMudarAberto?.(!pronto || aberto);
  }, [aberto, pronto, aoMudarAberto]);

  if (!aberto) return null;

  const fechar = () => {
    definir(VERSAO_NOVIDADES);
    setFechado(true);
  };

  return (
    <Modal transparent visible animationType={semMovimento ? 'none' : 'fade'} onRequestClose={fechar} statusBarTranslucent accessibilityViewIsModal>
      <View style={[styles.fundo, { backgroundColor: Sheet.scrim, paddingTop: insets.top + Spacing.lg, paddingBottom: insets.bottom + Spacing.lg }]}>
        <View style={[styles.folha, { backgroundColor: cores.cartao, borderColor: cores.linha }]} accessibilityLabel="O que há de novo">
          <Text style={[styles.titulo, { color: cores.texto }]} accessibilityRole="header">
            O que há de novo
          </Text>
          <ScrollView style={styles.lista}>
            {NOVIDADES.map((n) => (
              <View key={n.titulo} style={styles.item}>
                <Text style={[styles.itemTitulo, { color: cores.texto }]}>{n.titulo}</Text>
                <Text style={[styles.itemTexto, { color: cores.mudo }]}>{n.texto}</Text>
              </View>
            ))}
          </ScrollView>
          <TouchableOpacity
            style={[styles.botao, { backgroundColor: cores.botaoFundo }]}
            onPress={fechar}
            accessibilityRole="button"
            accessibilityLabel="Entendi, fechar as novidades"
          >
            <Text style={[styles.botaoTexto, { color: cores.botaoTexto }]}>Entendi</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fundo: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: Spacing.lg },
  folha: { width: '100%', maxWidth: APP_MAX_WIDTH, maxHeight: '90%', borderRadius: Radius.xl, borderWidth: 1, padding: Spacing.xl },
  titulo: { fontSize: 20, fontWeight: '700', marginBottom: Spacing.md },
  lista: { flexGrow: 0 },
  item: { marginBottom: Spacing.lg },
  itemTitulo: { fontSize: 15, fontWeight: '700' },
  itemTexto: { fontSize: 14, lineHeight: 20, marginTop: 2 },
  botao: { minHeight: TAP_TARGET, borderRadius: Radius.md, alignItems: 'center', justifyContent: 'center', marginTop: Spacing.sm },
  botaoTexto: { fontSize: 15, fontWeight: '700' },
});
