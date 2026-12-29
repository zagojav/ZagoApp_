// Planejar: métodos (50/30/20, envelopes, pague-se primeiro, base zero),
// orçamento por categoria e simulador de dívidas (bola de neve x avalanche).
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { Spacing } from '@/constants/design';
import { useFinancas } from '@/context/FinancasContext';
import { simularDividas, sugerirOrcamentos, type ResultadoDividas } from '@/lib/financas/calculos';
import { mesAnterior, mesDe } from '@/lib/financas/datas';
import { formatarBRL, percentual } from '@/lib/financas/dinheiro';
import { METODOS, exemploDoMetodo } from '@/lib/financas/metodos';
import type { Divida, MetodoPlanejamento } from '@/lib/financas/tipos';
import { Ajuda, Botao, BarraProgresso, Campo, CampoMoeda, Cartao, EstadoVazio, Folha, Selo, Texto, Valor } from './ui';
import { useUi } from './uiContexto';

function tempo(meses: number): string {
  if (meses < 12) return `${meses} ${meses === 1 ? 'mês' : 'meses'}`;
  const a = Math.floor(meses / 12);
  const m = meses % 12;
  return `${a} ${a === 1 ? 'ano' : 'anos'}${m ? ` e ${m} ${m === 1 ? 'mês' : 'meses'}` : ''}`;
}

