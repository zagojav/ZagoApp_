// Lançamentos: extrato agrupado por dia (virtualizado, paginado de 30 em 30)
// ou planilha, com busca (300 ms), filtros e totais do filtro.
import { memo, useEffect, useMemo, useState } from 'react';
import { FlatList, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { Radius, Spacing, TAP_TARGET } from '@/constants/design';
import { useFinancas } from '@/context/FinancasContext';
import { rotuloDoDia } from '@/lib/financas/datas';
import { formatarBRL } from '@/lib/financas/dinheiro';
import { formatarErroFin } from '@/lib/financas/erros';
import { agruparPorDia, FILTROS_VAZIOS, haFiltros, totaisDoExtrato, type FiltrosExtrato, type ItemExtrato } from '@/lib/financas/extrato';
import type { Categoria, Conta, Transacao } from '@/lib/financas/tipos';
import { Ajuda, Botao, Cartao, Chip, EstadoVazio, Folha, Segmentado, Selo, SkeletonLista, Texto, Valor } from './ui';
import { PlanilhaTela } from './PlanilhaTela';
import { SeletorMes } from './SeletorMes';
import { useUi } from './uiContexto';

const LinhaLancamento = memo(function LinhaLancamento({ t, categoria, conta, aoTocar }: { t: Transacao; categoria?: Categoria; conta?: Conta; aoTocar: (t: Transacao) => void }) {
  const { tema, tk } = useFinancas();
  const titulo = t.descricao || (t.tipo === 'transferencia' ? 'Transferência' : (categoria?.nome ?? 'Sem categoria'));
  const detalhes = [categoria && t.descricao ? categoria.nome : null, conta?.nome, t.parcelaNumero ? `${t.parcelaNumero}/${t.parcelaTotal}` : null].filter(Boolean).join(' · ');
  const tipoValor = t.tipo === 'receita' ? 'receita' : t.tipo === 'despesa' ? 'despesa' : 'neutro';
  return (
    <Pressable
      onPress={() => aoTocar(t)}
      accessibilityRole="button"
      accessibilityLabel={`${t.tipo === 'receita' ? 'Receita' : t.tipo === 'despesa' ? 'Despesa' : 'Transferência'} ${titulo}, ${formatarBRL(t.valorCentavos)}${t.pago ? '' : ', em aberto'}. Toque para editar.`}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', minHeight: 60, paddingHorizontal: Spacing.lg, gap: Spacing.md, backgroundColor: pressed ? tema.cardSunken : tema.card, borderBottomWidth: 1, borderBottomColor: tema.line })}
    >
      <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: tema.cardSunken, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ fontSize: 20 }}>{t.tipo === 'transferencia' ? '⇄' : (categoria?.icone ?? '📦')}</Text>
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text numberOfLines={1} style={{ color: tema.text, fontSize: 15, fontWeight: '600' }}>
          {titulo}
        </Text>
        <Text numberOfLines={1} style={{ color: tk.suave, fontSize: 12 }}>
          {detalhes}
        </Text>
        {!t.pago ? <Selo texto={t.tipo === 'receita' ? 'A receber' : 'A pagar'} tom="aviso" simbolo="⏰" /> : null}
      </View>
      {t.tipo === 'transferencia' ? (
        <Text style={{ color: tema.text, fontSize: 15, fontWeight: '700' }}>{formatarBRL(t.valorCentavos)}</Text>
      ) : (
        <Valor centavos={t.valorCentavos} tipo={tipoValor} v="corpo" estilo={{ fontWeight: '700' }} />
      )}
    </Pressable>
  );
});

