import { useState } from 'react';
import { Text, TouchableOpacity, View, StyleSheet, type StyleProp, type TextStyle } from 'react-native';
import { TERMOS } from '@/constants/ajuda';
import { Radius, Spacing } from '@/constants/design';

interface Props {
  /** O texto que aparece na tela (ex: "PIN"). */
  texto: string;
  /** Chave em TERMOS (constants/ajuda.ts) ou a explicação escrita direto. */
  termo: keyof typeof TERMOS | (string & {});
  corTexto: string;
  /** Fundo da explicação: precisa dar contraste com `corTexto`. */
  corFundo: string;
  estiloTexto?: StyleProp<TextStyle>;
}

/**
 * Termo técnico com um "?" ao lado. Tocando, abre a explicação de 2 linhas
 * logo abaixo (sem sair da tela). O botão tem 44 px de alvo e avisa o leitor
 * de tela se está aberto ou fechado.
 */
export function TermoComAjuda({ texto, termo, corTexto, corFundo, estiloTexto }: Props) {
  const [aberto, setAberto] = useState(false);
  const explicacao = TERMOS[termo] ?? termo;
  return (
    <View>
      <View style={styles.linha}>
        <Text style={[estiloTexto, { color: corTexto }]}>{texto}</Text>
        <TouchableOpacity
          onPress={() => setAberto((v) => !v)}
          style={styles.alvo}
          accessibilityRole="button"
          accessibilityLabel={`O que é ${texto}?`}
          accessibilityState={{ expanded: aberto }}
        >
          <View style={[styles.bolinha, { borderColor: corTexto }]}>
            <Text style={[styles.interrogacao, { color: corTexto }]}>?</Text>
          </View>
        </TouchableOpacity>
      </View>
      {aberto ? (
        <View style={[styles.explicacao, { backgroundColor: corFundo }]} accessibilityLiveRegion="polite">
          <Text style={[styles.explicacaoTexto, { color: corTexto }]}>{explicacao}</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  linha: { flexDirection: 'row', alignItems: 'center' },
  alvo: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  bolinha: { width: 20, height: 20, borderRadius: 10, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  interrogacao: { fontSize: 12, fontWeight: '800', lineHeight: 15 },
  explicacao: { borderRadius: Radius.sm, paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm, marginBottom: Spacing.sm },
  explicacaoTexto: { fontSize: 13, lineHeight: 18 },
});
