import React, { useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Modal, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { casa } from '@/constants/casaStyles';
import { Casa, Radius, Sheet, Spacing, TAP_TARGET } from '@/constants/design';
import {
  LIMITE_BYTES,
  decodificarBytes,
  detectarDuplicados,
  gerarModeloCsv,
  interpretarCsv,
  planejarImportacao,
  type EscolhaDuplicado,
  type ResultadoLeitura,
} from '@/lib/compras/csv';
import { formatarCentavos } from '@/lib/compras/dinheiro';
import { textoDoErro, logCompras } from '@/lib/compras/erros';
import { escolherArquivoCsv, salvarCsv } from '@/lib/compras/arquivo';
import { TermoComAjuda } from '@/components/ajuda/TermoComAjuda';
import { gravarImportacao, type ListaCompras, type PessoaImportacao, type ResultadoImportacao } from '@/hooks/useCompras';
import type { ShoppingItem } from '@/types/database';

export interface ImportacaoConcluida {
  listId: string;
  resultado: ResultadoImportacao;
  resumo: string;
}

interface Props {
  visible: boolean;
  onClose: () => void;
  listaAtual: ListaCompras;
  itens: ShoppingItem[];
  pessoa: PessoaImportacao | null;
  criarLista: () => Promise<ListaCompras>;
  onConcluido: (r: ImportacaoConcluida) => void;
}

const ESCOLHAS: { valor: EscolhaDuplicado; rotulo: string }[] = [
  { valor: 'somar', rotulo: 'Somar quantidade' },
  { valor: 'ignorar', rotulo: 'Ignorar' },
  { valor: 'adicionar', rotulo: 'Adicionar mesmo assim' },
];

/** Importar itens de um arquivo ou texto CSV, com pré-visualização antes de gravar. */
export function ImportarCsvModal({ visible, onClose, listaAtual, itens, pessoa, criarLista, onConcluido }: Props) {
  const [texto, setTexto] = useState('');
  const [leitura, setLeitura] = useState<ResultadoLeitura | null>(null);
  const [destino, setDestino] = useState<'atual' | 'nova'>('atual');
  const [escolha, setEscolha] = useState<EscolhaDuplicado>('somar');
  const [erro, setErro] = useState<string | null>(null);
  const [progresso, setProgresso] = useState<{ feito: number; total: number } | null>(null);
  const [lendo, setLendo] = useState(false);
  // Trava contra toque duplo: o estado só atualiza no próximo render.
  const gravando = useRef(false);

  const existentes = useMemo(
    () => itens.map((i) => ({ id: i.id, product: i.product, unit: i.unit, quantity: i.quantity })),
    [itens]
  );
  const linhas = useMemo(
    () => (leitura ? detectarDuplicados(leitura.linhas, destino === 'atual' ? existentes : []) : []),
    [leitura, destino, existentes]
  );
  const plano = useMemo(() => planejarImportacao(linhas, escolha), [linhas, escolha]);
  const totalDuplicados = linhas.filter((l) => l.duplicadoDe).length;
  const validas = linhas.filter((l) => l.item).length;
  const comErro = linhas.length - validas;
  const nada = plano.criar.length + plano.somar.length === 0;

  const fechar = () => {
    if (progresso) return; // não fecha no meio da gravação
    setTexto('');
    setLeitura(null);
    setErro(null);
    setDestino('atual');
    setEscolha('somar');
    onClose();
  };

  const processar = (conteudo: string) => {
    const r = interpretarCsv(conteudo);
    if (r.erroGeral) {
      setLeitura(null);
      setErro(r.erroGeral);
      return;
    }
    setErro(null);
    setLeitura(r);
  };

  const escolherArquivo = async () => {
    setErro(null);
    setLendo(true);
    try {
      const arq = await escolherArquivoCsv();
      if (arq) processar(decodificarBytes(arq.bytes));
    } catch (e) {
      const code = (e as { code?: string })?.code;
      if (code === 'arquivo-grande') setErro('O arquivo passa de 1 MB. Divida em arquivos menores.');
      else setErro(textoDoErro(logCompras('abrir arquivo csv', { code: 'arquivo' })));
    } finally {
      setLendo(false);
    }
  };

  const lerTextoColado = () => {
    if (texto.length > LIMITE_BYTES) {
      setErro('O texto passa de 1 MB. Divida em partes menores.');
      return;
    }
    processar(texto);
  };

  const baixarModelo = async () => {
    try {
      await salvarCsv('modelo-lista-de-compras.csv', gerarModeloCsv());
    } catch (e) {
      setErro(textoDoErro(logCompras('baixar modelo', e)));
    }
  };

  const importar = async () => {
    if (gravando.current || nada || !pessoa) return;
    gravando.current = true;
    setErro(null);
    setProgresso({ feito: 0, total: plano.criar.length + plano.somar.length });
    try {
      const lista = destino === 'nova' ? await criarLista() : listaAtual;
      const quantidades = new Map(itens.map((i) => [i.id, i.quantity]));
      const resultado = await gravarImportacao(lista.id, plano, quantidades, pessoa, (feito, total) =>
        setProgresso({ feito, total })
      );
      const partes = [`${resultado.criados} ${resultado.criados === 1 ? 'item adicionado' : 'itens adicionados'}`];
      if (resultado.somados.length) partes.push(`${resultado.somados.length} ${resultado.somados.length === 1 ? 'somado' : 'somados'}`);
      if (plano.ignorados) partes.push(`${plano.ignorados} ${plano.ignorados === 1 ? 'ignorado' : 'ignorados'}`);
      if (plano.comErro) partes.push(`${plano.comErro} com erro`);
      const resumo = partes.join(', ');
      setProgresso(null);
      gravando.current = false;
      setTexto('');
      setLeitura(null);
      onConcluido({ listId: lista.id, resultado, resumo });
      onClose();
    } catch (e) {
      const a = logCompras('gravar importacao', e);
      setErro(`${textoDoErro(a)} Itens já gravados ficam na lista e podem ser apagados na tela.`);
      setProgresso(null);
      gravando.current = false;
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={fechar}>
      <View style={casa.modalOverlay}>
        <View style={casa.modalContent}>
          <View style={casa.modalGrabber} />
          <View style={casa.modalHeader}>
            <Text style={casa.modalTitle} accessibilityRole="header">Importar CSV</Text>
            <TouchableOpacity style={styles.fechar} onPress={fechar} accessibilityRole="button" accessibilityLabel="Fechar">
              <Text style={casa.closeModalIcon}>✕</Text>
            </TouchableOpacity>
          </View>

          <ScrollView style={casa.modalBody} keyboardShouldPersistTaps="handled">
            {erro ? (
              <View style={styles.erroBox} accessibilityLiveRegion="assertive" accessibilityRole="alert">
                <Text style={styles.erroTexto}>{erro}</Text>
              </View>
            ) : null}

            {!leitura ? (
              <>
                <TermoComAjuda texto="O que é CSV?" termo="csv" corTexto={Sheet.label} corFundo={Sheet.input} estiloTexto={{ fontSize: 13, fontWeight: '600' }} />
                <Text style={styles.ajuda}>
                  Traga uma lista de uma planilha. A coluna Item é a única obrigatória. As outras são Quantidade,
                  Unidade, Categoria (corredor), Preço, Rede e Observação. Até 500 itens e 1 MB.
                </Text>
                <Botao rotulo={lendo ? 'Abrindo...' : 'Escolher arquivo CSV'} onPress={escolherArquivo} primario desabilitado={lendo} />
                <Botao rotulo="Baixar modelo de CSV" onPress={baixarModelo} />

                <Text style={[casa.formLabel, { marginTop: Spacing.lg }]}>Ou cole o texto do CSV</Text>
                <TextInput
                  style={[casa.formInput, styles.areaTexto]}
                  value={texto}
                  onChangeText={setTexto}
                  multiline
                  placeholder={'Item;Quantidade;Unidade\nArroz;2;kg'}
                  placeholderTextColor={Sheet.placeholder}
                  accessibilityLabel="Colar texto do CSV"
                  autoCapitalize="none"
                  autoCorrect={false}
                />
                <Botao rotulo="Ler texto colado" onPress={lerTextoColado} desabilitado={!texto.trim()} />
              </>
            ) : (
              <>
                <View style={styles.resumo} accessibilityLiveRegion="polite">
                  <Numero valor={linhas.length} rotulo="no arquivo" />
                  <Numero valor={validas} rotulo="válidas" />
                  <Numero valor={comErro} rotulo="com erro" alerta={comErro > 0} />
                </View>

                <Text style={casa.formLabel}>Onde colocar</Text>
                <View style={styles.linhaChips}>
                  <Chip rotulo={`Esta lista (${listaAtual.nome})`} ativo={destino === 'atual'} onPress={() => setDestino('atual')} />
                  <Chip rotulo="Lista nova (nome pela data)" ativo={destino === 'nova'} onPress={() => setDestino('nova')} />
                </View>

                {totalDuplicados > 0 ? (
                  <>
                    <Text style={[casa.formLabel, { marginTop: Spacing.md }]}>
                      {totalDuplicados} {totalDuplicados === 1 ? 'item já está' : 'itens já estão'} na lista. O que fazer?
                    </Text>
                    <View style={styles.linhaChips}>
                      {ESCOLHAS.map((e) => (
                        <Chip key={e.valor} rotulo={e.rotulo} ativo={escolha === e.valor} onPress={() => setEscolha(e.valor)} />
                      ))}
                    </View>
                  </>
                ) : null}

                <Text style={[casa.formLabel, { marginTop: Spacing.md }]}>Pré-visualização</Text>
                <View style={styles.tabela}>
                  <ScrollView nestedScrollEnabled style={styles.tabelaRolagem}>
                    {linhas.map((l) => (
                      <View
                        key={l.linha}
                        style={[styles.linhaTabela, l.erro ? styles.linhaErro : l.duplicadoDe ? styles.linhaDup : null]}
                        accessibilityLabel={
                          l.erro ?? `${l.item?.product}${l.duplicadoDe ? ', já está na lista' : ''}`
                        }
                      >
                        <Text style={styles.numLinha}>{l.linha}</Text>
                        <View style={{ flex: 1 }}>
                          {l.item ? (
                            <>
                              <Text style={styles.itemNome} numberOfLines={1}>{l.item.product}</Text>
                              <Text style={styles.itemMeta} numberOfLines={1}>
                                {`${String(l.item.quantity).replace('.', ',')} ${l.item.unit} · ${l.item.aisle}`}
                                {l.item.priceCents != null ? ` · ${formatarCentavos(l.item.priceCents)}` : ''}
                                {l.item.rede ? ` · ${l.item.rede}` : ''}
                              </Text>
                              {l.duplicadoDe ? <Text style={styles.nota}>já está na lista</Text> : null}
                              {!l.duplicadoDe && l.repetidoNoArquivo ? <Text style={styles.nota}>repetido no arquivo</Text> : null}
                              {l.aviso ? <Text style={styles.nota}>{l.aviso}</Text> : null}
                            </>
                          ) : (
                            <Text style={styles.erroLinha}>{l.erro}</Text>
                          )}
                        </View>
                      </View>
                    ))}
                  </ScrollView>
                </View>
                <Text style={styles.ajuda}>
                  Vão entrar {plano.criar.length}
                  {plano.somar.length ? `, somar em ${plano.somar.length}` : ''}
                  {plano.ignorados ? `, ignorar ${plano.ignorados}` : ''}
                  {plano.comErro ? `, pular ${plano.comErro} com erro` : ''}.
                </Text>
                <Botao rotulo="Escolher outro arquivo" onPress={() => { setLeitura(null); setErro(null); }} />
              </>
            )}
            <View style={{ height: Spacing.lg }} />
          </ScrollView>

          {progresso ? (
            <View style={styles.progressoBox} accessibilityLiveRegion="polite">
              <ActivityIndicator color={Casa.accent} />
              <View style={{ flex: 1 }}>
                <Text style={styles.itemMeta}>Gravando {progresso.feito} de {progresso.total}...</Text>
                <View style={styles.barra}>
                  <View style={[styles.barraCheia, { width: `${progresso.total ? (progresso.feito / progresso.total) * 100 : 0}%` }]} />
                </View>
              </View>
            </View>
          ) : null}

          {leitura ? (
            <View style={casa.modalActions}>
              <TouchableOpacity style={[casa.cancelBtn, styles.alvo]} onPress={fechar} disabled={!!progresso} accessibilityRole="button">
                <Text style={casa.cancelBtnText}>Cancelar</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[casa.confirmBtn, styles.alvo, (nada || !!progresso || !pessoa) && styles.desabilitado]}
                onPress={importar}
                disabled={nada || !!progresso || !pessoa}
                accessibilityRole="button"
                accessibilityState={{ disabled: nada || !!progresso || !pessoa }}
                accessibilityLabel={`Importar ${plano.criar.length + plano.somar.length} itens`}
              >
                <Text style={casa.confirmBtnText}>Importar {plano.criar.length + plano.somar.length}</Text>
              </TouchableOpacity>
            </View>
          ) : null}
        </View>
      </View>
    </Modal>
  );
}

function Botao({ rotulo, onPress, primario, desabilitado }: { rotulo: string; onPress: () => void; primario?: boolean; desabilitado?: boolean }) {
  return (
    <TouchableOpacity
      style={[primario ? casa.confirmBtn : casa.cancelBtn, styles.alvo, styles.botaoCheio, desabilitado && styles.desabilitado]}
      onPress={onPress}
      disabled={desabilitado}
      activeOpacity={0.8}
      accessibilityRole="button"
      accessibilityLabel={rotulo}
      accessibilityState={{ disabled: !!desabilitado }}
    >
      <Text style={primario ? casa.confirmBtnText : casa.cancelBtnText}>{rotulo}</Text>
    </TouchableOpacity>
  );
}

function Chip({ rotulo, ativo, onPress }: { rotulo: string; ativo: boolean; onPress: () => void }) {
  return (
    <TouchableOpacity
      style={[casa.sheetChip, styles.chipAlvo, ativo && casa.sheetChipActive]}
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected: ativo }}
      accessibilityLabel={rotulo}
    >
      <Text style={[casa.sheetChipText, ativo && casa.sheetChipTextActive]}>{rotulo}</Text>
    </TouchableOpacity>
  );
}

