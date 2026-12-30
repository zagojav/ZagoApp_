// Mais: contas e cartões, categorias, contas a pagar/receber, repetições,
// exportar/apagar dados e preferências.
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { Radius, Spacing, TAP_TARGET } from '@/constants/design';
import { useFinancas } from '@/context/FinancasContext';
import { faturaDaCompra } from '@/lib/financas/fatura';
import { formatarErroFin } from '@/lib/financas/erros';
import { DiagnosticoTela } from './DiagnosticoTela';
import { formatarDiaMes } from '@/lib/financas/datas';
import { montarJSON, transacoesParaCSV } from '@/lib/financas/exportar';
import { seloDeVencimento } from '@/lib/financas/vencimento';
import type { Categoria, Conta, GrupoCategoria, TipoConta } from '@/lib/financas/tipos';
import { entregarArquivo } from '@/services/financas/arquivo';
import { toqueDeSucesso } from '@/services/financas/haptico';
import { showConfirm } from '@/utils/alert';
import { Ajuda, Botao, Campo, CampoMoeda, Cartao, Chip, EstadoVazio, Folha, Interruptor, Selo, Skeleton, Texto, Valor } from './ui';
import { useUi } from './uiContexto';

type Sub = 'menu' | 'contas' | 'categorias' | 'pagar' | 'repeticoes' | 'dados' | 'preferencias' | 'diagnostico';

const ITENS: { id: Exclude<Sub, 'menu'>; icone: string; titulo: string; texto: string }[] = [
  { id: 'contas', icone: '💳', titulo: 'Contas e cartões', texto: 'Saldos, faturas, fechamento e vencimento' },
  { id: 'categorias', icone: '🏷️', titulo: 'Categorias', texto: 'Criar, editar e esconder' },
  { id: 'pagar', icone: '⏰', titulo: 'Contas a pagar e a receber', texto: 'O que vence e o que está atrasado' },
  { id: 'repeticoes', icone: '🔁', titulo: 'Repetições', texto: 'Lançamentos que se repetem todo mês' },
  { id: 'dados', icone: '📤', titulo: 'Meus dados', texto: 'Exportar (JSON e planilha) ou apagar tudo' },
  { id: 'preferencias', icone: '⚙️', titulo: 'Preferências', texto: 'Privacidade e configuração inicial' },
  { id: 'diagnostico', icone: '🩺', titulo: 'Diagnóstico', texto: 'Testar cada leitura e gravação, uma por uma' },
];

const ROTULO_CONTA: Record<TipoConta, string> = { corrente: 'Conta corrente', dinheiro: 'Dinheiro', poupanca: 'Poupança', cartao: 'Cartão de crédito' };
const ICONES = ['🛒', '🏠', '🚌', '💊', '📚', '🎉', '📺', '🙏', '🐾', '💳', '📦', '🍔', '⛽', '👕', '🎁', '✈️', '💼', '✨', '💡', '📱'];

export function MaisTela() {
  const [sub, setSub] = useState<Sub>('menu');
  const { tk } = useFinancas();
  if (sub === 'menu') {
    return (
      <ScrollView contentContainerStyle={{ padding: Spacing.lg, paddingBottom: 140, gap: Spacing.sm }}>
        {ITENS.map((i) => (
          <Cartao key={i.id} onPress={() => setSub(i.id)} rotulo={`${i.titulo}. ${i.texto}`} estilo={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.md, minHeight: 64 }}>
            <Text style={{ fontSize: 26 }}>{i.icone}</Text>
            <View style={{ flex: 1 }}>
              <Texto v="subtitulo">{i.titulo}</Texto>
              <Texto v="pequeno" cor="suave">
                {i.texto}
              </Texto>
            </View>
            <Text style={{ color: tk.destaqueTexto, fontSize: 24 }}>›</Text>
          </Cartao>
        ))}
      </ScrollView>
    );
  }
  const titulo = ITENS.find((i) => i.id === sub)!.titulo;
  return (
    <ScrollView contentContainerStyle={{ padding: Spacing.lg, paddingBottom: 140, gap: Spacing.md }} keyboardShouldPersistTaps="handled">
      <Pressable onPress={() => setSub('menu')} accessibilityRole="button" accessibilityLabel="Voltar para Mais" style={{ minHeight: TAP_TARGET, justifyContent: 'center' }}>
        <Text style={{ color: tk.destaqueTexto, fontSize: 16, fontWeight: '800' }}>‹ Mais</Text>
      </Pressable>
      <Texto v="titulo" cor="pagina">
        {titulo}
      </Texto>
      {sub === 'contas' ? <ContasView /> : null}
      {sub === 'categorias' ? <CategoriasView /> : null}
      {sub === 'pagar' ? <PagarView /> : null}
      {sub === 'repeticoes' ? <RepeticoesView /> : null}
      {sub === 'dados' ? <DadosView /> : null}
      {sub === 'preferencias' ? <PreferenciasView /> : null}
      {sub === 'diagnostico' ? <DiagnosticoTela /> : null}
    </ScrollView>
  );
}

