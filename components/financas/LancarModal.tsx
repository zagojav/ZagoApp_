// Tela de lançar: pensada para gastar em 3 toques (valor, categoria, salvar).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Modal, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { APP_MAX_WIDTH, Radius, Spacing, TAP_TARGET } from '@/constants/design';
import { useFinancas } from '@/context/FinancasContext';
import { adicionarDias, dataMuitoDistante, diaDe, formatarDataBR, type DataISO } from '@/lib/financas/datas';
import { centavosDosDigitos, digitar, digitosDosCentavos, dividirParcelas, formatarBRL } from '@/lib/financas/dinheiro';
import { MENSAGEM_PROBLEMA, validarLancamento, type EscopoParcela } from '@/lib/financas/lancamento';
import type { TipoTransacao } from '@/lib/financas/tipos';
import { toqueDeSucesso, toqueLeve } from '@/services/financas/haptico';
import { showConfirm } from '@/utils/alert';
import { carregar, salvar as salvarLocal } from '@/utils/storage';
import { SeletorData } from './SeletorData';
import { Teclado } from './Teclado';
import type { AbrirLancar } from './uiContexto';
import { useUi } from './uiContexto';
import { Ajuda, Botao, Campo, Chip, Folha, Interruptor, Segmentado, Texto } from './ui';

export function LancarModal({ aberto, config, onFechar }: { aberto: boolean; config: AbrirLancar; onFechar: () => void }) {
  const { tema } = useFinancas();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={aberto} animationType="slide" onRequestClose={onFechar} statusBarTranslucent>
      <View style={{ flex: 1, backgroundColor: tema.page, alignItems: 'center' }}>
        <View style={{ flex: 1, width: '100%', maxWidth: APP_MAX_WIDTH, paddingTop: insets.top + Spacing.sm, paddingBottom: insets.bottom + Spacing.sm }}>
          {aberto ? <LancarConteudo config={config} onFechar={onFechar} /> : null}
        </View>
      </View>
    </Modal>
  );
}

const ROTULOS_TIPO: { id: TipoTransacao; rotulo: string }[] = [
  { id: 'despesa', rotulo: 'Despesa' },
  { id: 'receita', rotulo: 'Receita' },
  { id: 'transferencia', rotulo: 'Transferência' },
];

