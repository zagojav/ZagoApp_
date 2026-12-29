// Planilha: Data, Descrição, Categoria, Conta e Valor. A primeira coluna fica
// parada enquanto as outras rolam para o lado; o total fica fixo embaixo.
// Truque: duas listas lado a lado, com a rolagem vertical sincronizada
// (todas as linhas têm a mesma altura, então ficam alinhadas).
import { useMemo, useRef, useState, type ReactNode } from 'react';
import { FlatList, Pressable, ScrollView, Text, View, useWindowDimensions, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { Spacing } from '@/constants/design';
import { useFinancas } from '@/context/FinancasContext';
import { formatarDiaMes } from '@/lib/financas/datas';
import { formatarBRL } from '@/lib/financas/dinheiro';
import { transacoesParaCSV } from '@/lib/financas/exportar';
import { ordenarPlanilha, totaisDoExtrato, type ColunaPlanilha } from '@/lib/financas/extrato';
import type { Transacao } from '@/lib/financas/tipos';
import { entregarArquivo } from '@/services/financas/arquivo';
import { Botao, EstadoVazio, Texto } from './ui';
import { useUi } from './uiContexto';

const ALTURA_LINHA = 46;
const LARGURA_DATA = 78;
const COLUNAS: { id: Exclude<ColunaPlanilha, 'data'>; rotulo: string; largura: number; direita?: boolean }[] = [
  { id: 'descricao', rotulo: 'Descrição', largura: 170 },
  { id: 'categoria', rotulo: 'Categoria', largura: 130 },
  { id: 'conta', rotulo: 'Conta', largura: 110 },
  { id: 'valor', rotulo: 'Valor', largura: 120, direita: true },
];
const LARGURA_DIREITA = COLUNAS.reduce((s, c) => s + c.largura, 0);

export function PlanilhaTela({ cabecalho }: { cabecalho: ReactNode }) {
  const f = useFinancas();
  const { tema, tk, visiveis, categorias, contas, extrato } = f;
  const { abrirLancar, mostrarAviso } = useUi();
  const { height } = useWindowDimensions();
  const [coluna, setColuna] = useState<ColunaPlanilha>('data');
  const [direcao, setDirecao] = useState<'asc' | 'desc'>('desc');
  const [exportando, setExportando] = useState(false);
  const esquerda = useRef<FlatList<Transacao>>(null);

  const linhas = useMemo(() => ordenarPlanilha(visiveis, coluna, direcao, categorias, contas), [visiveis, coluna, direcao, categorias, contas]);
  const total = useMemo(() => totaisDoExtrato(linhas), [linhas]);
  const catNome = (t: Transacao) => categorias.find((c) => c.id === t.categoriaId)?.nome ?? (t.tipo === 'transferencia' ? 'Transferência' : '');
  const contaNome = (t: Transacao) => contas.find((c) => c.id === t.contaId)?.nome ?? '';

  const ordenarPor = (c: ColunaPlanilha) => {
    if (c === coluna) setDirecao((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setColuna(c);
      setDirecao(c === 'valor' || c === 'data' ? 'desc' : 'asc');
    }
  };

  const aoRolar = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    esquerda.current?.scrollToOffset({ offset: e.nativeEvent.contentOffset.y, animated: false });
  };

  const cabecalhoCelula = (id: ColunaPlanilha, rotulo: string, largura: number, direita?: boolean) => {
    const ativa = coluna === id;
    return (
      <Pressable
        key={id}
        onPress={() => ordenarPor(id)}
        accessibilityRole="button"
        accessibilityLabel={`Ordenar por ${rotulo}${ativa ? (direcao === 'asc' ? ', crescente' : ', decrescente') : ''}`}
        accessibilityState={{ selected: ativa }}
        style={{ width: largura, height: 44, paddingHorizontal: 8, justifyContent: 'center', alignItems: direita ? 'flex-end' : 'flex-start', backgroundColor: tema.cardSunken, borderBottomWidth: 2, borderBottomColor: tema.line }}
      >
        <Text style={{ color: tema.text, fontSize: 13, fontWeight: '800' }} numberOfLines={1}>
          {rotulo}
          {ativa ? (direcao === 'asc' ? ' ▲' : ' ▼') : ''}
        </Text>
      </Pressable>
    );
  };

  const fundo = (i: number) => (i % 2 === 0 ? tema.card : tema.cardSunken);

  async function exportar() {
    setExportando(true);
    try {
      await entregarArquivo('lancamentos.csv', transacoesParaCSV(linhas, categorias, contas), 'text/csv');
    } catch (e) {
      mostrarAviso({ texto: e instanceof Error ? e.message : 'Não foi possível exportar.', tom: 'erro' });
    }
    setExportando(false);
  }

  const alturaTabela = Math.max(340, height - 300);

  return (
    <ScrollView nestedScrollEnabled keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 140 }}>
      {cabecalho}
      {linhas.length === 0 ? (
        <EstadoVazio emoji="📊" titulo="A planilha está vazia" texto="Lance gastos e ganhos para vê-los em colunas, com total no fim." acao={{ rotulo: 'Lançar agora', onPress: () => abrirLancar() }} />
      ) : (
        <View style={{ paddingHorizontal: Spacing.lg, gap: Spacing.sm }}>
          <View accessibilityLabel="Planilha de lançamentos" style={{ height: alturaTabela, flexDirection: 'row', borderWidth: 1, borderColor: tema.line, borderRadius: 12, overflow: 'hidden' }}>
            {/* Primeira coluna: fixa */}
            <View style={{ width: LARGURA_DATA, borderRightWidth: 2, borderRightColor: tema.line }}>
              {cabecalhoCelula('data', 'Data', LARGURA_DATA)}
              <FlatList
                ref={esquerda}
                data={linhas}
                keyExtractor={(t) => `d:${t.id}`}
                scrollEnabled={false}
                getItemLayout={(_, i) => ({ length: ALTURA_LINHA, offset: ALTURA_LINHA * i, index: i })}
                renderItem={({ item, index }) => (
                  <Pressable onPress={() => abrirLancar({ editando: item })} accessibilityRole="button" accessibilityLabel={`Lançamento de ${formatarDiaMes(item.data)}, ${item.descricao || catNome(item)}. Toque para editar.`} style={{ height: ALTURA_LINHA, justifyContent: 'center', paddingHorizontal: 8, backgroundColor: fundo(index) }}>
                    <Text style={{ color: tema.text, fontSize: 13, fontWeight: '700' }}>{formatarDiaMes(item.data)}</Text>
                  </Pressable>
                )}
                initialNumToRender={20}
                windowSize={9}
              />
              <View style={{ height: 46, justifyContent: 'center', paddingHorizontal: 8, backgroundColor: tema.cardSunken, borderTopWidth: 2, borderTopColor: tema.line }}>
                <Text style={{ color: tema.text, fontSize: 13, fontWeight: '800' }}>Total</Text>
              </View>
            </View>

            {/* Demais colunas: rolam para o lado */}
            <ScrollView horizontal nestedScrollEnabled showsHorizontalScrollIndicator style={{ flex: 1 }}>
              <View style={{ width: LARGURA_DIREITA }}>
                <View style={{ flexDirection: 'row' }}>{COLUNAS.map((c) => cabecalhoCelula(c.id, c.rotulo, c.largura, c.direita))}</View>
                <FlatList
                  data={linhas}
                  keyExtractor={(t) => `l:${t.id}`}
                  onScroll={aoRolar}
                  scrollEventThrottle={16}
                  nestedScrollEnabled
                  getItemLayout={(_, i) => ({ length: ALTURA_LINHA, offset: ALTURA_LINHA * i, index: i })}
                  renderItem={({ item, index }) => (
                    <Pressable onPress={() => abrirLancar({ editando: item })} accessibilityRole="button" accessibilityLabel={`${item.descricao || catNome(item)}, ${formatarBRL(item.valorCentavos)}. Toque para editar.`} style={{ height: ALTURA_LINHA, flexDirection: 'row', alignItems: 'center', backgroundColor: fundo(index) }}>
                      <Text numberOfLines={1} style={{ width: COLUNAS[0].largura, paddingHorizontal: 8, color: tema.text, fontSize: 14 }}>
                        {item.descricao}
                        {!item.pago ? ' ⏰' : ''}
                      </Text>
                      <Text numberOfLines={1} style={{ width: COLUNAS[1].largura, paddingHorizontal: 8, color: tema.text, fontSize: 14 }}>
                        {catNome(item)}
                      </Text>
                      <Text numberOfLines={1} style={{ width: COLUNAS[2].largura, paddingHorizontal: 8, color: tema.text, fontSize: 14 }}>
                        {contaNome(item)}
                      </Text>
                      <Text
                        style={{ width: COLUNAS[3].largura, paddingHorizontal: 8, textAlign: 'right', fontSize: 14, fontWeight: '700', color: item.tipo === 'receita' ? tk.receita : item.tipo === 'despesa' ? tk.despesa : tema.text }}
                      >
                        {f.oculto ? 'R$ ••••' : item.tipo === 'transferencia' ? formatarBRL(item.valorCentavos) : `${item.tipo === 'receita' ? '▲ +' : '▼ −'}${formatarBRL(item.valorCentavos)}`}
                      </Text>
                    </Pressable>
                  )}
                  initialNumToRender={20}
                  windowSize={9}
                  onEndReached={f.carregarMais}
                  onEndReachedThreshold={0.5}
                />
                <View style={{ height: 46, flexDirection: 'row', alignItems: 'center', backgroundColor: tema.cardSunken, borderTopWidth: 2, borderTopColor: tema.line }}>
                  <Text style={{ width: LARGURA_DIREITA - COLUNAS[3].largura, paddingHorizontal: 8, color: tk.suave, fontSize: 12 }}>
                    {total.quantidade} {total.quantidade === 1 ? 'lançamento' : 'lançamentos'}
                    {!extrato.fim ? ' (há mais para carregar)' : ''}
                  </Text>
                  <Text
                    accessibilityLabel={`Total ${formatarBRL(total.saldo)}`}
                    style={{ width: COLUNAS[3].largura, paddingHorizontal: 8, textAlign: 'right', fontSize: 14, fontWeight: '800', color: total.saldo >= 0 ? tk.receita : tk.despesa }}
                  >
                    {f.oculto ? 'R$ ••••' : `${total.saldo >= 0 ? '▲ ' : '▼ '}${formatarBRL(total.saldo)}`}
                  </Text>
                </View>
              </View>
            </ScrollView>
          </View>
          <Texto v="pequeno" cor="suave">
            Toque no título da coluna para ordenar. Arraste para o lado para ver as demais colunas. Total = entrou menos saiu.
          </Texto>
          <Botao titulo="Exportar planilha (CSV)" tipo="secundario" onPress={exportar} carregando={exportando} />
        </View>
      )}
    </ScrollView>
  );
}

