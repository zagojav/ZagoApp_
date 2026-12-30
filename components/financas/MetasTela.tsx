// Metas: reserva de emergência (em meses de gastos fixos), viagem, carro,
// livre e o desafio de 52 semanas. Barra de progresso, simulador e aportes.
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { Radius, Spacing, TAP_TARGET } from '@/constants/design';
import { useFinancas } from '@/context/FinancasContext';
import { metaAtrasada } from '@/lib/financas/alertas';
import { aporteParaMeta, mesesParaMeta, mesPrevisto, reservaDeEmergencia, totalDoDesafio52, valorDaSemana } from '@/lib/financas/calculos';
import { formatarErroFin } from '@/lib/financas/erros';
import { adicionarMeses, formatarDataBR, mesCurto, mesesEntre, mesDe, ultimosMeses } from '@/lib/financas/datas';
import { formatarBRL, percentual } from '@/lib/financas/dinheiro';
import type { Conta, Meta, TipoMeta } from '@/lib/financas/tipos';
import { toqueDeSucesso } from '@/services/financas/haptico';
import { showConfirm } from '@/utils/alert';
import { carregar, salvar as salvarLocal } from '@/utils/storage';
import { Ajuda, Botao, BarraProgresso, Campo, CampoMoeda, Cartao, Chip, EstadoVazio, Folha, Selo, Texto, Valor } from './ui';
import { useUi } from './uiContexto';

const TIPOS: { id: TipoMeta; rotulo: string; icone: string; nome: string }[] = [
  { id: 'reserva', rotulo: 'Reserva de emergência', icone: '🛟', nome: 'Reserva de emergência' },
  { id: 'viagem', rotulo: 'Viagem', icone: '✈️', nome: 'Viagem' },
  { id: 'carro', rotulo: 'Carro', icone: '🚗', nome: 'Carro' },
  { id: 'livre', rotulo: 'Meta livre', icone: '🎯', nome: '' },
  { id: 'desafio52', rotulo: 'Desafio 52 semanas', icone: '📅', nome: 'Desafio 52 semanas' },
];

interface FormMeta {
  tipo: TipoMeta;
  nome: string;
  alvo: number;
  fixos: number;
  mesesReserva: number;
  prazoMeses: number;
  base52: number;
}

