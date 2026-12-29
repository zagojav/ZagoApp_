import { memo, useCallback, useEffect, useRef } from 'react';
import { BackHandler, Platform, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useActiveProfile } from '@/hooks/useActiveProfile';
import { Spacing } from '@/constants/design';

const ROTA_SELECAO = '/(auth)/profile-select';

interface BotaoTrocarPerfilProps {
  /** Cor do texto e da seta. Vem da paleta do perfil (use `theme.onPage`,
   *  que é a cor de maior contraste sobre o fundo em todos os perfis). */
  cor: string;
  /** Chamado antes de sair: a tela limpa dígitos e mensagem de erro. */
  aoVoltar?: () => void;
  /** Trava o botão enquanto o PIN está sendo gravado. */
  desabilitado?: boolean;
}

/**
 * Botão único de "Trocar perfil" das telas de PIN (digitar e criar).
 *
 * Voltar NÃO apaga a sessão anônima nem o PIN salvo: só limpa o que foi
 * digitado, a mensagem de erro e o perfil ativo.
 *
 * Navegação sem loop:
 *  • veio da seleção (caso normal): desempilha, igual ao gesto do iOS,
 *    ao voltar do Android e ao histórico do navegador;
 *  • abriu a tela direto por link (não há nada atrás): troca pela seleção.
 */
function BotaoTrocarPerfilBase({ cor, aoVoltar, desabilitado }: BotaoTrocarPerfilProps) {
  const insets = useSafeAreaInsets();
  const { clearActiveProfile } = useActiveProfile();
  const saindoRef = useRef(false);

  const irParaSelecao = useCallback(() => {
    if (saindoRef.current) return; // trava toque duplo
    saindoRef.current = true;
    aoVoltar?.();
    // Sem await: limpar o perfil ativo é local e não pode segurar a navegação.
    clearActiveProfile().catch(() => {});
    if (router.canDismiss()) {
      router.back();
    } else {
      router.replace(ROTA_SELECAO);
    }
  }, [aoVoltar, clearActiveProfile]);

  // Botão voltar do Android quando a tela foi aberta direto (sem histórico):
  // sem isto ele fecharia o app em vez de ir para a seleção.
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const assinatura = BackHandler.addEventListener('hardwareBackPress', () => {
      if (router.canDismiss()) return false; // deixa o Stack desempilhar normalmente
      irParaSelecao();
      return true;
    });
    return () => assinatura.remove();
  }, [irParaSelecao]);

  return (
    <TouchableOpacity
      style={[styles.botao, { top: insets.top + Spacing.sm, left: insets.left + Spacing.md }]}
      onPress={irParaSelecao}
      disabled={desabilitado}
      activeOpacity={0.6}
      accessibilityRole="button"
      accessibilityLabel="Voltar para a seleção de perfil"
      accessibilityState={{ disabled: !!desabilitado }}
      hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
    >
      <MaterialIcons name="arrow-back" size={22} color={cor} />
      <Text style={[styles.texto, { color: cor }]}>Trocar perfil</Text>
    </TouchableOpacity>
  );
}

export const BotaoTrocarPerfil = memo(BotaoTrocarPerfilBase);

const styles = StyleSheet.create({
  botao: {
    position: 'absolute',
    zIndex: 10,
    minHeight: 44,
    minWidth: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    paddingHorizontal: Spacing.sm,
  },
  texto: { fontSize: 15, fontWeight: '600' },
});