// ---- Contas e cartões ------------------------------------------------------------------------------

interface FormConta {
  id?: string;
  nome: string;
  tipo: TipoConta;
  saldo: number;
  fechamento: string;
  vencimento: string;
  limite: number;
}

function ContasView() {
  const f = useFinancas();
  const { contas, hoje, tk } = f;
  const { mostrarAviso } = useUi();
  const [form, setForm] = useState<FormConta | null>(null);
  const [faturas, setFaturas] = useState<Record<string, number | null>>({});
  const [mostrarArquivadas, setMostrarArquivadas] = useState(false);

  // Fatura aberta de cada cartão = compras cuja fatura vence no mês da fatura de hoje.
  useEffect(() => {
    let vivo = true;
    for (const c of contas.filter((x) => x.tipo === 'cartao' && x.diaFechamento && x.diaVencimento)) {
      const fat = faturaDaCompra(hoje, c.diaFechamento!, c.diaVencimento!);
      f.comprasDaFatura(c.id, fat.mesFatura).then((r) => {
        if (!vivo) return;
        setFaturas((m) => ({ ...m, [c.id]: r.ok ? r.valor.filter((t) => t.tipo === 'despesa').reduce((s, t) => s + t.valorCentavos, 0) : null }));
      });
    }
    return () => {
      vivo = false;
    };
    // `f.comprasDaFatura` é estável por perfil
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contas, hoje]);

  const ativas = contas.filter((c) => !c.arquivada);
  const arquivadas = contas.filter((c) => c.arquivada);

  const abrir = (c?: Conta) =>
    setForm(c ? { id: c.id, nome: c.nome, tipo: c.tipo, saldo: c.saldoInicialCentavos, fechamento: String(c.diaFechamento ?? ''), vencimento: String(c.diaVencimento ?? ''), limite: c.limiteCentavos ?? 0 } : { nome: '', tipo: 'corrente', saldo: 0, fechamento: '', vencimento: '', limite: 0 });

  async function salvar() {
    if (!form) return;
    const fech = parseInt(form.fechamento, 10);
    const venc = parseInt(form.vencimento, 10);
    if (!form.nome.trim()) return mostrarAviso({ texto: 'Dê um nome para a conta.', tom: 'erro' });
    if (form.tipo === 'cartao' && !(fech >= 1 && fech <= 31 && venc >= 1 && venc <= 31)) {
      return mostrarAviso({ texto: 'Informe os dias de fechamento e vencimento (de 1 a 31).', tom: 'erro' });
    }
    const r = await f.salvarConta({
      id: form.id,
      nome: form.nome,
      tipo: form.tipo,
      saldoInicialCentavos: form.tipo === 'cartao' ? 0 : form.saldo,
      diaFechamento: form.tipo === 'cartao' ? fech : null,
      diaVencimento: form.tipo === 'cartao' ? venc : null,
      limiteCentavos: form.tipo === 'cartao' && form.limite > 0 ? form.limite : null,
    });
    if (r.ok) {
      toqueDeSucesso();
      setForm(null);
    } else mostrarAviso({ texto: formatarErroFin(r.erro), tom: 'erro' });
  }

  const linha = (c: Conta) => {
    const fat = c.tipo === 'cartao' && c.diaFechamento && c.diaVencimento ? faturaDaCompra(hoje, c.diaFechamento, c.diaVencimento) : null;
    return (
      <Cartao key={c.id} onPress={() => abrir(c)} rotulo={`${c.nome}, ${ROTULO_CONTA[c.tipo]}. Toque para editar.`} estilo={{ gap: 4 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.sm }}>
          <Text style={{ fontSize: 22 }}>{c.tipo === 'cartao' ? '💳' : c.tipo === 'dinheiro' ? '💵' : '🏦'}</Text>
          <View style={{ flex: 1 }}>
            <Texto v="subtitulo">{c.nome}</Texto>
            <Texto v="pequeno" cor="suave">
              {ROTULO_CONTA[c.tipo]}
              {c.arquivada ? ' · arquivada' : ''}
            </Texto>
          </View>
          {c.tipo !== 'cartao' ? <Valor centavos={c.saldoCentavos} v="subtitulo" /> : null}
        </View>
        {fat ? (
          <View style={{ gap: 2 }}>
            <Texto v="pequeno" cor="suave">
              Fecha dia {c.diaFechamento} · vence dia {c.diaVencimento} · próxima fatura vence {formatarDiaMes(fat.vencimento)}
            </Texto>
            {faturas[c.id] === undefined ? (
              <Skeleton largura={160} altura={16} />
            ) : faturas[c.id] === null ? (
              <Texto v="pequeno" cor="suave">
                Não foi possível ver a fatura agora.
              </Texto>
            ) : (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Texto v="corpo" estilo={{ fontWeight: '700' }}>
                  Fatura aberta:
                </Texto>
                <Valor centavos={faturas[c.id]!} tipo="despesa" v="corpo" semSeta />
                <Ajuda termo="fatura" />
              </View>
            )}
          </View>
        ) : null}
      </Cartao>
    );
  };

  return (
    <>
      {ativas.length === 0 ? <EstadoVazio emoji="🏦" titulo="Nenhuma conta" texto="Crie uma conta ou cartão para dizer de onde o dinheiro sai." acao={{ rotulo: 'Nova conta', onPress: () => abrir() }} /> : ativas.map(linha)}
      <Botao titulo="Nova conta ou cartão" onPress={() => abrir()} tipo={ativas.length ? 'secundario' : 'primario'} />
      {arquivadas.length ? <Botao titulo={mostrarArquivadas ? 'Esconder arquivadas' : `Ver arquivadas (${arquivadas.length})`} tipo="fantasma" onPress={() => setMostrarArquivadas((m) => !m)} /> : null}
      {mostrarArquivadas ? arquivadas.map(linha) : null}

      <Folha visivel={form !== null} onFechar={() => setForm(null)} titulo={form?.id ? 'Editar conta' : 'Nova conta'}>
        {form ? (
          <>
            <Campo rotulo="Nome" valor={form.nome} onChange={(t) => setForm({ ...form, nome: t })} maxLength={60} placeholder="Ex.: Nubank" />
            <Texto v="rotulo" cor="pagina">
              TIPO
            </Texto>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: Spacing.sm }}>
              {(Object.keys(ROTULO_CONTA) as TipoConta[]).map((t) => (
                <Chip key={t} rotulo={ROTULO_CONTA[t]} ativo={form.tipo === t} onPress={() => setForm({ ...form, tipo: t })} />
              ))}
            </View>
            {form.tipo === 'cartao' ? (
              <>
                <View style={{ flexDirection: 'row', gap: Spacing.md }}>
                  <View style={{ flex: 1 }}>
                    <Campo rotulo="Dia do fechamento" valor={form.fechamento} onChange={(t) => setForm({ ...form, fechamento: t.replace(/\D/g, '').slice(0, 2) })} teclado="numeric" maxLength={2} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Campo rotulo="Dia do vencimento" valor={form.vencimento} onChange={(t) => setForm({ ...form, vencimento: t.replace(/\D/g, '').slice(0, 2) })} teclado="numeric" maxLength={2} />
                  </View>
                </View>
                <View style={{ flexDirection: 'row', gap: Spacing.sm }}>
                  <Ajuda termo="fechamento" />
                  <Ajuda termo="vencimento" />
                </View>
                <CampoMoeda rotulo="Limite do cartão (opcional)" centavos={form.limite} onChange={(v) => setForm({ ...form, limite: v })} />
              </>
            ) : (
              <CampoMoeda rotulo="Saldo inicial" centavos={form.saldo} onChange={(v) => setForm({ ...form, saldo: v })} />
            )}
            <Botao titulo="Salvar" onPress={salvar} />
            {form.id ? (
              <Botao
                titulo={contas.find((c) => c.id === form.id)?.arquivada ? 'Voltar a usar esta conta' : 'Arquivar conta'}
                tipo="secundario"
                onPress={async () => {
                  const atual = contas.find((c) => c.id === form.id);
                  const r = await f.arquivarConta(form.id!, !atual?.arquivada);
                  if (r.ok) setForm(null);
                  else mostrarAviso({ texto: formatarErroFin(r.erro), tom: 'erro' });
                }}
              />
            ) : null}
            <Texto v="pequeno" cor="suave" estilo={{ color: tk.suave }}>
              Arquivar esconde a conta das escolhas, mas guarda o histórico.
            </Texto>
          </>
        ) : null}
      </Folha>
    </>
  );
}