export function PlanejarTela() {
  const f = useFinancas();
  const { tema, tk, config, categorias, orcamentos, resumos, hoje, dividas } = f;
  const { mostrarAviso } = useUi();
  const mesAtual = mesDe(hoje);
  const [renda, setRenda] = useState(config.rendaMensalCentavos ?? 0);
  const [pct, setPct] = useState(config.paguePrimeiroPct || 10);
  const [ocupado, setOcupado] = useState<MetodoPlanejamento | 'renda' | null>(null);
  const [editandoOrc, setEditandoOrc] = useState<string | null>(null);
  const [limiteEdit, setLimiteEdit] = useState(0);
  const [divida, setDivida] = useState<(Partial<Divida> & { taxaTexto: string }) | null>(null);
  const [extra, setExtra] = useState(0);

  useEffect(() => {
    setRenda(config.rendaMensalCentavos ?? 0);
  }, [config.rendaMensalCentavos]);

  const gastoAtual = resumos[mesAtual]?.porCategoria ?? {};
  const gastoAnterior = resumos[mesAnterior(mesAtual)]?.porCategoria;
  const despesas = useMemo(() => categorias.filter((c) => c.tipo === 'despesa' && !c.arquivada).sort((a, b) => a.ordem - b.ordem), [categorias]);
  const limites = useMemo(() => new Map(orcamentos.map((o) => [o.categoriaId, o.limiteCentavos])), [orcamentos]);
  const totalPlanejado = orcamentos.reduce((s, o) => s + o.limiteCentavos, 0);

  async function salvarRenda() {
    setOcupado('renda');
    const r = await f.salvarConfig({ rendaMensalCentavos: renda > 0 ? renda : null });
    setOcupado(null);
    mostrarAviso(r.ok ? { texto: 'Renda salva' } : { texto: `${r.erro.mensagem} (${r.erro.codigo})`, tom: 'erro' });
  }

  async function usarMetodo(m: MetodoPlanejamento) {
    if (renda <= 0) {
      mostrarAviso({ texto: 'Informe sua renda mensal primeiro.', tom: 'erro' });
      return;
    }
    setOcupado(m);
    const novos = sugerirOrcamentos({ metodo: m, rendaCentavos: renda, categorias, gastoAnterior, paguePrimeiroPct: pct });
    const a = Object.keys(novos).length ? await f.salvarOrcamentos(novos) : ({ ok: true } as const);
    const b = a.ok ? await f.salvarConfig({ metodo: m, rendaMensalCentavos: renda, paguePrimeiroPct: pct }) : a;
    setOcupado(null);
    mostrarAviso(b.ok ? { texto: 'Método aplicado. Seus limites por categoria foram atualizados.' } : { texto: `${b.erro.mensagem} (${b.erro.codigo})`, tom: 'erro' });
  }

  async function salvarLimite() {
    if (!editandoOrc) return;
    const r = limiteEdit > 0 ? await f.salvarOrcamentos({ [editandoOrc]: limiteEdit }) : await f.removerOrcamento(editandoOrc);
    if (r.ok) setEditandoOrc(null);
    else mostrarAviso({ texto: `${r.erro.mensagem} (${r.erro.codigo})`, tom: 'erro' });
  }

  // Simulador de dívidas
  const simulacao = useMemo(() => {
    const base = dividas.map((d) => ({ id: d.id, saldoCentavos: d.saldoCentavos, taxaMensalPct: d.taxaMensalPct, minimoCentavos: d.minimoCentavos }));
    if (!base.some((d) => d.saldoCentavos > 0)) return null;
    return { neve: simularDividas(base, extra, 'bola-de-neve'), avalanche: simularDividas(base, extra, 'avalanche') };
  }, [dividas, extra]);

  async function salvarDivida() {
    if (!divida) return;
    const taxa = Number((divida.taxaTexto || '0').replace(',', '.'));
    if (!divida.nome?.trim() || !(divida.saldoCentavos && divida.saldoCentavos > 0) || !Number.isFinite(taxa) || taxa < 0 || taxa > 100) {
      mostrarAviso({ texto: 'Preencha nome, saldo e juros (de 0 a 100% ao mês).', tom: 'erro' });
      return;
    }
    const r = await f.salvarDivida({ id: divida.id, nome: divida.nome, saldoCentavos: divida.saldoCentavos, taxaMensalPct: taxa, minimoCentavos: divida.minimoCentavos ?? 0 });
    if (r.ok) setDivida(null);
    else mostrarAviso({ texto: `${r.erro.mensagem} (${r.erro.codigo})`, tom: 'erro' });
  }

  const textoResultado = (r: ResultadoDividas) =>
    r.viavel ? `Quita tudo em ${tempo(r.meses)}, pagando ${formatarBRL(r.jurosTotaisCentavos)} de juros.` : 'Com esse valor por mês a dívida não zera: os juros comem o pagamento. Aumente o valor.';
  const nomeDivida = (id: string) => dividas.find((d) => d.id === id)?.nome ?? 'Dívida';

  return (
    <ScrollView contentContainerStyle={{ padding: Spacing.lg, paddingBottom: 140, gap: Spacing.md }} keyboardShouldPersistTaps="handled">
      <Texto v="titulo" cor="pagina">
        Como organizar seu dinheiro
      </Texto>

      <Cartao estilo={{ gap: Spacing.sm }}>
        <CampoMoeda rotulo="Sua renda mensal" centavos={renda} onChange={setRenda} />
        {renda !== (config.rendaMensalCentavos ?? 0) ? <Botao titulo="Salvar renda" onPress={salvarRenda} carregando={ocupado === 'renda'} tipo="secundario" /> : null}
      </Cartao>

      {METODOS.map((m) => {
        const emUso = config.metodo === m.id;
        return (
          <Cartao key={m.id} estilo={{ gap: Spacing.sm, borderColor: emUso ? tema.accent : tema.line, borderWidth: emUso ? 2 : 1 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.sm }}>
              <Text style={{ flex: 1, color: tema.text, fontSize: 17, fontWeight: '800' }}>{m.nome}</Text>
              {emUso ? <Selo texto="Em uso" tom="receita" simbolo="✓" /> : null}
              <Ajuda termo={m.termo} />
            </View>
            <Texto v="corpo">{m.explicacao}</Texto>
            <Texto v="pequeno" cor="suave">
              {exemploDoMetodo(m.id, renda, pct)}
            </Texto>
            {m.id === 'pague-se-primeiro' ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.md }}>
                <Botao titulo="−" rotulo="Guardar menos" tipo="secundario" onPress={() => setPct((p) => Math.max(5, p - 5))} estilo={{ width: 56 }} />
                <Texto v="subtitulo" estilo={{ flex: 1, textAlign: 'center' }} accessibilityLabel={`Guardar ${pct} por cento`}>
                  Guardar {pct}%
                </Texto>
                <Botao titulo="+" rotulo="Guardar mais" tipo="secundario" onPress={() => setPct((p) => Math.min(50, p + 5))} estilo={{ width: 56 }} />
              </View>
            ) : null}
            <Botao titulo={emUso ? 'Aplicar de novo' : 'Usar este método'} onPress={() => usarMetodo(m.id)} carregando={ocupado === m.id} tipo={emUso ? 'secundario' : 'primario'} />
          </Cartao>
        );
      })}

      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Texto v="titulo" cor="pagina" estilo={{ flex: 1 }}>
          Limite por categoria
        </Texto>
        <Ajuda termo="orcamento" />
      </View>
      <Cartao estilo={{ padding: 0 }}>
        {despesas.map((c, i) => {
          const limite = limites.get(c.id) ?? 0;
          const gasto = gastoAtual[c.id] ?? 0;
          const pc = limite > 0 ? percentual(gasto, limite) : 0;
          const estado = limite <= 0 ? null : pc >= 100 ? 'estourou' : pc >= 80 ? 'perto' : 'ok';
          return (
            <Pressable
              key={c.id}
              onPress={() => {
                setEditandoOrc(c.id);
                setLimiteEdit(limite);
              }}
              accessibilityRole="button"
              accessibilityLabel={`${c.nome}: ${limite > 0 ? `limite ${formatarBRL(limite)}, gasto ${formatarBRL(gasto)}, ${pc}%` : 'sem limite'}. Toque para editar.`}
              style={{ padding: Spacing.lg, gap: 6, borderTopWidth: i === 0 ? 0 : 1, borderTopColor: tema.line, minHeight: 64 }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.sm }}>
                <Text style={{ fontSize: 20 }}>{c.icone}</Text>
                <Text style={{ flex: 1, color: tema.text, fontSize: 15, fontWeight: '700' }}>{c.nome}</Text>
                {limite > 0 ? <Valor centavos={limite} v="corpo" estilo={{ fontWeight: '700' }} /> : <Text style={{ color: tk.destaqueTexto, fontWeight: '700' }}>Definir limite</Text>}
              </View>
              {limite > 0 ? (
                <>
                  <BarraProgresso pct={pc} cor={estado === 'estourou' ? tk.despesa : estado === 'perto' ? tk.aviso : tk.receita} rotulo={`${c.nome}: ${pc}% do limite`} />
                  <Text style={{ color: estado === 'estourou' ? tk.despesa : estado === 'perto' ? tk.aviso : tk.suave, fontSize: 13, fontWeight: '600' }}>
                    {estado === 'estourou' ? '⛔ Estourou: ' : estado === 'perto' ? '⚠ Perto do limite: ' : '✓ '}
                    {f.oculto ? '••••' : formatarBRL(gasto)} gastos ({pc}%)
                  </Text>
                </>
              ) : null}
            </Pressable>
          );
        })}
      </Cartao>
      {totalPlanejado > 0 ? (
        <Texto v="pequeno" cor="pagina">
          Total planejado: {f.oculto ? 'R$ ••••' : formatarBRL(totalPlanejado)}
          {renda > 0 ? ` (${percentual(totalPlanejado, renda)}% da renda)` : ''}
        </Texto>
      ) : null}

      <Texto v="titulo" cor="pagina" estilo={{ marginTop: Spacing.md }}>
        Quitar dívidas
      </Texto>
      {dividas.length === 0 ? (
        <Cartao>
          <EstadoVazio emoji="💳" titulo="Sem dívidas cadastradas" texto="Cadastre suas dívidas e veja quanto tempo leva para quitar e quanto de juros sai de cada jeito." acao={{ rotulo: 'Adicionar dívida', onPress: () => setDivida({ taxaTexto: '' }) }} />
        </Cartao>
      ) : (
        <>
          <Cartao estilo={{ padding: 0 }}>
            {dividas.map((d, i) => (
              <Pressable
                key={d.id}
                onPress={() => setDivida({ ...d, taxaTexto: String(d.taxaMensalPct).replace('.', ',') })}
                accessibilityRole="button"
                accessibilityLabel={`${d.nome}, saldo ${formatarBRL(d.saldoCentavos)}, juros ${d.taxaMensalPct}% ao mês. Toque para editar.`}
                style={{ padding: Spacing.lg, flexDirection: 'row', alignItems: 'center', gap: Spacing.md, borderTopWidth: i === 0 ? 0 : 1, borderTopColor: tema.line, minHeight: 60 }}
              >
                <View style={{ flex: 1 }}>
                  <Text style={{ color: tema.text, fontSize: 15, fontWeight: '700' }}>{d.nome}</Text>
                  <Text style={{ color: tk.suave, fontSize: 12 }}>
                    Juros {String(d.taxaMensalPct).replace('.', ',')}% ao mês · mínimo {f.oculto ? 'R$ ••••' : formatarBRL(d.minimoCentavos)}
                  </Text>
                </View>
                <Valor centavos={d.saldoCentavos} tipo="despesa" v="corpo" semSeta />
              </Pressable>
            ))}
          </Cartao>
          <Botao titulo="Adicionar dívida" tipo="secundario" onPress={() => setDivida({ taxaTexto: '' })} />
          <Cartao estilo={{ gap: Spacing.sm }}>
            <CampoMoeda rotulo="Quanto a mais você consegue pagar por mês?" centavos={extra} onChange={setExtra} />
          </Cartao>
          {simulacao ? (
            <>
              <Cartao estilo={{ gap: 6 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <Text style={{ flex: 1, color: tema.text, fontSize: 16, fontWeight: '800' }}>❄ Bola de neve</Text>
                  <Ajuda termo="bola-de-neve" />
                </View>
                <Texto v="corpo">{textoResultado(simulacao.neve)}</Texto>
                {simulacao.neve.viavel
                  ? simulacao.neve.quitadoNoMes.map((q, i) => (
                      <Texto key={q.id} v="pequeno" cor="suave">
                        {i + 1}º {nomeDivida(q.id)}: mês {q.mes}
                      </Texto>
                    ))
                  : null}
              </Cartao>
              <Cartao estilo={{ gap: 6 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <Text style={{ flex: 1, color: tema.text, fontSize: 16, fontWeight: '800' }}>🏔 Avalanche</Text>
                  <Ajuda termo="avalanche" />
                </View>
                <Texto v="corpo">{textoResultado(simulacao.avalanche)}</Texto>
                {simulacao.avalanche.viavel
                  ? simulacao.avalanche.quitadoNoMes.map((q, i) => (
                      <Texto key={q.id} v="pequeno" cor="suave">
                        {i + 1}º {nomeDivida(q.id)}: mês {q.mes}
                      </Texto>
                    ))
                  : null}
              </Cartao>
              {simulacao.neve.viavel && simulacao.avalanche.viavel ? (
                <Cartao estilo={{ backgroundColor: tk.receitaSuave }}>
                  <Texto v="corpo" cor="receita" estilo={{ fontWeight: '700' }}>
                    {simulacao.neve.jurosTotaisCentavos > simulacao.avalanche.jurosTotaisCentavos
                      ? `A avalanche economiza ${formatarBRL(simulacao.neve.jurosTotaisCentavos - simulacao.avalanche.jurosTotaisCentavos)} de juros. A bola de neve dá vitórias mais cedo.`
                      : 'Nos seus números, os dois jeitos custam o mesmo. Escolha o que anima mais.'}
                  </Texto>
                </Cartao>
              ) : null}
            </>
          ) : null}
        </>
      )}

      {/* Editar limite */}
      <Folha visivel={editandoOrc !== null} onFechar={() => setEditandoOrc(null)} titulo={`Limite de ${categorias.find((c) => c.id === editandoOrc)?.nome ?? ''}`}>
        <CampoMoeda rotulo="Limite do mês" centavos={limiteEdit} onChange={setLimiteEdit} />
        <Texto v="pequeno" cor="suave">
          Deixe em branco para tirar o limite. O app avisa aos 80% e quando passa de 100%.
        </Texto>
        <Botao titulo={limiteEdit > 0 ? 'Salvar limite' : 'Tirar limite'} onPress={salvarLimite} />
      </Folha>

      {/* Editar dívida */}
      <Folha visivel={divida !== null} onFechar={() => setDivida(null)} titulo={divida?.id ? 'Editar dívida' : 'Nova dívida'}>
        <Campo rotulo="Nome" valor={divida?.nome ?? ''} onChange={(t) => setDivida((d) => (d ? { ...d, nome: t } : d))} maxLength={60} placeholder="Ex.: cartão de crédito" />
        <CampoMoeda rotulo="Quanto falta pagar" centavos={divida?.saldoCentavos ?? 0} onChange={(v) => setDivida((d) => (d ? { ...d, saldoCentavos: v } : d))} />
        <Campo rotulo="Juros ao mês (%)" valor={divida?.taxaTexto ?? ''} onChange={(t) => setDivida((d) => (d ? { ...d, taxaTexto: t.replace(/[^0-9,.]/g, '').slice(0, 6) } : d))} teclado="decimal-pad" placeholder="Ex.: 4,5" />
        <CampoMoeda rotulo="Pagamento mínimo por mês" centavos={divida?.minimoCentavos ?? 0} onChange={(v) => setDivida((d) => (d ? { ...d, minimoCentavos: v } : d))} />
        <Botao titulo="Salvar dívida" onPress={salvarDivida} />
        {divida?.id ? (
          <Botao
            titulo="Excluir dívida"
            tipo="perigo"
            onPress={async () => {
              const r = await f.excluirDivida(divida.id!);
              if (r.ok) setDivida(null);
              else mostrarAviso({ texto: `${r.erro.mensagem} (${r.erro.codigo})`, tom: 'erro' });
            }}
          />
        ) : null}
      </Folha>
    </ScrollView>
  );
}

