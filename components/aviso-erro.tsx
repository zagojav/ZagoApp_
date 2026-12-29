import { View, Text, StyleSheet } from 'react-native';
import { Radius, Spacing } from '@/constants/design';
import type { ErroAmigavel } from '@/utils/erros';

interface AvisoErroProps {
  erro: ErroAmigavel | null;
  /** Título curto (ex: "Não foi possível carregar as tarefas"). */
  titulo: string;
  /** Cores vindas da paleta da tela: texto e fundo do cartão onde aparece. */
  corTexto: string;
  corFundo: string;
}

/**
 * Aviso de erro dentro da tela (leitura que falhou). Mensagem amigável por
 * tipo de erro e o código técnico em letra pequena, para o Zago conseguir
 * investigar sem a família precisar abrir o console.
 */
export function AvisoErro({ erro, titulo, corTexto, corFundo }: AvisoErroProps) {
  if (!erro) return null;
  return (
    <View style={[styles.caixa, { backgroundColor: corFundo }]} accessibilityRole="alert" accessibilityLiveRegion="polite">
      <Text style={[styles.titulo, { color: corTexto }]}>{titulo}</Text>
      <Text style={[styles.mensagem, { color: corTexto }]}>{erro.mensagem}</Text>
      <Text style={[styles.codigo, { color: corTexto }]}>código: {erro.codigo}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  caixa: { borderRadius: Radius.md, padding: Spacing.lg, marginBottom: Spacing.md },
  titulo: { fontSize: 14, fontWeight: '700', marginBottom: Spacing.xs },
  mensagem: { fontSize: 13, lineHeight: 18 },
  codigo: { fontSize: 11, marginTop: Spacing.sm },
});