// ---- Categorias ------------------------------------------------------------------------------------------

interface FormCat {
  id?: string;
  nome: string;
  icone: string;
  tipo: 'despesa' | 'receita';
  grupo: GrupoCategoria;
}

const ROTULO_GRUPO: Record<GrupoCategoria, string> = { essencial: 'Essencial', desejo: 'Desejo', objetivo: 'Objetivo', renda: 'Renda' };

function CategoriasView() {
  const f = useFinancas();
  const { categorias, tema } = f;
  const { mostrarAviso } = useUi();
  const [form, setForm] = useState<FormCat | null>(null);
  const ordenadas = useMemo(() => [...categorias].sort((a, b) => a.ordem - b.ordem), [categorias]);

  async function salvar() {
    if (!form) return;
    if (!form.nome.trim()) return mostrarAviso({ texto: 'Dê um nome para a categoria.', tom: 'erro' });
    const r = await f.salvarCategoria({ ...form, grupo: form.tipo === 'receita' ? 'renda' : form.grupo === 'renda' ? 'desejo' : form.grupo });
    if (r.ok) setForm(null);
    else mostrarAviso({ texto: formatarErroFin(r.erro), tom: 'erro' });
  }

  const abrir = (c?: Categoria) => setForm(c ? { id: c.id, nome: c.nome, icone: c.icone, tipo: c.tipo, grupo: c.grupo } : { nome: '', icone: '📦', tipo: 'despesa', grupo: 'desejo' });

  return (
    <>
      <Botao titulo="Nova categoria" onPress={() => abrir()} />
      <Cartao estilo={{ padding: 0 }}>
        {ordenadas.map((c, i) => (
          <Pressable
            key={c.id}
            onPress={() => abrir(c)}
            accessibilityRole="button"
            accessibilityLabel={`${c.nome}, ${c.tipo === 'receita' ? 'receita' : 'despesa'}${c.arquivada ? ', escondida' : ''}. Toque para editar.`}
            style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.md, padding: Spacing.lg, minHeight: 56, borderTopWidth: i === 0 ? 0 : 1, borderTopColor: tema.line, opacity: c.arquivada ? 0.6 : 1 }}
          >
            <Text style={{ fontSize: 22 }}>{c.icone}</Text>
            <Text style={{ flex: 1, color: tema.text, fontSize: 15, fontWeight: '600' }}>{c.nome}</Text>
            <Selo texto={c.tipo === 'receita' ? 'Receita' : ROTULO_GRUPO[c.grupo]} tom={c.tipo === 'receita' ? 'receita' : 'neutro'} />
            {c.arquivada ? <Selo texto="Escondida" /> : null}
          </Pressable>
        ))}
      </Cartao>

      <Folha visivel={form !== null} onFechar={() => setForm(null)} titulo={form?.id ? 'Editar categoria' : 'Nova categoria'}>
        {form ? (
          <>
            <Campo rotulo="Nome" valor={form.nome} onChange={(t) => setForm({ ...form, nome: t })} maxLength={40} />
            <Texto v="rotulo" cor="pagina">
              ÍCONE
            </Texto>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {ICONES.map((i) => (
                <Pressable
                  key={i}
                  onPress={() => setForm({ ...form, icone: i })}
                  accessibilityRole="button"
                  accessibilityLabel={`Ícone ${i}`}
                  accessibilityState={{ selected: form.icone === i }}
                  style={{ width: TAP_TARGET, height: TAP_TARGET, borderRadius: Radius.sm, alignItems: 'center', justifyContent: 'center', borderWidth: form.icone === i ? 2.5 : 1, borderColor: form.icone === i ? tema.accent : tema.line, backgroundColor: tema.card }}
                >
                  <Text style={{ fontSize: 22 }}>{i}</Text>
                </Pressable>
              ))}
            </View>
            {!form.id ? (
              <>
                <Texto v="rotulo" cor="pagina">
                  TIPO
                </Texto>
                <View style={{ flexDirection: 'row' }}>
                  <Chip rotulo="Despesa" ativo={form.tipo === 'despesa'} onPress={() => setForm({ ...form, tipo: 'despesa' })} />
                  <Chip rotulo="Receita" ativo={form.tipo === 'receita'} onPress={() => setForm({ ...form, tipo: 'receita' })} />
                </View>
              </>
            ) : null}
            {form.tipo === 'despesa' ? (
              <>
                <Texto v="rotulo" cor="pagina">
                  GRUPO (usado no 50/30/20)
                </Texto>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: Spacing.sm }}>
                  {(['essencial', 'desejo', 'objetivo'] as GrupoCategoria[]).map((g) => (
                    <Chip key={g} rotulo={ROTULO_GRUPO[g]} ativo={form.grupo === g} onPress={() => setForm({ ...form, grupo: g })} />
                  ))}
                </View>
              </>
            ) : null}
            <Botao titulo="Salvar" onPress={salvar} />
            {form.id ? (
              <Botao
                titulo={categorias.find((c) => c.id === form.id)?.arquivada ? 'Mostrar de novo' : 'Esconder categoria'}
                tipo="secundario"
                onPress={async () => {
                  const atual = categorias.find((c) => c.id === form.id);
                  const r = await f.arquivarCategoria(form.id!, !atual?.arquivada);
                  if (r.ok) setForm(null);
                  else mostrarAviso({ texto: formatarErroFin(r.erro), tom: 'erro' });
                }}
              />
            ) : null}
          </>
        ) : null}
      </Folha>
    </>
  );
}

