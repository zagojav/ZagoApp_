import { useEffect, useMemo, useState } from 'react';
import { AccessibilityInfo, Modal, Platform, Text, TouchableOpacity, View, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useActiveProfile } from '@/hooks/useActiveProfile';
import { useHidratado } from '@/hooks/useHidratado';
import { useValorSalvo } from '@/hooks/useValorSalvo';
import { TOURS } from '@/constants/tours';
import { APP_MAX_WIDTH, Radius, Sheet, Spacing, TAP_TARGET } from '@/constants/design';
import { coresDoPerfil } from '@/utils/coresOrientacao';
import { pularTourNaSessao, silenciarTour, tourPuladoNaSessao } from '@/utils/orientacao';
import { chaveTour, type SecaoTour } from '@/lib/orientacao/orientacao';

interface Props {
  secao: SecaoTour;
  /** Segura o tour (ex: enquanto o modal de novidades está aberto). */
  pausado?: boolean;
}

/**
 * Tour curto (2 a 3 dicas em balão) na primeira vez de cada seção.
 * "Pular" fecha só por agora; "Não mostrar de novo" guarda no aparelho, por
 * perfil. Dá para rever tudo na Central de Ajuda.
 */
export function TourGuiado({ secao, pausado = false }: Props) {
  const { activeProfileId } = useActiveProfile();
  const hidratado = useHidratado();
  const chave = activeProfileId ? chaveTour(activeProfileId, secao) : null;
  const { valor: jaVisto, pronto } = useValorSalvo<boolean>(chave);
  const [passo, setPasso] = useState(0);
  const [fechado, setFechado] = useState(false);
  const [semMovimento, setSemMovimento] = useState(false);
  const insets = useSafeAreaInsets();

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setSemMovimento).catch(() => setSemMovimento(false));
  }, []);

  const cores = useMemo(() => (activeProfileId ? coresDoPerfil(activeProfileId) : null), [activeProfileId]);
  const tour = TOURS[secao];

  if (!activeProfileId || !cores || !hidratado || !pronto || pausado || fechado) return null;
  if (jaVisto || tourPuladoNaSessao(activeProfileId, secao)) return null;

  const ultimo = passo >= tour.passos.length - 1;
  const atual = tour.passos[passo];

  const pular = () => {
    pularTourNaSessao(activeProfileId, secao);
    setFechado(true);
  };
  const naoMostrarMais = () => {
    silenciarTour(activeProfileId, secao);
    setFechado(true);
  };
  const avancar = () => {
    if (ultimo) naoMostrarMais(); // terminou o tour: não precisa repetir
    else setPasso(passo + 1);
  };

  return (
    <Modal
      transparent
      visible
      animationType={semMovimento ? 'none' : 'fade'}
      onRequestClose={pular}
      statusBarTranslucent
      accessibilityViewIsModal
    >
      <View style={[styles.fundo, { backgroundColor: Sheet.scrim }]}>
        <View
          style={[styles.balao, { backgroundColor: cores.cartao, borderColor: cores.linha, marginBottom: Math.max(insets.bottom, Spacing.lg) + Spacing.sm }]}
          accessibilityRole="alert"
          accessibilityLabel={`Dica ${passo + 1} de ${tour.passos.length}: ${atual.titulo}`}
        >
          <Text style={[styles.contador, { color: cores.mudo }]}>
            {tour.nome} · dica {passo + 1} de {tour.passos.length}
          </Text>
          <Text style={[styles.titulo, { color: cores.texto }]} accessibilityRole="header">
            {atual.titulo}
          </Text>
          <Text style={[styles.texto, { color: cores.texto }]}>{atual.texto}</Text>

          <TouchableOpacity
            style={[styles.principal, { backgroundColor: cores.botaoFundo }]}
            onPress={avancar}
            accessibilityRole="button"
            accessibilityLabel={ultimo ? 'Entendi, fechar o tour' : 'Próxima dica'}
            // Foco inicial no botão principal (teclado na web).
            {...(Platform.OS === 'web' ? ({ autoFocus: true } as object) : {})}
          >
            <Text style={[styles.principalTexto, { color: cores.botaoTexto }]}>{ultimo ? 'Entendi' : 'Próxima'}</Text>
          </TouchableOpacity>

          <View style={styles.rodape}>
            <TouchableOpacity style={styles.link} onPress={pular} accessibilityRole="button" accessibilityLabel="Pular o tour por agora">
              <Text style={[styles.linkTexto, { color: cores.destaque }]}>Pular</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.link} onPress={naoMostrarMais} accessibilityRole="button" accessibilityLabel="Não mostrar este tour de novo">
              <Text style={[styles.linkTexto, { color: cores.destaque }]}>Não mostrar de novo</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fundo: { flex: 1, justifyContent: 'flex-end', alignItems: 'center', paddingHorizontal: Spacing.lg },
  balao: { width: '100%', maxWidth: APP_MAX_WIDTH, borderRadius: Radius.xl, borderWidth: 1, padding: Spacing.xl },
  contador: { fontSize: 12, fontWeight: '600' },
  titulo: { fontSize: 18, fontWeight: '700', marginTop: Spacing.xs },
  texto: { fontSize: 15, lineHeight: 22, marginTop: Spacing.sm },
  principal: { minHeight: TAP_TARGET, borderRadius: Radius.md, alignItems: 'center', justifyContent: 'center', marginTop: Spacing.lg },
  principalTexto: { fontSize: 15, fontWeight: '700' },
  rodape: { flexDirection: 'row', justifyContent: 'space-between', marginTop: Spacing.xs },
  link: { minHeight: TAP_TARGET, justifyContent: 'center', paddingHorizontal: Spacing.sm },
  linkTexto: { fontSize: 13, fontWeight: '700', textDecorationLine: 'underline' },
});