export function MetasTela() {
  const f = useFinancas();
  const { tema, tk, metas, resumos, hoje, contas, perfil } = f;
  const { mostrarAviso } = useUi();
  const [form, setForm] = useState<FormMeta | null>(null);
  const [aportando, setAportando] = useState<Meta | null>(null);
  const [valorAporte, setValorAporte] = useState(0);
  const [detalheId, setDetalheId] = useState<string | null>(null);
  const [simula, setSimula] = useState(0);
  const [ocupado, setOcupado] = useState(false);

  const detalhe = metas.find((m) => m.id === detalheId) ?? null;

  // De onde sai o dinheiro do aporte: mesma conta lembrada em Lançar.
  const contasAtivas = useMemo(() => contas.filter((c) => !c.arquivada), [contas]);
  const [contaAporte, setContaAporte] = useState<string | null>(null);
  useEffect(() => {
    if (contaAporte && contasAtivas.some((c) => c.id === contaAporte)) return;
    carregar<string>(`fin_ultima_conta_${perfil}`).then((id) => {
      setContaAporte(id && contasAtivas.some((c) => c.id === id) ? id : (contasAtivas[0]?.id ?? null));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contasAtivas, perfil]);

  // Gastos fixos sugeridos: média do que saiu nos últimos 3 meses com movimento.
  const fixosSugeridos = useMemo(() => {
    const meses = ultimosMeses(mesDe(hoje), 4).slice(0, 3).map((m) => resumos[m]?.saiu ?? 0).filter((v) => v > 0);
    return meses.length ? Math.round(meses.reduce((a, b) => a + b, 0) / meses.length) : 0;
  }, [resumos, hoje]);

  const abrirNova = (tipo: TipoMeta) => {
    const t = TIPOS.find((x) => x.id === tipo)!;
    setForm({ tipo, nome: t.nome, alvo: 0, fixos: fixosSugeridos, mesesReserva: 6, prazoMeses: 0, base52: 100 });
  };

  const alvoDoForm = (fm: FormMeta) => (fm.tipo === 'reserva' ? reservaDeEmergencia(fm.fixos, fm.mesesReserva) : fm.tipo === 'desafio52' ? totalDoDesafio52(fm.base52) : fm.alvo);

  async function criar() {
    if (!form || ocupado) return;
    const alvo = alvoDoForm(form);
    if (!form.nome.trim()) return mostrarAviso({ texto: 'Dê um nome para a meta.', tom: 'erro' });
    if (alvo <= 0) return mostrarAviso({ texto: 'Informe o valor da meta.', tom: 'erro' });
    setOcupado(true);
    const prazo = form.tipo === 'desafio52' ? adicionarMeses(hoje, 12) : form.prazoMeses > 0 ? adicionarMeses(hoje, form.prazoMeses) : null;
    const r = await f.salvarMeta({ nome: form.nome, tipo: form.tipo, alvoCentavos: alvo, prazo, criadaEm: hoje, baseSemanalCentavos: form.tipo === 'desafio52' ? form.base52 : null });
    setOcupado(false);
    if (r.ok) {
      toqueDeSucesso();
      setForm(null);
      mostrarAviso({ texto: 'Meta criada' });
    } else mostrarAviso({ texto: formatarErroFin(r.erro), tom: 'erro' });
  }

  async function aportar(meta: Meta, valor: number, semana?: number) {
    if (ocupado) return;
    if (valor <= 0) return mostrarAviso({ texto: 'Digite um valor maior que zero.', tom: 'erro' });
    setOcupado(true);
    const r = await f.aportarNaMeta(meta, valor, contaAporte, semana);
    setOcupado(false);
    if (r.ok && contaAporte) salvarLocal(`fin_ultima_conta_${perfil}`, contaAporte);
    if (r.ok) {
      toqueDeSucesso();
      setAportando(null);
      setValorAporte(0);
      mostrarAviso({ texto: `${formatarBRL(valor)} guardados em ${meta.nome}` });
    } else mostrarAviso({ texto: formatarErroFin(r.erro), tom: 'erro' });
  }

  const status = (m: Meta) => {
    if (m.guardadoCentavos >= m.alvoCentavos) return <Selo texto="Meta batida" tom="receita" simbolo="🎉" />;
    if (metaAtrasada(m, hoje)) return <Selo texto="Atrasada" tom="aviso" simbolo="⚠" />;
    return null;
  };

  return (
    <ScrollView contentContainerStyle={{ padding: Spacing.lg, paddingBottom: 140, gap: Spacing.md }} keyboardShouldPersistTaps="handled">
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Texto v="titulo" cor="pagina" estilo={{ flex: 1 }}>
          Suas metas
        </Texto>
        <Botao titulo="Nova meta" onPress={() => setForm({ tipo: 'livre', nome: '', alvo: 0, fixos: fixosSugeridos, mesesReserva: 6, prazoMeses: 0, base52: 100 })} />
      </View>

      {metas.length === 0 ? (
        <Cartao>
          <EstadoVazio emoji="🎯" titulo="Nenhuma meta ainda" texto="Comece pela reserva de emergência: ela é calculada em meses dos seus gastos fixos." acao={{ rotulo: 'Criar reserva de emergência', onPress: () => abrirNova('reserva') }} />
        </Cartao>
      ) : (
        metas.map((m) => {
          const pc = percentual(m.guardadoCentavos, m.alvoCentavos);
          const tipoInfo = TIPOS.find((t) => t.id === m.tipo);
          return (
            <Cartao key={m.id} estilo={{ gap: Spacing.sm }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.sm }}>
                <Text style={{ fontSize: 24 }}>{tipoInfo?.icone ?? '🎯'}</Text>
                <Text style={{ flex: 1, color: tema.text, fontSize: 17, fontWeight: '800' }}>{m.nome}</Text>
                {status(m)}
              </View>
              <BarraProgresso pct={pc} rotulo={`${m.nome}: ${pc}% da meta`} cor={tema.fill} />
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text style={{ color: tema.text, fontSize: 14, fontWeight: '700' }}>{f.oculto ? 'R$ ••••' : formatarBRL(m.guardadoCentavos)} de {f.oculto ? 'R$ ••••' : formatarBRL(m.alvoCentavos)}</Text>
                <Text style={{ color: tema.text, fontSize: 14, fontWeight: '800' }}>{pc}%</Text>
              </View>
              {m.prazo ? (
                <Text style={{ color: tk.suave, fontSize: 12 }}>Prazo: {formatarDataBR(m.prazo)}</Text>
              ) : null}
              <View style={{ flexDirection: 'row', gap: Spacing.sm }}>
                <Botao titulo="Aportar" onPress={() => { setAportando(m); setValorAporte(0); }} estilo={{ flex: 1 }} />
                <Botao titulo="Detalhes" tipo="secundario" onPress={() => { setDetalheId(m.id); setSimula(0); }} estilo={{ flex: 1 }} />
              </View>
            </Cartao>
          );
        })
      )}

      {/* Nova meta */}
      <Folha visivel={form !== null} onFechar={() => setForm(null)} titulo="Nova meta">
        {form ? (
          <>
            <Texto v="rotulo" cor="pagina">
              TIPO
            </Texto>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: Spacing.sm }}>
              {TIPOS.map((t) => (
                <Chip key={t.id} rotulo={`${t.icone} ${t.rotulo}`} ativo={form.tipo === t.id} onPress={() => setForm({ ...form, tipo: t.id, nome: form.nome && !TIPOS.some((x) => x.nome === form.nome) ? form.nome : t.nome })} />
              ))}
            </View>
            <Campo rotulo="Nome da meta" valor={form.nome} onChange={(t) => setForm({ ...form, nome: t })} maxLength={60} placeholder="Ex.: viagem de fim de ano" />
            {form.tipo === 'reserva' ? (
              <>
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <Texto v="corpo" cor="pagina" estilo={{ flex: 1 }}>
                    Meses de gastos fixos para guardar
                  </Texto>
                  <Ajuda termo="reserva" />
                </View>
                <View style={{ flexDirection: 'row' }}>
                  {[3, 6, 12].map((n) => (
                    <Chip key={n} rotulo={`${n} meses`} ativo={form.mesesReserva === n} onPress={() => setForm({ ...form, mesesReserva: n })} />
                  ))}
                </View>
                <CampoMoeda rotulo="Seus gastos fixos por mês" centavos={form.fixos} onChange={(v) => setForm({ ...form, fixos: v })} />
                <Texto v="corpo" cor="pagina" estilo={{ fontWeight: '700' }}>
                  Meta: {formatarBRL(alvoDoForm(form))}
                </Texto>
              </>
            ) : form.tipo === 'desafio52' ? (
              <>
                <CampoMoeda rotulo="Valor da semana 1 (a semana 2 guarda o dobro, e assim por diante)" centavos={form.base52} onChange={(v) => setForm({ ...form, base52: v })} />
                <Texto v="corpo" cor="pagina" estilo={{ fontWeight: '700' }}>
                  Em 52 semanas você junta {formatarBRL(totalDoDesafio52(form.base52))}.
                </Texto>
              </>
            ) : (
              <CampoMoeda rotulo="Quanto você quer juntar" centavos={form.alvo} onChange={(v) => setForm({ ...form, alvo: v })} />
            )}
            {form.tipo !== 'desafio52' ? (
              <>
                <Texto v="rotulo" cor="pagina">
                  PRAZO
                </Texto>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: Spacing.sm }}>
                  {[0, 6, 12, 24].map((n) => (
                    <Chip key={n} rotulo={n === 0 ? 'Sem prazo' : `${n} meses`} ativo={form.prazoMeses === n} onPress={() => setForm({ ...form, prazoMeses: n })} />
                  ))}
                </View>
                {form.prazoMeses > 0 && alvoDoForm(form) > 0 ? (
                  <Texto v="corpo" cor="pagina">
                    Para chegar lá, guarde {formatarBRL(aporteParaMeta({ alvoCentavos: alvoDoForm(form), guardadoCentavos: 0, meses: form.prazoMeses }))} por mês.
                  </Texto>
                ) : null}
              </>
            ) : null}
            <Botao titulo="Criar meta" onPress={criar} carregando={ocupado} />
          </>
        ) : null}
      </Folha>

      {/* Aportar */}
      <Folha visivel={aportando !== null} onFechar={() => setAportando(null)} titulo={`Guardar em ${aportando?.nome ?? ''}`}>
        <CampoMoeda rotulo="Quanto você guardou agora" centavos={valorAporte} onChange={setValorAporte} />
        {contasAtivas.length > 0 ? <SeletorContaAporte contas={contasAtivas} valor={contaAporte} onChange={setContaAporte} /> : null}
        <Botao titulo="Guardar" onPress={() => aportando && aportar(aportando, valorAporte)} carregando={ocupado} />
      </Folha>

      {/* Detalhes */}
      <Folha visivel={detalhe !== null} onFechar={() => setDetalheId(null)} titulo={detalhe?.nome ?? ''} cheia>
        {detalhe ? (
          <>
            <BarraProgresso pct={percentual(detalhe.guardadoCentavos, detalhe.alvoCentavos)} rotulo={`Progresso de ${detalhe.nome}`} />
            <Text style={{ color: tema.onPage, fontSize: 15, fontWeight: '700' }}>
              {f.oculto ? 'R$ ••••' : formatarBRL(detalhe.guardadoCentavos)} de {f.oculto ? 'R$ ••••' : formatarBRL(detalhe.alvoCentavos)}
            </Text>

            {detalhe.tipo === 'desafio52' && detalhe.baseSemanalCentavos ? (
              <View style={{ gap: Spacing.sm }}>
                <Texto v="subtitulo" cor="pagina">
                  Semanas
                </Texto>
                <Texto v="pequeno" cor="suave">
                  Toque numa semana para guardar o valor dela. Semana 52 = {formatarBRL(valorDaSemana(52, detalhe.baseSemanalCentavos))}.
                </Texto>
                {contasAtivas.length > 0 ? <SeletorContaAporte contas={contasAtivas} valor={contaAporte} onChange={setContaAporte} /> : null}
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                  {Array.from({ length: 52 }, (_, i) => i + 1).map((s) => {
                    const feita = detalhe.aportes.some((a) => a.semana === s);
                    return (
                      <Pressable
                        key={s}
                        disabled={feita || ocupado}
                        onPress={() => aportar(detalhe, valorDaSemana(s, detalhe.baseSemanalCentavos!), s)}
                        accessibilityRole="button"
                        accessibilityLabel={`Semana ${s}, ${formatarBRL(valorDaSemana(s, detalhe.baseSemanalCentavos!))}${feita ? ', já guardada' : ''}`}
                        accessibilityState={{ disabled: feita, checked: feita }}
                        style={{ width: 46, height: TAP_TARGET, borderRadius: Radius.sm, alignItems: 'center', justifyContent: 'center', backgroundColor: feita ? tema.accent : tema.card, borderWidth: 1, borderColor: feita ? tema.accent : tema.line }}
                      >
                        <Text style={{ color: feita ? tk.sobreDestaque : tema.text, fontSize: 13, fontWeight: '700' }}>{feita ? `✓${s}` : s}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            ) : (
              <View style={{ gap: Spacing.sm }}>
                <Texto v="subtitulo" cor="pagina">
                  Simulador
                </Texto>
                <CampoMoeda rotulo="Guardando por mês" centavos={simula} onChange={setSimula} />
                {(() => {
                  const meses = mesesParaMeta({ alvoCentavos: detalhe.alvoCentavos, guardadoCentavos: detalhe.guardadoCentavos, aporteMensalCentavos: simula });
                  if (meses === 0) return <Texto v="corpo" cor="receita">Meta já batida. Parabéns!</Texto>;
                  if (meses === null) return <Texto v="pequeno" cor="suave">Digite quanto consegue guardar por mês.</Texto>;
                  return (
                    <Texto v="corpo" cor="pagina" estilo={{ fontWeight: '700' }}>
                      Guardando {formatarBRL(simula)} por mês, você chega em {meses} {meses === 1 ? 'mês' : 'meses'} ({mesCurto(mesPrevisto(hoje, meses))}).
                    </Texto>
                  );
                })()}
                {detalhe.prazo ? (
                  <Texto v="pequeno" cor="suave">
                    Para cumprir o prazo ({formatarDataBR(detalhe.prazo)}), guarde {formatarBRL(aporteParaMeta({ alvoCentavos: detalhe.alvoCentavos, guardadoCentavos: detalhe.guardadoCentavos, meses: Math.max(1, mesesEntre(mesDe(hoje), mesDe(detalhe.prazo)).length - 1) }))} por mês.
                  </Texto>
                ) : null}
              </View>
            )}

            <Texto v="subtitulo" cor="pagina">
              Histórico de aportes
            </Texto>
            {detalhe.aportes.length === 0 ? (
              <Texto v="pequeno" cor="suave">
                Nenhum aporte ainda.
              </Texto>
            ) : (
              [...detalhe.aportes].reverse().map((a) => (
                <View key={a.id} style={{ flexDirection: 'row', alignItems: 'center', minHeight: TAP_TARGET, gap: Spacing.md }}>
                  <Text style={{ flex: 1, color: tema.onPage, fontSize: 14 }}>
                    {formatarDataBR(a.data)}
                    {a.semana ? ` · semana ${a.semana}` : ''}
                  </Text>
                  <Valor centavos={a.valorCentavos} tipo="receita" v="corpo" estilo={{ fontWeight: '700' }} />
                  <Pressable
                    onPress={() =>
                      showConfirm({ title: 'Remover aporte?', message: 'O valor sai do total guardado.', confirmText: 'Remover', destructive: true }, async () => {
                        const r = await f.removerAporteDaMeta(detalhe, a.id);
                        if (!r.ok) mostrarAviso({ texto: formatarErroFin(r.erro), tom: 'erro' });
                      })
                    }
                    accessibilityRole="button"
                    accessibilityLabel={`Remover aporte de ${formatarBRL(a.valorCentavos)}`}
                    style={{ width: TAP_TARGET, height: TAP_TARGET, alignItems: 'center', justifyContent: 'center' }}
                  >
                    <Text style={{ color: tk.despesa, fontSize: 18, fontWeight: '800' }}>✕</Text>
                  </Pressable>
                </View>
              ))
            )}
            <Botao
              titulo="Excluir meta"
              tipo="perigo"
              onPress={() =>
                showConfirm({ title: 'Excluir meta?', message: `"${detalhe.nome}" e o histórico de aportes serão apagados.`, confirmText: 'Excluir', destructive: true }, async () => {
                  const r = await f.excluirMeta(detalhe.id);
                  if (r.ok) setDetalheId(null);
                  else mostrarAviso({ texto: formatarErroFin(r.erro), tom: 'erro' });
                })
              }
            />
          </>
        ) : null}
      </Folha>
    </ScrollView>
  );
}

/** De onde sai o dinheiro do aporte: a conta fica marcada, igual em Lançar. */
function SeletorContaAporte({ contas, valor, onChange }: { contas: Conta[]; valor: string | null; onChange: (id: string) => void }) {
  return (
    <View style={{ gap: 6 }}>
      <Texto v="pequeno" cor="suave">
        De onde sai
      </Texto>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.xs }}>
        {contas.map((c) => (
          <Chip key={c.id} rotulo={c.nome} ativo={c.id === valor} onPress={() => onChange(c.id)} />
        ))}
      </View>
    </View>
  );
}