// ---- Contas a pagar e a receber ---------------------------------------------------------------------------------

function PagarView() {
  const f = useFinancas();
  const { pendentes, categorias, hoje, tema } = f;
  const { abrirLancar, mostrarAviso } = useUi();
  const [ocupado, setOcupado] = useState<string | null>(null);
  const lista = useMemo(
    () => [...pendentes].filter((t) => t.tipo !== 'transferencia').sort((a, b) => (a.data < b.data ? -1 : a.data > b.data ? 1 : 0)),
    [pendentes]
  );

  async function pagar(id: string) {
    const tx = pendentes.find((t) => t.id === id);
    if (!tx || ocupado) return;
    setOcupado(id);
    const r = await f.marcarComoPago(tx);
    setOcupado(null);
    if (r.ok) {
      toqueDeSucesso();
      mostrarAviso({
        texto: tx.tipo === 'receita' ? 'Marcada como recebida' : 'Marcada como paga',
        acao: {
          rotulo: 'Desfazer',
          onPress: async () => {
            const d = await f.editar(tx, { pago: false }, 'esta');
            if (!d.ok) mostrarAviso({ texto: formatarErroFin(d.erro), tom: 'erro' });
          },
        },
      });
    } else mostrarAviso({ texto: formatarErroFin(r.erro), tom: 'erro' });
  }

  return (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.sm }}>
        <Botao titulo="Nova conta a pagar" onPress={() => abrirLancar({ inicial: { tipo: 'despesa', pago: false } })} estilo={{ flex: 1 }} />
        <Ajuda termo="a-pagar" />
      </View>
      {lista.length === 0 ? (
        <Cartao>
          <EstadoVazio emoji="🎉" titulo="Nada em aberto" texto="Contas com data no futuro e lançamentos marcados como não pagos aparecem aqui." />
        </Cartao>
      ) : (
        lista.map((t) => {
          const selo = seloDeVencimento(t.data, hoje, t.tipo === 'receita');
          const cat = categorias.find((c) => c.id === t.categoriaId);
          return (
            <Cartao key={t.id} estilo={{ gap: Spacing.sm }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.md }}>
                <Text style={{ fontSize: 22 }}>{cat?.icone ?? '📦'}</Text>
                <View style={{ flex: 1, gap: 4 }}>
                  <Text numberOfLines={1} style={{ color: tema.text, fontSize: 15, fontWeight: '700' }}>
                    {t.descricao || cat?.nome || 'Sem descrição'}
                  </Text>
                  <Selo texto={selo.texto} tom={selo.tom} simbolo={selo.tom === 'despesa' ? '⛔' : selo.tom === 'aviso' ? '⚠' : '📅'} />
                </View>
                <Valor centavos={t.valorCentavos} tipo={t.tipo === 'receita' ? 'receita' : 'despesa'} v="corpo" estilo={{ fontWeight: '700' }} />
              </View>
              <View style={{ flexDirection: 'row', gap: Spacing.sm }}>
                <Botao titulo={t.tipo === 'receita' ? 'Marcar como recebido' : 'Marcar como pago'} onPress={() => pagar(t.id)} carregando={ocupado === t.id} estilo={{ flex: 1 }} />
                <Botao titulo="Editar" tipo="secundario" onPress={() => abrirLancar({ editando: t })} />
              </View>
            </Cartao>
          );
        })
      )}
    </>
  );
}

