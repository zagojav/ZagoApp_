// Resumo: o maior número da tela é "Sobrou no mês", logo abaixo o quanto
// pode gastar por dia. Depois entradas, saídas, contas a pagar, alertas,
// rosca por categoria, barras de 6 meses e comparação com o mês anterior.
import { useMemo } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { Radius, Spacing } from '@/constants/design';
import { useFinancas } from '@/context/FinancasContext';
import { gerarAlertas } from '@/lib/financas/alertas';
import { baseParaGastar, podeGastarPorDia } from '@/lib/financas/calculos';
import { adicionarDias, diasRestantesNoMes, mesAnterior, mesDe, nomeDoMes, ultimosMeses } from '@/lib/financas/datas';
import { formatarBRL, percentual } from '@/lib/financas/dinheiro';
import { calcularResumoDe } from '@/lib/financas/resumo';
import { RESUMO_VAZIO } from '@/lib/financas/tipos';
import { Ajuda, Botao, Cartao, EstadoVazio, Skeleton, Texto, Valor } from './ui';
import { BarrasMensais, Rosca, limitarFatias, type Fatia } from './graficos';
import { SeletorMes } from './SeletorMes';
import { useUi } from './uiContexto';

export function ResumoTela() {
  const f = useFinancas();
  const { tema, tk, mes, hoje, resumos, orcamentos, categorias, pendentes, metas, config, carregando, extrato } = f;
  const { abrirLancar } = useUi();

  // Se o resumo agregado do mês não chegou (ainda carregando ou a consulta falhou), calcula na
  // hora a partir dos lançamentos do mês já carregados: o Resumo nunca mostra zero tendo lançamento.
  const extratoDoMes = useMemo(() => extrato.itens.filter((t) => mesDe(t.data) === mes), [extrato.itens, mes]);
  const resumoReal = resumos[mes];
  const r = resumoReal ?? (extratoDoMes.length ? calcularResumoDe(extratoDoMes, mes) : RESUMO_VAZIO);
  const resumoAproximado = !resumoReal && extratoDoMes.length > 0;
  const anterior = resumos[mesAnterior(mes)];
  const ehMesAtual = mes === mesDe(hoje);
  const sobrou = r.entrou - r.saiu;

  const dados = useMemo(() => {
    const despesasPendentes = pendentes.filter((t) => t.tipo === 'despesa' && !t.pago);
    const em7 = despesasPendentes.filter((t) => t.data >= hoje && t.data <= adicionarDias(hoje, 7));
    const orcTotal = orcamentos.reduce((s, o) => s + o.limiteCentavos, 0);
    const orcGasto = orcamentos.reduce((s, o) => s + (r.porCategoria[o.categoriaId] ?? 0), 0);
    const restante = orcamentos.length ? Math.max(0, orcTotal - orcGasto) : null;
    const base = baseParaGastar({ sobrouCentavos: sobrou, aPagarCentavos: r.aPagar, orcamentoRestanteCentavos: restante });
    return {
      em7Total: em7.reduce((s, t) => s + t.valorCentavos, 0),
      em7Qtd: em7.length,
      base,
      porDia: podeGastarPorDia(base, hoje),
    };
  }, [pendentes, hoje, orcamentos, r, sobrou]);

  const alertas = useMemo(
    () =>
      gerarAlertas({ hoje, mes, resumo: r, resumoAnterior: anterior, orcamentos, categorias, pendentes, metas, dispensados: config.alertasDispensados }),
    [hoje, mes, r, anterior, orcamentos, categorias, pendentes, metas, config.alertasDispensados]
  );

  const fatias = useMemo(() => {
    const itens: Fatia[] = Object.entries(r.porCategoria)
      .filter(([, v]) => v > 0)
      .map(([id, valor]) => {
        const c = categorias.find((x) => x.id === id);
        return { id, rotulo: c?.nome ?? 'Sem categoria', icone: c?.icone, valor, cor: '' };
      })
      .sort((a, b) => b.valor - a.valor);
    return limitarFatias(itens, 6, tk.suave).map((fa, i) => (fa.id === 'outros-agrupado' ? fa : { ...fa, cor: tk.categorias[i % tk.categorias.length] }));
  }, [r.porCategoria, categorias, tk]);

  const pontos = useMemo(
    () => ultimosMeses(mes, 6).map((m) => ({ mes: m, entrou: resumos[m]?.entrou ?? 0, saiu: resumos[m]?.saiu ?? 0 })),
    [mes, resumos]
  );

  const vazio = r.entrou === 0 && r.saiu === 0 && r.aPagar === 0 && r.aReceber === 0;

  if (carregando) {
    return (
      <View style={{ padding: Spacing.lg, gap: Spacing.md }} accessibilityLabel="Carregando o resumo" accessibilityRole="progressbar">
        <Skeleton altura={150} estilo={{ borderRadius: Radius.lg }} />
        <View style={{ flexDirection: 'row', gap: Spacing.md }}>
          <Skeleton altura={90} largura="31%" />
          <Skeleton altura={90} largura="31%" />
          <Skeleton altura={90} largura="31%" />
        </View>
        <Skeleton altura={220} estilo={{ borderRadius: Radius.lg }} />
      </View>
    );
  }

  const comparar = (atual: number, antes: number | undefined, nome: 'saiu' | 'entrou') => {
    if (antes === undefined || antes === 0) return null;
    const dif = atual - antes;
    if (dif === 0) return null;
    const mais = dif > 0;
    const pct = percentual(Math.abs(dif), antes);
    const mesNome = nomeDoMes(mesAnterior(mes)).split(' de ')[0];
    return { mais, texto: `${nome === 'saiu' ? 'Saiu' : 'Entrou'} ${formatarBRL(Math.abs(dif))} ${mais ? 'a mais' : 'a menos'} que em ${mesNome} (${pct}%)`, dif };
  };
  const cmpSaiu = comparar(r.saiu, anterior?.saiu, 'saiu');
  const cmpEntrou = comparar(r.entrou, anterior?.entrou, 'entrou');

  const diasRest = diasRestantesNoMes(hoje);

  return (
    <ScrollView contentContainerStyle={{ padding: Spacing.lg, paddingBottom: 140, gap: Spacing.md }} keyboardShouldPersistTaps="handled">
      <SeletorMes />

      {resumoAproximado ? (
        <Texto v="pequeno" cor="suave">
          {extrato.fim
            ? 'Calculado a partir dos lançamentos deste mês (o resumo salvo não chegou ainda).'
            : 'Calculado a partir dos lançamentos já carregados deste mês; pode estar incompleto.'}
        </Texto>
      ) : null}

      {/* Cartão principal */}
      <View
        accessible
        accessibilityLabel={`${sobrou >= 0 ? 'Sobrou' : 'Faltou'} no mês ${f.oculto ? 'valor oculto' : formatarBRL(Math.abs(sobrou))}. ${ehMesAtual ? (f.oculto ? 'Você pode gastar um valor por dia até o fim do mês.' : `Você pode gastar ${formatarBRL(dados.porDia)} por dia até o fim do mês.`) : ''}`}
        style={{ backgroundColor: tema.statsBg, borderRadius: Radius.xl, padding: Spacing.xl, gap: Spacing.sm }}
      >
        <Text style={{ color: tk.heroRotulo, fontSize: 14, fontWeight: '800', letterSpacing: 0.4 }}>
          {sobrou >= 0 ? 'SOBROU NO MÊS' : 'FALTOU NO MÊS'}
        </Text>
        <Valor centavos={sobrou} v="enorme" corFixa={tk.heroTexto} estilo={{ fontSize: 42 }} />
        {ehMesAtual ? (
          <View style={{ borderTopWidth: 1, borderTopColor: tema.statsDivider, paddingTop: Spacing.md, gap: 2 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <Text style={{ color: tk.heroRotulo, fontSize: 14, fontWeight: '600', flex: 1 }}>
                Você pode gastar por dia até o fim do mês
              </Text>
              <Ajuda termo="pode-gastar" />
            </View>
            {dados.base > 0 ? (
              <Valor centavos={dados.porDia} v="grande" corFixa={tk.heroTexto} />
            ) : (
              <Text style={{ color: tk.heroTexto, fontSize: 16, fontWeight: '700' }}>Nada sobrando agora. Segure os gastos por enquanto.</Text>
            )}
            <Text style={{ color: tk.heroRotulo, fontSize: 13 }}>
              {diasRest === 1 ? 'Falta 1 dia (hoje)' : `Faltam ${diasRest} dias, contando hoje`}
            </Text>
          </View>
        ) : (
          <Text style={{ color: tk.heroRotulo, fontSize: 13 }}>Este mês já passou. Veja o que aconteceu abaixo.</Text>
        )}
      </View>

      {/* Entrou, saiu, contas a pagar */}
      <View style={{ flexDirection: 'row', gap: Spacing.sm }}>
        <Cartao estilo={{ flex: 1, padding: Spacing.md, gap: 4 }}>
          <Texto v="rotulo" cor="suave">
            ▲ ENTROU
          </Texto>
          <Valor centavos={r.entrou} tipo="receita" v="pequeno" semSeta estilo={{ fontWeight: '800', fontSize: 15 }} />
          {r.aReceber > 0 ? (
            <Texto v="pequeno" cor="suave">
              + {f.oculto ? 'R$ ••••' : formatarBRL(r.aReceber)} a receber
            </Texto>
          ) : null}
        </Cartao>
        <Cartao estilo={{ flex: 1, padding: Spacing.md, gap: 4 }}>
          <Texto v="rotulo" cor="suave">
            ▼ SAIU
          </Texto>
          <Valor centavos={r.saiu} tipo="despesa" v="pequeno" semSeta estilo={{ fontWeight: '800', fontSize: 15 }} />
        </Cartao>
        <Cartao estilo={{ flex: 1, padding: Spacing.md, gap: 4 }}>
          <Texto v="rotulo" cor="suave">
            ⏰ A PAGAR (7 DIAS)
          </Texto>
          <Valor centavos={dados.em7Total} v="pequeno" estilo={{ fontWeight: '800', fontSize: 15 }} />
          <Texto v="pequeno" cor="suave">
            {dados.em7Qtd === 0 ? 'Nenhuma conta' : dados.em7Qtd === 1 ? '1 conta' : `${dados.em7Qtd} contas`}
          </Texto>
        </Cartao>
      </View>

      {vazio ? (
        <Cartao>
          <EstadoVazio
            emoji="🧾"
            titulo={`Nada lançado em ${nomeDoMes(mes).split(' de ')[0]}`}
            texto="Anote o primeiro gasto ou ganho e o resumo ganha vida. Leva uns 5 segundos."
            acao={{ rotulo: 'Lançar agora', onPress: () => abrirLancar() }}
          />
        </Cartao>
      ) : null}

      {/* Alertas */}
      {alertas.map((a) => (
        <View
          key={a.id}
          accessibilityRole="alert"
          style={{ backgroundColor: a.nivel === 'urgente' ? tk.despesaSuave : a.nivel === 'atencao' ? tk.avisoSuave : tema.card, borderRadius: Radius.lg, borderWidth: 1.5, borderColor: a.nivel === 'urgente' ? tk.despesa : a.nivel === 'atencao' ? tk.aviso : tema.line, padding: Spacing.lg, gap: 4 }}
        >
          <Texto v="subtitulo" cor={a.nivel === 'urgente' ? 'despesa' : a.nivel === 'atencao' ? 'aviso' : 'normal'}>
            {a.nivel === 'urgente' ? '⛔ ' : a.nivel === 'atencao' ? '⚠ ' : 'ℹ '}
            {a.titulo}
          </Texto>
          <Texto v="corpo" cor={a.nivel === 'urgente' ? 'despesa' : a.nivel === 'atencao' ? 'aviso' : 'normal'}>
            {a.texto}
          </Texto>
          <Botao titulo="Dispensar" tipo="fantasma" rotulo={`Dispensar aviso: ${a.titulo}`} onPress={() => f.dispensarAlerta(a.id)} estilo={{ alignSelf: 'flex-start' }} />
        </View>
      ))}

      {/* Comparativo */}
      {cmpSaiu || cmpEntrou ? (
        <Cartao>
          <Texto v="subtitulo" estilo={{ marginBottom: 6 }}>
            Comparado com o mês passado
          </Texto>
          {cmpSaiu ? (
            <Texto v="corpo" cor={cmpSaiu.mais ? 'despesa' : 'receita'} estilo={{ fontWeight: '700' }}>
              {cmpSaiu.mais ? '▲ ' : '▼ '}
              {cmpSaiu.texto}
            </Texto>
          ) : null}
          {cmpEntrou ? (
            <Texto v="corpo" cor={cmpEntrou.mais ? 'receita' : 'despesa'} estilo={{ fontWeight: '700' }}>
              {cmpEntrou.mais ? '▲ ' : '▼ '}
              {cmpEntrou.texto}
            </Texto>
          ) : null}
        </Cartao>
      ) : null}

      {/* Rosca */}
      {fatias.length > 0 ? (
        <Cartao>
          <Texto v="subtitulo" estilo={{ marginBottom: Spacing.sm }}>
            Para onde foi o dinheiro
          </Texto>
          <Rosca fatias={fatias} titulo="Despesas do mês por categoria" />
        </Cartao>
      ) : null}

      {/* Barras */}
      {pontos.some((p) => p.entrou > 0 || p.saiu > 0) ? (
        <Cartao>
          <Texto v="subtitulo" estilo={{ marginBottom: Spacing.sm }}>
            Entrou e saiu nos últimos 6 meses
          </Texto>
          <BarrasMensais pontos={pontos} titulo="Entradas e saídas dos últimos 6 meses" />
        </Cartao>
      ) : null}
    </ScrollView>
  );
}
