import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Spacing, TAP_TARGET } from '@/constants/design';
import { contasDoDia, type ContaAVencer } from '@/lib/hoje/hoje';
import type { DataBR } from '@/lib/hoje/data';
import type { CoresOrientacao } from '@/utils/coresOrientacao';

interface Props {
  /** Contas pendentes. Vem do módulo Finanças; sem módulo, não passa nada. */
  contas?: ContaAVencer[];
  hoje: DataBR;
  cores: CoresOrientacao;
  aoAbrir: (conta: ContaAVencer) => void;
}

const real = (centavos: number) => `R$ ${(centavos / 100).toFixed(2).replace('.', ',')}`;

/**
 * Espaço "Contas a vencer" do painel Hoje. Recebe a lista por propriedade e
 * não busca nada sozinho: sem contas (ou sem módulo Finanças) não desenha
 * nada, para o painel não mostrar um bloco vazio que não ensina nada.
 */
export function ContasAVencer({ contas, hoje, cores, aoAbrir }: Props) {
  const lista = contasDoDia(contas ?? [], hoje);
  if (lista.length === 0) return null;
  return (
    <View>
      <Text style={[styles.titulo, { color: cores.mudo }]} accessibilityRole="header">
        Contas a vencer
      </Text>
      {lista.slice(0, 3).map((c) => (
        <TouchableOpacity
          key={c.id}
          style={styles.linha}
          onPress={() => aoAbrir(c)}
          accessibilityRole="button"
          accessibilityLabel={`${c.descricao}, ${real(c.valorCentavos)}, ${c.atrasada ? 'atrasada' : 'vence hoje'}`}
        >
          <Text style={[styles.texto, { color: cores.texto }]} numberOfLines={1}>
            {c.descricao}
          </Text>
          <Text style={[styles.valor, { color: c.atrasada ? cores.destaque : cores.mudo }]}>
            {real(c.valorCentavos)} · {c.atrasada ? 'atrasada' : 'hoje'}
          </Text>
        </TouchableOpacity>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  titulo: { fontSize: 12, fontWeight: '700', letterSpacing: 0.3, marginTop: Spacing.md, marginBottom: Spacing.xs },
  linha: { minHeight: TAP_TARGET, justifyContent: 'center' },
  texto: { fontSize: 14, fontWeight: '600' },
  valor: { fontSize: 12, marginTop: 2 },
});