// ---- Repetições -----------------------------------------------------------------------------------------------------

function RepeticoesView() {
  const f = useFinancas();
  const { recorrencias, categorias, tema, tk } = f;
  const { mostrarAviso, abrirLancar } = useUi();
  if (recorrencias.length === 0) {
    return (
      <Cartao>
        <EstadoVazio emoji="🔁" titulo="Nada se repete ainda" texto='Ao lançar uma conta fixa (aluguel, salário, internet), ligue "Repetir todo mês" e o app lança sozinho.' acao={{ rotulo: 'Lançar uma conta fixa', onPress: () => abrirLancar() }} />
      </Cartao>
    );
  }
  return (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Texto v="pequeno" cor="suave" estilo={{ flex: 1 }}>
          O app cria o lançamento do mês sozinho, no dia combinado.
        </Texto>
        <Ajuda termo="recorrencia" />
      </View>
      {recorrencias.map((r) => (
        <Cartao key={r.id} estilo={{ gap: Spacing.sm, opacity: r.ativa ? 1 : 0.65 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.md }}>
            <Text style={{ fontSize: 22 }}>{categorias.find((c) => c.id === r.categoriaId)?.icone ?? '📦'}</Text>
            <View style={{ flex: 1 }}>
              <Text style={{ color: tema.text, fontSize: 15, fontWeight: '700' }}>{r.descricao || categorias.find((c) => c.id === r.categoriaId)?.nome || 'Sem descrição'}</Text>
              <Text style={{ color: tk.suave, fontSize: 12 }}>Todo dia {r.dia}{r.ativa ? '' : ' · pausada'}</Text>
            </View>
            <Valor centavos={r.valorCentavos} tipo={r.tipo} v="corpo" estilo={{ fontWeight: '700' }} />
          </View>
          <View style={{ flexDirection: 'row', gap: Spacing.sm }}>
            <Botao titulo={r.ativa ? 'Pausar' : 'Retomar'} tipo="secundario" onPress={async () => { const x = await f.alternarRecorrencia(r); if (!x.ok) mostrarAviso({ texto: formatarErroFin(x.erro), tom: 'erro' }); }} estilo={{ flex: 1 }} />
            <Botao
              titulo="Excluir"
              tipo="perigo"
              onPress={() =>
                showConfirm({ title: 'Excluir repetição?', message: 'Os lançamentos já criados continuam. Só deixa de criar os próximos.', confirmText: 'Excluir', destructive: true }, async () => {
                  const x = await f.excluirRecorrencia(r.id);
                  if (!x.ok) mostrarAviso({ texto: formatarErroFin(x.erro), tom: 'erro' });
                })
              }
              estilo={{ flex: 1 }}
            />
          </View>
        </Cartao>
      ))}
    </>
  );
}