export function LancarConteudo({ config, onFechar }: { config: AbrirLancar; onFechar: () => void }) {
  const f = useFinancas();
  const { tema, tk, hoje, categorias, contas, perfil } = f;
  const { mostrarAviso } = useUi();
  const editando = config.editando;

  const [tipo, setTipo] = useState<TipoTransacao>(editando?.tipo ?? config.inicial?.tipo ?? 'despesa');
  const [digitos, setDigitos] = useState(editando ? digitosDosCentavos(editando.valorCentavos) : '');
  const [categoriaId, setCategoriaId] = useState<string | null>(editando?.categoriaId ?? config.inicial?.categoriaId ?? null);
  const contasAtivas = useMemo(() => contas.filter((c) => !c.arquivada), [contas]);
  const [contaId, setContaId] = useState<string | null>(editando?.contaId ?? contasAtivas[0]?.id ?? null);
  const [contaDestinoId, setContaDestinoId] = useState<string | null>(editando?.contaDestinoId ?? null);
  const [data, setData] = useState<DataISO>(editando?.data ?? config.inicial?.data ?? hoje);
  const [descricao, setDescricao] = useState(editando?.descricao ?? '');
  const [parcelar, setParcelar] = useState(false);
  const [parcelas, setParcelas] = useState(2);
  const [repetir, setRepetir] = useState(false);
  const [jaPago, setJaPago] = useState<boolean>(editando ? editando.pago : (config.inicial?.pago ?? true));
  const [pagoManual, setPagoManual] = useState(editando !== undefined || config.inicial?.pago !== undefined);
  const [mais, setMais] = useState(!!editando || config.inicial?.pago === false);
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [seletorData, setSeletorData] = useState(false);
  const [descFoco, setDescFoco] = useState(false);
  const [escopoPendente, setEscopoPendente] = useState<null | { acao: 'salvar' | 'excluir' }>(null);
  const travado = useRef(false);

  const valor = centavosDosDigitos(digitos);
  const emGrupo = !!editando?.parcelaGrupoId;

  // Última conta usada (só se a pessoa não escolheu nenhuma ainda).
  useEffect(() => {
    if (editando) return;
    carregar<string>(`fin_ultima_conta_${perfil}`).then((id) => {
      if (id && contasAtivas.some((c) => c.id === id)) setContaId(id);
    });
  }, [editando, perfil, contasAtivas]);

  // Sem escolha manual, "pago" acompanha a data (futuro = conta a pagar).
  useEffect(() => {
    if (!pagoManual && tipo !== 'transferencia') {
      const conta = contas.find((c) => c.id === contaId);
      setJaPago(conta?.tipo === 'cartao' || data <= hoje);
    }
  }, [data, hoje, pagoManual, contaId, contas, tipo]);

  const trocarTipo = (novo: TipoTransacao) => {
    setTipo(novo);
    setCategoriaId(null);
    if (novo !== 'despesa') {
      setParcelar(false);
    }
    if (novo === 'transferencia') setRepetir(false);
  };

  const categoriasDoTipo = useMemo(
    () =>
      categorias
        .filter((c) => !c.arquivada && c.tipo === (tipo === 'receita' ? 'receita' : 'despesa'))
        .sort((a, b) => b.usos - a.usos || a.ordem - b.ordem),
    [categorias, tipo]
  );

  const aoTocarTecla = useCallback((t: string) => {
    toqueLeve();
    setErro(null);
    if (t === '00') setDigitos((d) => digitar(digitar(d, '0'), '0'));
    else setDigitos((d) => digitar(d, t));
  }, []);

  // Teclado do computador (web): números, Backspace e Enter.
  const salvarRef = useRef<() => void>(() => {});
  useEffect(() => {
    if (Platform.OS !== 'web' || descFoco) return;
    const aoTeclar = (e: KeyboardEvent) => {
      const alvo = e.target as HTMLElement | null;
      if (alvo && (alvo.tagName === 'INPUT' || alvo.tagName === 'TEXTAREA')) return;
      // Enter em um botão focado já aciona o botão; não salva por cima.
      if (e.key === 'Enter' && alvo?.getAttribute?.('role') === 'button') return;
      if (/^[0-9]$/.test(e.key)) aoTocarTecla(e.key);
      else if (e.key === 'Backspace') aoTocarTecla('apagar');
      else if (e.key === 'Enter') salvarRef.current();
    };
    document.addEventListener('keydown', aoTeclar);
    return () => document.removeEventListener('keydown', aoTeclar);
  }, [descFoco, aoTocarTecla]);

  const entrada = () => ({
    tipo,
    valorCentavos: valor,
    data,
    descricao,
    categoriaId: tipo === 'transferencia' ? null : categoriaId,
    contaId,
    contaDestinoId: tipo === 'transferencia' ? contaDestinoId : null,
    pago: tipo === 'transferencia' ? true : jaPago,
    parcelas: parcelar && tipo === 'despesa' ? parcelas : 1,
    repetir: repetir && tipo !== 'transferencia',
  });

  async function gravar(escopo: EscopoParcela) {
    travado.current = true;
    setSalvando(true);
    const e = entrada();
    if (contaId) salvarLocal(`fin_ultima_conta_${perfil}`, contaId);
    if (editando) {
      const r = await f.editar(editando, { tipo: e.tipo, valorCentavos: e.valorCentavos, data: e.data, descricao: e.descricao, categoriaId: e.categoriaId, contaId: e.contaId, contaDestinoId: e.contaDestinoId, pago: e.pago }, escopo);
      if (r.ok) {
        toqueDeSucesso();
        onFechar();
        mostrarAviso({ texto: 'Alterações salvas' });
      } else {
        setErro(`${r.erro.mensagem} (${r.erro.codigo})`);
      }
    } else {
      const r = await f.lancar(e);
      if (r.ok) {
        toqueDeSucesso();
        onFechar();
        const txs = r.valor;
        mostrarAviso({
          texto: txs.length > 1 ? `${txs.length} parcelas salvas` : e.tipo === 'receita' ? 'Receita salva' : e.tipo === 'transferencia' ? 'Transferência salva' : 'Gasto salvo',
          acao: {
            rotulo: 'Desfazer',
            onPress: async () => {
              const d = await f.desfazerCriacao(txs);
              if (d.ok && e.repetir && txs[0]?.recorrenciaId) await f.excluirRecorrencia(txs[0].recorrenciaId);
              mostrarAviso(d.ok ? { texto: 'Lançamento desfeito' } : { texto: `${d.erro.mensagem} (${d.erro.codigo})`, tom: 'erro' });
            },
          },
        });
      } else {
        setErro(`${r.erro.mensagem} (${r.erro.codigo})`);
      }
    }
    setSalvando(false);
    travado.current = false;
  }

  function aposConferencias() {
    if (editando && emGrupo) {
      setEscopoPendente({ acao: 'salvar' });
      return;
    }
    gravar('esta');
  }

  function salvar() {
    if (travado.current) return; // toque duplo
    setErro(null);
    const e = entrada();
    const problema = validarLancamento(e);
    if (problema) {
      setErro(MENSAGEM_PROBLEMA[problema]);
      return;
    }
    const conferirDuplicada = () => {
      if (!editando) {
        const dup = f.duplicadas({ valorCentavos: e.valorCentavos, categoriaId: e.categoriaId, data: e.data, tipo: e.tipo });
        if (dup) {
          showConfirm(
            { title: 'Parece repetido', message: 'Já existe um lançamento com o mesmo valor, categoria e dia. Salvar mesmo assim?', confirmText: 'Salvar mesmo assim' },
            aposConferencias
          );
          return;
        }
      }
      aposConferencias();
    };
    if (dataMuitoDistante(data, hoje)) {
      showConfirm(
        { title: 'Data distante', message: `A data escolhida é ${formatarDataBR(data)}, a mais de 1 ano de hoje. Está certo?`, confirmText: 'Está certo' },
        conferirDuplicada
      );
      return;
    }
    conferirDuplicada();
  }
  salvarRef.current = salvar;

  function pedirExclusao() {
    if (!editando) return;
    if (emGrupo) {
      setEscopoPendente({ acao: 'excluir' });
      return;
    }
    showConfirm({ title: 'Excluir lançamento?', message: 'Você poderá desfazer logo em seguida.', confirmText: 'Excluir', destructive: true }, () => excluirDe('esta'));
  }

  async function excluirDe(escopo: EscopoParcela) {
    if (!editando) return;
    travado.current = true;
    setSalvando(true);
    const r = await f.excluir(editando, escopo);
    if (r.ok) {
      onFechar();
      const removidas = r.valor;
      mostrarAviso({
        texto: removidas.length > 1 ? `${removidas.length} lançamentos excluídos` : 'Lançamento excluído',
        acao: {
          rotulo: 'Desfazer',
          onPress: async () => {
            const d = await f.restaurar(removidas);
            mostrarAviso(d.ok ? { texto: 'Lançamento de volta' } : { texto: `${d.erro.mensagem} (${d.erro.codigo})`, tom: 'erro' });
          },
        },
      });
    } else {
      setErro(`${r.erro.mensagem} (${r.erro.codigo})`);
    }
    setSalvando(false);
    travado.current = false;
  }

  const corValor = tipo === 'receita' ? tk.receita : tipo === 'despesa' ? tk.despesa : tema.text;
  const simbolo = tipo === 'receita' ? '▲ +' : tipo === 'despesa' ? '▼ −' : '⇄ ';
  const porParcela = parcelar && tipo === 'despesa' && valor > 0 ? dividirParcelas(valor, parcelas) : null;
  const dataTexto = data === hoje ? 'Hoje' : data === adicionarDias(hoje, -1) ? 'Ontem' : formatarDataBR(data);
  const nomeConta = (id: string | null) => contas.find((c) => c.id === id)?.nome ?? 'Sem conta';
  const tituloTipo = editando ? 'Editar lançamento' : 'Novo lançamento';

  return (
    <View style={{ flex: 1 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: Spacing.lg, gap: Spacing.sm }}>
        <Pressable onPress={onFechar} accessibilityRole="button" accessibilityLabel="Fechar sem salvar" style={{ width: TAP_TARGET, height: TAP_TARGET, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: tk.destaqueTexto, fontSize: 24, fontWeight: '700' }}>✕</Text>
        </Pressable>
        <View style={{ flex: 1 }}>
          <Texto v="subtitulo" cor="pagina" centro>
            {tituloTipo}
          </Texto>
        </View>
        <View style={{ width: TAP_TARGET }} />
      </View>

      <ScrollView keyboardShouldPersistTaps="handled" style={{ flex: 1 }} contentContainerStyle={{ padding: Spacing.lg, gap: Spacing.md }}>
        <Segmentado opcoes={ROTULOS_TIPO} valor={tipo} onChange={trocarTipo} rotulo="Tipo de lançamento" />

        <View accessibilityRole="text" accessibilityLabel={`Valor ${formatarBRL(valor)}`} accessibilityLiveRegion="polite" style={{ alignItems: 'center', paddingVertical: Spacing.md }}>
          <Text style={{ color: corValor, fontSize: 44, fontWeight: '800' }} adjustsFontSizeToFit numberOfLines={1}>
            {valor === 0 ? `${simbolo}R$ 0,00` : `${simbolo}${formatarBRL(valor)}`}
          </Text>
        </View>

        {erro ? (
          <View accessibilityRole="alert" style={{ backgroundColor: tk.despesaSuave, borderRadius: Radius.md, padding: Spacing.md }}>
            <Texto v="corpo" cor="despesa" estilo={{ fontWeight: '600' }}>
              {erro}
            </Texto>
          </View>
        ) : null}

        {tipo !== 'transferencia' ? (
          <View style={{ gap: Spacing.sm }}>
            <Texto v="rotulo" cor="pagina">
              CATEGORIA
            </Texto>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm }}>
              {categoriasDoTipo.map((c) => {
                const ativo = c.id === categoriaId;
                return (
                  <Pressable
                    key={c.id}
                    onPress={() => {
                      toqueLeve();
                      setCategoriaId(c.id);
                      setErro(null);
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={`Categoria ${c.nome}`}
                    accessibilityState={{ selected: ativo }}
                    style={{
                      width: '31.5%',
                      minHeight: 72,
                      borderRadius: Radius.md,
                      borderWidth: ativo ? 2.5 : 1,
                      borderColor: ativo ? tema.accent : tema.line,
                      backgroundColor: ativo ? tema.accentSoft : tema.card,
                      alignItems: 'center',
                      justifyContent: 'center',
                      padding: 4,
                    }}
                  >
                    <Text style={{ fontSize: 24 }}>{c.icone}</Text>
                    <Text numberOfLines={1} style={{ color: tema.text, fontSize: 12, fontWeight: ativo ? '800' : '600', marginTop: 2 }}>
                      {ativo ? `✓ ${c.nome}` : c.nome}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : (
          <View style={{ gap: Spacing.sm }}>
            <Texto v="rotulo" cor="pagina">
              DE ONDE SAI
            </Texto>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: Spacing.sm }}>
              {contasAtivas.map((c) => (
                <Chip key={c.id} rotulo={c.nome} ativo={c.id === contaId} onPress={() => setContaId(c.id)} />
              ))}
            </View>
            <Texto v="rotulo" cor="pagina">
              PARA ONDE VAI
            </Texto>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: Spacing.sm }}>
              {contasAtivas.map((c) => (
                <Chip key={c.id} rotulo={c.nome} ativo={c.id === contaDestinoId} onPress={() => setContaDestinoId(c.id)} />
              ))}
            </View>
          </View>
        )}

        <View style={{ gap: Spacing.sm }}>
          <Texto v="rotulo" cor="pagina">
            QUANDO
          </Texto>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: Spacing.sm }}>
            <Chip rotulo="Hoje" ativo={data === hoje} onPress={() => setData(hoje)} />
            <Chip rotulo="Ontem" ativo={data === adicionarDias(hoje, -1)} onPress={() => setData(adicionarDias(hoje, -1))} />
            <Chip
              rotulo={data !== hoje && data !== adicionarDias(hoje, -1) ? formatarDataBR(data) : 'Outra data'}
              ativo={data !== hoje && data !== adicionarDias(hoje, -1)}
              onPress={() => setSeletorData(true)}
              rotuloAcess="Escolher outra data"
            />
          </View>
        </View>

        <Pressable onPress={() => setMais((m) => !m)} accessibilityRole="button" accessibilityLabel={mais ? 'Esconder detalhes' : 'Mostrar mais detalhes'} accessibilityState={{ expanded: mais }} style={{ minHeight: TAP_TARGET, justifyContent: 'center' }}>
          <Text style={{ color: tk.destaqueTexto, fontWeight: '700', fontSize: 15 }}>
            {mais ? '▲ Menos detalhes' : `▼ Mais detalhes (${nomeConta(contaId)}, ${dataTexto})`}
          </Text>
        </Pressable>

        {mais ? (
          <View style={{ gap: Spacing.md }}>
            {tipo !== 'transferencia' ? (
              <View style={{ gap: Spacing.sm }}>
                <Texto v="rotulo" cor="pagina">
                  CONTA
                </Texto>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: Spacing.sm }}>
                  {contasAtivas.map((c) => (
                    <Chip key={c.id} rotulo={c.nome} ativo={c.id === contaId} onPress={() => setContaId(c.id)} />
                  ))}
                </View>
              </View>
            ) : null}
            <Campo rotulo="Descrição (opcional)" valor={descricao} onChange={setDescricao} placeholder="Ex.: feira da semana" maxLength={120} onFoco={() => setDescFoco(true)} onDesfoco={() => setDescFoco(false)} />
            {tipo !== 'transferencia' ? (
              <Interruptor rotulo={tipo === 'receita' ? 'Já recebi' : 'Já paguei'} detalhe={jaPago ? undefined : 'Fica em "Contas a pagar" até você marcar como pago.'} valor={jaPago} onChange={(v) => { setJaPago(v); setPagoManual(true); }} />
            ) : null}
            {!editando && tipo === 'despesa' ? (
              <View style={{ gap: Spacing.sm }}>
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <View style={{ flex: 1 }}>
                    <Interruptor rotulo="Parcelar" valor={parcelar} onChange={(v) => { setParcelar(v); if (v) setRepetir(false); }} />
                  </View>
                  <Ajuda termo="parcelar" />
                </View>
                {parcelar ? (
                  <View style={{ gap: Spacing.sm }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.md }}>
                      <Botao titulo="−" rotulo="Menos uma parcela" tipo="secundario" onPress={() => setParcelas((p) => Math.max(2, p - 1))} estilo={{ width: 56 }} />
                      <View style={{ flex: 1, alignItems: 'center' }}>
                        <Texto v="subtitulo" cor="pagina" accessibilityLabel={`${parcelas} parcelas`}>
                          {parcelas}x
                        </Texto>
                      </View>
                      <Botao titulo="+" rotulo="Mais uma parcela" tipo="secundario" onPress={() => setParcelas((p) => Math.min(24, p + 1))} estilo={{ width: 56 }} />
                    </View>
                    {porParcela ? (
                      <Texto v="corpo" cor="pagina" centro>
                        {parcelas}x de {formatarBRL(porParcela[0])}
                        {porParcela[parcelas - 1] !== porParcela[0] ? ` (a última sai ${formatarBRL(porParcela[parcelas - 1])})` : ''}
                      </Texto>
                    ) : (
                      <Texto v="pequeno" cor="suave" centro>
                        Digite o valor total da compra.
                      </Texto>
                    )}
                  </View>
                ) : null}
              </View>
            ) : null}
            {!editando && tipo !== 'transferencia' ? (
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <View style={{ flex: 1 }}>
                  <Interruptor rotulo="Repetir todo mês" detalhe={repetir ? `Todo dia ${diaDe(data)}, o app cria o lançamento sozinho.` : undefined} valor={repetir} onChange={(v) => { setRepetir(v); if (v) setParcelar(false); }} />
                </View>
                <Ajuda termo="recorrencia" />
              </View>
            ) : null}
            {emGrupo ? (
              <Texto v="pequeno" cor="suave">
                Parcela {editando?.parcelaNumero} de {editando?.parcelaTotal}. Ao salvar, você escolhe se vale só para esta ou também para as outras. A data muda só nesta parcela.
              </Texto>
            ) : null}
            {editando ? <Botao titulo="Excluir lançamento" tipo="perigo" onPress={pedirExclusao} desabilitado={salvando} /> : null}
          </View>
        ) : null}
      </ScrollView>

      <View style={{ paddingHorizontal: Spacing.lg, gap: Spacing.sm, paddingTop: Spacing.sm, borderTopWidth: 1, borderTopColor: tema.line }}>
        {!descFoco ? <Teclado onTecla={aoTocarTecla} /> : null}
        <Botao titulo={salvando ? 'Salvando...' : 'Salvar'} onPress={salvar} grande carregando={salvando} cheio rotulo="Salvar lançamento" />
      </View>

      <SeletorData
        visivel={seletorData}
        valor={data}
        onFechar={() => setSeletorData(false)}
        onEscolher={(d) => {
          setData(d);
          setSeletorData(false);
        }}
      />

      <Folha visivel={escopoPendente !== null} onFechar={() => setEscopoPendente(null)} titulo={escopoPendente?.acao === 'excluir' ? 'Excluir quais parcelas?' : 'Salvar em quais parcelas?'}>
        {(
          [
            ['esta', 'Só esta parcela'],
            ['proximas', 'Esta e as próximas'],
            ['todas', 'Todas as parcelas'],
          ] as [EscopoParcela, string][]
        ).map(([id, rotulo]) => (
          <Botao
            key={id}
            titulo={rotulo}
            tipo={escopoPendente?.acao === 'excluir' ? 'perigo' : 'secundario'}
            onPress={() => {
              const acao = escopoPendente?.acao;
              setEscopoPendente(null);
              if (acao === 'excluir') excluirDe(id);
              else gravar(id);
            }}
          />
        ))}
      </Folha>
    </View>
  );
}