function Numero({ valor, rotulo, alerta }: { valor: number; rotulo: string; alerta?: boolean }) {
  return (
    <View style={styles.numero} accessible accessibilityLabel={`${valor} ${rotulo}`}>
      <Text style={[styles.numeroValor, alerta && { color: Casa.danger }]}>{valor}</Text>
      <Text style={styles.itemMeta}>{rotulo}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  fechar: { width: TAP_TARGET, height: TAP_TARGET, alignItems: 'center', justifyContent: 'center' },
  alvo: { minHeight: TAP_TARGET },
  chipAlvo: { minHeight: TAP_TARGET, justifyContent: 'center' },
  botaoCheio: { flex: 0, marginBottom: Spacing.sm },
  desabilitado: { opacity: 0.45 },
  ajuda: { fontSize: 13, color: Sheet.muted, lineHeight: 19, marginBottom: Spacing.md },
  erroBox: { backgroundColor: Sheet.input, borderLeftWidth: 4, borderLeftColor: Casa.danger, padding: Spacing.md, borderRadius: Radius.sm, marginBottom: Spacing.md },
  erroTexto: { fontSize: 13, color: Casa.danger, fontWeight: '600', lineHeight: 18 },
  areaTexto: { minHeight: 110, textAlignVertical: 'top', marginBottom: Spacing.sm },
  resumo: { flexDirection: 'row', gap: Spacing.sm, marginBottom: Spacing.md },
  numero: { flex: 1, backgroundColor: Sheet.input, borderRadius: Radius.md, padding: Spacing.md, alignItems: 'center' },
  numeroValor: { fontSize: 22, fontWeight: '700', color: Sheet.title },
  linhaChips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  tabela: { borderWidth: 1, borderColor: Sheet.inputLine, borderRadius: Radius.md, overflow: 'hidden', marginBottom: Spacing.sm },
  tabelaRolagem: { maxHeight: 260 },
  linhaTabela: { flexDirection: 'row', gap: Spacing.sm, padding: Spacing.sm + 2, borderBottomWidth: 1, borderBottomColor: Sheet.line },
  linhaErro: { backgroundColor: Sheet.input },
  linhaDup: { backgroundColor: Casa.surfaceWarm },
  numLinha: { width: 28, fontSize: 11, color: Sheet.muted, fontWeight: '700' },
  itemNome: { fontSize: 14, fontWeight: '600', color: Sheet.title },
  itemMeta: { fontSize: 12, color: Sheet.muted },
  nota: { fontSize: 11, color: Casa.accent, fontWeight: '600' },
  erroLinha: { fontSize: 13, color: Casa.danger, fontWeight: '600' },
  progressoBox: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, paddingHorizontal: Spacing.xl, paddingTop: Spacing.md },
  barra: { height: 8, backgroundColor: Sheet.line, borderRadius: 4, overflow: 'hidden', marginTop: Spacing.xs },
  barraCheia: { height: '100%', backgroundColor: Casa.accent, borderRadius: 4 },
});