// ---- Exportar e apagar ------------------------------------------------------------------------------------------------

function DadosView() {
  const f = useFinancas();
  const { mostrarAviso } = useUi();
  const [ocupado, setOcupado] = useState<'json' | 'csv' | 'apagar' | null>(null);
  const [apagando, setApagando] = useState<0 | 1 | 2>(0);

  async function exportar(formato: 'json' | 'csv') {
    if (ocupado) return;
    setOcupado(formato);
    const r = await f.exportarTudo();
    if (!r.ok) {
      setOcupado(null);
      return mostrarAviso({ texto: formatarErroFin(r.erro), tom: 'erro' });
    }
    try {
      if (formato === 'csv') await entregarArquivo('financas.csv', transacoesParaCSV(r.valor, f.categorias, f.contas), 'text/csv');
      else
        await entregarArquivo(
          'financas.json',
          montarJSON({ contas: f.contas, categorias: f.categorias, transacoes: r.valor, orcamentos: f.orcamentos, metas: f.metas, dividas: f.dividas, recorrencias: f.recorrencias, configuracao: f.config }),
          'application/json'
        );
      mostrarAviso({ texto: r.valor.length === 1 ? '1 lançamento exportado' : `${r.valor.length} lançamentos exportados` });
    } catch (e) {
      mostrarAviso({ texto: e instanceof Error ? e.message : 'Não foi possível exportar.', tom: 'erro' });
    }
    setOcupado(null);
  }

  async function apagar() {
    setOcupado('apagar');
    const r = await f.apagarTudo();
    setOcupado(null);
    setApagando(0);
    mostrarAviso(r.ok ? { texto: 'Suas finanças foram apagadas.' } : { texto: formatarErroFin(r.erro), tom: 'erro' });
  }

  return (
    <>
      <Cartao estilo={{ gap: Spacing.sm }}>
        <Texto v="subtitulo">Levar seus dados</Texto>
        <Texto v="corpo">Baixe tudo que você lançou. A planilha abre no Excel ou no Google Planilhas; o JSON é uma cópia completa.</Texto>
        <Botao titulo="Baixar planilha (CSV)" onPress={() => exportar('csv')} carregando={ocupado === 'csv'} tipo="secundario" />
        <Botao titulo="Baixar cópia completa (JSON)" onPress={() => exportar('json')} carregando={ocupado === 'json'} tipo="secundario" />
      </Cartao>
      <Cartao estilo={{ gap: Spacing.sm }}>
        <Texto v="subtitulo" cor="despesa">
          Apagar tudo
        </Texto>
        <Texto v="corpo">Remove lançamentos, contas, categorias, metas e limites. Só as SUAS finanças; o resto do app não muda. Não dá para desfazer.</Texto>
        <Botao titulo="Apagar todas as minhas finanças" tipo="perigo" onPress={() => setApagando(1)} />
      </Cartao>

      <Folha visivel={apagando > 0} onFechar={() => setApagando(0)} titulo={apagando === 1 ? 'Apagar tudo?' : 'Tem certeza mesmo?'}>
        {apagando === 1 ? (
          <>
            <Texto v="corpo" cor="pagina">
              Você vai apagar todos os lançamentos, contas, categorias, metas e limites das suas finanças. Sugestão: baixe uma cópia antes.
            </Texto>
            <Botao titulo="Continuar" tipo="perigo" onPress={() => setApagando(2)} />
            <Botao titulo="Cancelar" tipo="secundario" onPress={() => setApagando(0)} />
          </>
        ) : (
          <>
            <Texto v="corpo" cor="pagina" estilo={{ fontWeight: '700' }}>
              Última confirmação: depois de apagar, não existe volta.
            </Texto>
            <Botao titulo="Sim, apagar tudo para sempre" tipo="perigo" onPress={apagar} carregando={ocupado === 'apagar'} />
            <Botao titulo="Não, manter meus dados" tipo="secundario" onPress={() => setApagando(0)} />
          </>
        )}
      </Folha>
    </>
  );
}