export function LancamentosTela() {
  const f = useFinancas();
  const { tema, tk, filtros, setFiltros, extrato, visiveis, categorias, contas, hoje } = f;
  const { abrirLancar } = useUi();
  const [modo, setModo] = useState<'lista' | 'planilha'>('lista');
  const [busca, setBusca] = useState(filtros.busca);
  const [painel, setPainel] = useState(false);
  const [escolha, setEscolha] = useState<null | 'categoria' | 'conta'>(null);

  // Busca com espera de 300 ms: não consulta a cada letra.
  useEffect(() => {
    const t = setTimeout(() => {
      if (busca !== filtros.busca) setFiltros({ ...filtros, busca });
    }, 300);
    return () => clearTimeout(t);
  }, [busca, filtros, setFiltros]);

  const itens = useMemo(() => agruparPorDia(visiveis), [visiveis]);
  const totais = useMemo(() => totaisDoExtrato(visiveis), [visiveis]);
  const catPorId = useMemo(() => new Map(categorias.map((c) => [c.id, c])), [categorias]);
  const contaPorId = useMemo(() => new Map(contas.map((c) => [c.id, c])), [contas]);
  const nFiltros = [filtros.tipo, filtros.categoriaId, filtros.contaId, filtros.situacao !== 'todas' ? 1 : null].filter(Boolean).length;

  const aplicar = (parcial: Partial<FiltrosExtrato>) => setFiltros({ ...filtros, ...parcial });
  const limpar = () => {
    setBusca('');
    setFiltros(FILTROS_VAZIOS);
  };

  const cabecalho = (
    <View style={{ padding: Spacing.lg, gap: Spacing.sm }}>
      <SeletorMes />
      <Segmentado
        rotulo="Forma de ver os lançamentos"
        valor={modo}
        onChange={setModo}
        opcoes={[
          { id: 'lista', rotulo: 'Lista' },
          { id: 'planilha', rotulo: 'Planilha' },
        ]}
      />
      <View style={{ flexDirection: 'row', gap: Spacing.sm, alignItems: 'center' }}>
        <TextInput
          value={busca}
          onChangeText={setBusca}
          placeholder="Buscar por descrição, categoria ou valor"
          placeholderTextColor={tk.suave}
          accessibilityLabel="Buscar lançamentos"
          returnKeyType="search"
          style={{ flex: 1, minHeight: TAP_TARGET + 2, borderRadius: Radius.md, borderWidth: 1.5, borderColor: tema.line, backgroundColor: tema.card, color: tema.text, paddingHorizontal: Spacing.md, fontSize: 15 }}
        />
        <Pressable
          onPress={() => setPainel((p) => !p)}
          accessibilityRole="button"
          accessibilityLabel={`Filtros${nFiltros ? `, ${nFiltros} ativos` : ''}`}
          accessibilityState={{ expanded: painel }}
          style={{ minHeight: TAP_TARGET + 2, paddingHorizontal: Spacing.md, borderRadius: Radius.md, borderWidth: 1.5, borderColor: nFiltros ? tema.accent : tema.line, backgroundColor: tema.card, alignItems: 'center', justifyContent: 'center' }}
        >
          <Text style={{ color: tk.destaqueTexto, fontWeight: '800', fontSize: 14 }}>{nFiltros ? `Filtros (${nFiltros})` : 'Filtros'}</Text>
        </Pressable>
      </View>

      {painel ? (
        <Cartao estilo={{ gap: Spacing.sm }}>
          <Texto v="rotulo" cor="suave">
            TIPO
          </Texto>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <Chip rotulo="Todos" ativo={!filtros.tipo} onPress={() => aplicar({ tipo: null })} />
            <Chip rotulo="Despesas" ativo={filtros.tipo === 'despesa'} onPress={() => aplicar({ tipo: 'despesa' })} />
            <Chip rotulo="Receitas" ativo={filtros.tipo === 'receita'} onPress={() => aplicar({ tipo: 'receita' })} />
            <Chip rotulo="Transferências" ativo={filtros.tipo === 'transferencia'} onPress={() => aplicar({ tipo: 'transferencia' })} />
          </ScrollView>
          <Texto v="rotulo" cor="suave">
            SITUAÇÃO
          </Texto>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <Chip rotulo="Todas" ativo={filtros.situacao === 'todas'} onPress={() => aplicar({ situacao: 'todas' })} />
            <Chip rotulo="Pagas" ativo={filtros.situacao === 'pago'} onPress={() => aplicar({ situacao: 'pago' })} />
            <Chip rotulo="Pendentes" ativo={filtros.situacao === 'pendente'} onPress={() => aplicar({ situacao: 'pendente' })} />
          </ScrollView>
          <View style={{ flexDirection: 'row', gap: Spacing.sm }}>
            <Botao titulo={filtros.categoriaId ? `Categoria: ${catPorId.get(filtros.categoriaId)?.nome ?? ''}` : 'Categoria: todas'} tipo="secundario" onPress={() => setEscolha('categoria')} estilo={{ flex: 1 }} />
            <Botao titulo={filtros.contaId ? `Conta: ${contaPorId.get(filtros.contaId)?.nome ?? ''}` : 'Conta: todas'} tipo="secundario" onPress={() => setEscolha('conta')} estilo={{ flex: 1 }} />
          </View>
          {haFiltros(filtros) ? <Botao titulo="Limpar filtros" tipo="fantasma" onPress={limpar} /> : null}
        </Cartao>
      ) : null}

      <View
        accessible
        accessibilityLabel={`Totais do filtro: entrou ${formatarBRL(totais.entrou)}, saiu ${formatarBRL(totais.saiu)}, saldo ${formatarBRL(totais.saldo)}, ${totais.quantidade} ${totais.quantidade === 1 ? 'lançamento' : 'lançamentos'}`}
        style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Spacing.md, backgroundColor: tema.cardSunken, borderRadius: Radius.md, paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm }}
      >
        <Valor centavos={totais.entrou} tipo="receita" v="pequeno" estilo={{ fontWeight: '800' }} />
        <Valor centavos={totais.saiu} tipo="despesa" v="pequeno" estilo={{ fontWeight: '800' }} />
        <Text style={{ color: tema.text, fontSize: 13, fontWeight: '700' }}>Saldo: </Text>
        <Valor centavos={totais.saldo} v="pequeno" estilo={{ fontWeight: '800', marginLeft: -Spacing.md }} />
        <Text style={{ color: tk.suave, fontSize: 12 }}>
          {totais.quantidade} {totais.quantidade === 1 ? 'lançamento' : 'lançamentos'}
          {!extrato.fim ? ' carregados' : ''}
        </Text>
      </View>
    </View>
  );

  const vazio = extrato.carregando ? (
    <SkeletonLista />
  ) : extrato.erro ? (
    <EstadoVazio emoji="📡" titulo="Não deu para carregar" texto={formatarErroFin(extrato.erro)} acao={{ rotulo: 'Tentar de novo', onPress: f.recarregarExtrato }} />
  ) : haFiltros(filtros) ? (
    <EstadoVazio emoji="🔎" titulo="Nada encontrado" texto="Nenhum lançamento combina com a busca e os filtros." acao={{ rotulo: 'Limpar filtros', onPress: limpar }} />
  ) : (
    <EstadoVazio emoji="🧾" titulo="Nenhum lançamento neste mês" texto="Quando você lançar gastos e ganhos, eles aparecem aqui, dia a dia." acao={{ rotulo: 'Lançar agora', onPress: () => abrirLancar() }} />
  );

  return (
    <View style={{ flex: 1 }}>
      {modo === 'lista' ? (
        <FlatList<ItemExtrato>
          data={itens}
          keyExtractor={(i) => i.chave}
          ListHeaderComponent={cabecalho}
          ListEmptyComponent={vazio}
          renderItem={({ item }) =>
            item.tipo === 'dia' ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: Spacing.lg, paddingVertical: Spacing.sm, backgroundColor: tema.cardSunken }} accessibilityRole="header">
                <Text style={{ flex: 1, color: tema.text, fontSize: 13, fontWeight: '800' }}>{rotuloDoDia(item.data, hoje)}</Text>
                <Text style={{ color: tk.suave, fontSize: 12 }}>Saldo do dia </Text>
                <Valor centavos={item.saldoDoDia} v="pequeno" estilo={{ fontWeight: '800', fontSize: 13 }} />
              </View>
            ) : (
              <LinhaLancamento t={item.transacao} categoria={item.transacao.categoriaId ? catPorId.get(item.transacao.categoriaId) : undefined} conta={item.transacao.contaId ? contaPorId.get(item.transacao.contaId) : undefined} aoTocar={(t) => abrirLancar({ editando: t })} />
            )
          }
          ListFooterComponent={
            extrato.carregandoMais ? (
              <SkeletonLista linhas={2} />
            ) : extrato.fim && itens.length > 0 ? (
              <View style={{ padding: Spacing.xl, alignItems: 'center', gap: Spacing.sm }}>
                <Texto v="pequeno" cor="pagina" centro>
                  Fim do mês. Só aparece o que foi carregado e passa nos filtros.
                </Texto>
                <Ajuda termo="saldo-do-dia" />
              </View>
            ) : null
          }
          onEndReached={f.carregarMais}
          onEndReachedThreshold={0.4}
          refreshing={false}
          onRefresh={f.recarregarExtrato}
          initialNumToRender={14}
          maxToRenderPerBatch={14}
          windowSize={7}
          removeClippedSubviews
          contentContainerStyle={{ paddingBottom: 140 }}
          keyboardShouldPersistTaps="handled"
        />
      ) : (
        <PlanilhaTela cabecalho={cabecalho} />
      )}

      <Folha visivel={escolha !== null} onFechar={() => setEscolha(null)} titulo={escolha === 'categoria' ? 'Filtrar por categoria' : 'Filtrar por conta'}>
        <Botao
          titulo="Todas"
          tipo="secundario"
          onPress={() => {
            aplicar(escolha === 'categoria' ? { categoriaId: null } : { contaId: null });
            setEscolha(null);
          }}
        />
        {(escolha === 'categoria' ? categorias.filter((c) => !c.arquivada).map((c) => ({ id: c.id, nome: `${c.icone} ${c.nome}` })) : contas.filter((c) => !c.arquivada).map((c) => ({ id: c.id, nome: c.nome }))).map((o) => (
          <Botao
            key={o.id}
            titulo={o.nome}
            tipo="secundario"
            onPress={() => {
              aplicar(escolha === 'categoria' ? { categoriaId: o.id } : { contaId: o.id });
              setEscolha(null);
            }}
          />
        ))}
      </Folha>
    </View>
  );
}