// ---- Preferências ----------------------------------------------------------------------------------------------------------

function PreferenciasView() {
  const f = useFinancas();
  const { mostrarAviso, abrirOnboarding } = useUi();
  return (
    <>
      <Cartao>
        <Interruptor
          rotulo="Abrir sempre com valores ocultos"
          detalhe="Esconde os valores ao entrar em Finanças. O olho no topo mostra de novo."
          valor={f.config.ocultarSempre}
          onChange={async (v) => {
            const r = await f.salvarConfig({ ocultarSempre: v });
            if (!r.ok) mostrarAviso({ texto: formatarErroFin(r.erro), tom: 'erro' });
          }}
        />
      </Cartao>
      <Cartao estilo={{ gap: Spacing.sm }}>
        <Texto v="subtitulo">Configuração inicial</Texto>
        <Texto v="corpo">Refaça os 3 passos: renda, contas fixas e método de organização.</Texto>
        <Botao titulo="Abrir configuração inicial" tipo="secundario" onPress={abrirOnboarding} />
      </Cartao>
      <Texto v="pequeno" cor="suave" estilo={{ marginTop: Spacing.sm }}>
        Estas finanças são só suas: ninguém da família vê. Os valores são guardados em centavos exatos.
      </Texto>
    </>
  );
}
