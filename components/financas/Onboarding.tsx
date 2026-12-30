// Configuração inicial em 3 passos (pode pular): renda, contas fixas e método.
// Termina com o Resumo já preenchido (salário e contas fixas do mês criados).
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Radius, Spacing } from '@/constants/design';
import { useFinancas } from '@/context/FinancasContext';
import { sugerirOrcamentos } from '@/lib/financas/calculos';
import { mesDe } from '@/lib/financas/datas';
import { formatarBRL } from '@/lib/financas/dinheiro';
import { formatarErroFin } from '@/lib/financas/erros';
import { METODOS, exemploDoMetodo } from '@/lib/financas/metodos';
import type { MetodoPlanejamento, Recorrencia } from '@/lib/financas/tipos';
import { toqueDeSucesso } from '@/services/financas/haptico';
import { Ajuda, Botao, Campo, CampoMoeda, Chip, Folha, Texto } from './ui';
import { useUi } from './uiContexto';

interface ContaFixa {
  chave: number;
  nome: string;
  valor: number;
  dia: string;
  categoriaId: string;
}

const SUGESTOES: { nome: string; categoriaId: string }[] = [
  { nome: 'Aluguel', categoriaId: 'moradia' },
  { nome: 'Luz', categoriaId: 'moradia' },
  { nome: 'Água', categoriaId: 'moradia' },
  { nome: 'Internet', categoriaId: 'moradia' },
  { nome: 'Celular', categoriaId: 'moradia' },
  { nome: 'Escola', categoriaId: 'educacao' },
  { nome: 'Plano de saúde', categoriaId: 'saude' },
];

export function Onboarding({ aberto, onFechar }: { aberto: boolean; onFechar: () => void }) {
  const f = useFinancas();
  const { mostrarAviso } = useUi();
  const [passo, setPasso] = useState(0);
  const [renda, setRenda] = useState(f.config.rendaMensalCentavos ?? 0);
  const [diaRenda, setDiaRenda] = useState('5');
  const [fixas, setFixas] = useState<ContaFixa[]>([]);
  const [metodo, setMetodo] = useState<MetodoPlanejamento>('50-30-20');
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const diaValido = (s: string) => {
    const n = parseInt(s, 10);
    return Number.isInteger(n) && n >= 1 && n <= 31 ? n : 1;
  };

  async function pular() {
    await f.salvarConfig({ onboardingFeito: true });
    onFechar();
  }

  async function concluir() {
    if (salvando) return;
    setSalvando(true);
    setErro(null);
    const conta = f.contas.find((c) => !c.arquivada);
    const mes = mesDe(f.hoje);
    const criadas: Recorrencia[] = [];
    const novas: Omit<Recorrencia, 'ultimoMes' | 'ativa' | 'id'>[] = [];
    if (renda > 0) {
      novas.push({ tipo: 'receita', valorCentavos: renda, descricao: 'Salário', categoriaId: 'salario', contaId: conta?.id ?? null, dia: diaValido(diaRenda), inicioMes: mes });
    }
    for (const c of fixas) {
      if (c.valor > 0 && c.nome.trim()) {
        novas.push({ tipo: 'despesa', valorCentavos: c.valor, descricao: c.nome.trim(), categoriaId: c.categoriaId, contaId: conta?.id ?? null, dia: diaValido(c.dia), inicioMes: mes });
      }
    }
    for (const n of novas) {
      const r = await f.salvarRecorrencia(n);
      if (!r.ok) {
        setErro(formatarErroFin(r.erro));
        setSalvando(false);
        return;
      }
      criadas.push({ ...n, id: r.valor, ativa: true, ultimoMes: null });
    }
    const gerou = await f.gerarRecorrenciasAgora(criadas);
    if (!gerou.ok) {
      setErro(formatarErroFin(gerou.erro));
      setSalvando(false);
      return;
    }
    if (renda > 0) {
      const limites = sugerirOrcamentos({ metodo, rendaCentavos: renda, categorias: f.categorias, paguePrimeiroPct: 10 });
      if (Object.keys(limites).length) await f.salvarOrcamentos(limites);
    }
    const ok = await f.salvarConfig({ onboardingFeito: true, rendaMensalCentavos: renda > 0 ? renda : null, metodo, paguePrimeiroPct: 10 });
    setSalvando(false);
    if (!ok.ok) {
      setErro(formatarErroFin(ok.erro));
      return;
    }
    toqueDeSucesso();
    mostrarAviso({ texto: 'Tudo pronto! Seu resumo já está preenchido.' });
    setPasso(0);
    onFechar();
  }

  const titulos = ['1 de 3: sua renda', '2 de 3: contas fixas', '3 de 3: como organizar'];

  return (
    <Folha visivel={aberto} onFechar={pular} titulo={titulos[passo]} cheia>
      {passo === 0 ? (
        <View style={{ gap: Spacing.md }}>
          <Texto v="corpo" cor="pagina">
            Quanto você recebe por mês, em média? Isso monta o seu resumo e os exemplos dos próximos passos.
          </Texto>
          <CampoMoeda rotulo="Renda mensal" centavos={renda} onChange={setRenda} />
          <Campo rotulo="Dia do mês em que recebe" valor={diaRenda} onChange={(t) => setDiaRenda(t.replace(/\D/g, '').slice(0, 2))} teclado="numeric" maxLength={2} />
        </View>
      ) : null}

      {passo === 1 ? (
        <View style={{ gap: Spacing.md }}>
          <Texto v="corpo" cor="pagina">
            Toque nas que você tem. Elas viram contas a pagar todo mês, sozinhas.
          </Texto>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: Spacing.sm }}>
            {SUGESTOES.map((s) => (
              <Chip
                key={s.nome}
                rotulo={`+ ${s.nome}`}
                ativo={false}
                rotuloAcess={`Adicionar ${s.nome}`}
                onPress={() => setFixas((l) => [...l, { chave: Date.now() + l.length, nome: s.nome, valor: 0, dia: '10', categoriaId: s.categoriaId }])}
              />
            ))}
            <Chip rotulo="+ Outra" onPress={() => setFixas((l) => [...l, { chave: Date.now() + l.length, nome: '', valor: 0, dia: '10', categoriaId: 'outros' }])} />
          </View>
          {fixas.map((c) => (
            <View key={c.chave} style={{ gap: Spacing.sm, borderWidth: 1, borderColor: 'transparent' }}>
              <Campo rotulo="Nome da conta" valor={c.nome} onChange={(t) => setFixas((l) => l.map((x) => (x.chave === c.chave ? { ...x, nome: t } : x)))} maxLength={60} />
              <View style={{ flexDirection: 'row', gap: Spacing.md }}>
                <View style={{ flex: 2 }}>
                  <CampoMoeda rotulo="Valor" centavos={c.valor} onChange={(v) => setFixas((l) => l.map((x) => (x.chave === c.chave ? { ...x, valor: v } : x)))} />
                </View>
                <View style={{ flex: 1 }}>
                  <Campo rotulo="Dia" valor={c.dia} onChange={(t) => setFixas((l) => l.map((x) => (x.chave === c.chave ? { ...x, dia: t.replace(/\D/g, '').slice(0, 2) } : x)))} teclado="numeric" maxLength={2} />
                </View>
              </View>
              <Botao titulo={`Remover ${c.nome || 'esta conta'}`} tipo="fantasma" onPress={() => setFixas((l) => l.filter((x) => x.chave !== c.chave))} />
            </View>
          ))}
          {fixas.length === 0 ? (
            <Texto v="pequeno" cor="suave">
              Sem contas fixas agora? Tudo bem, dá para adicionar depois em Mais.
            </Texto>
          ) : null}
        </View>
      ) : null}

      {passo === 2 ? (
        <View style={{ gap: Spacing.md }}>
          <Texto v="corpo" cor="pagina">
            Escolha um jeito de dividir sua renda. Dá para trocar quando quiser em Planejar.
          </Texto>
          {METODOS.map((m) => {
            const ativo = m.id === metodo;
            return (
              <Pressable
                key={m.id}
                onPress={() => setMetodo(m.id)}
                accessibilityRole="radio"
                accessibilityLabel={m.nome}
                accessibilityState={{ selected: ativo }}
                style={{ borderRadius: Radius.lg, borderWidth: ativo ? 2.5 : 1, borderColor: ativo ? f.tema.accent : f.tema.line, backgroundColor: f.tema.card, padding: Spacing.lg, gap: 4 }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <Text style={{ flex: 1, color: f.tema.text, fontSize: 16, fontWeight: '800' }}>{ativo ? `✓ ${m.nome}` : m.nome}</Text>
                  <Ajuda termo={m.termo} />
                </View>
                <Texto v="pequeno" cor="suave">
                  {m.explicacao}
                </Texto>
                <Texto v="pequeno">{exemploDoMetodo(m.id, renda)}</Texto>
              </Pressable>
            );
          })}
        </View>
      ) : null}

      {erro ? (
        <Texto v="corpo" cor="despesa" estilo={{ fontWeight: '600' }}>
          {erro}
        </Texto>
      ) : null}

      <View style={{ flexDirection: 'row', gap: Spacing.md, marginTop: Spacing.md }}>
        {passo > 0 ? <Botao titulo="Voltar" tipo="secundario" onPress={() => setPasso(passo - 1)} estilo={{ flex: 1 }} /> : <Botao titulo="Pular" tipo="fantasma" onPress={pular} estilo={{ flex: 1 }} rotulo="Pular a configuração" />}
        {passo < 2 ? (
          <Botao titulo="Continuar" onPress={() => setPasso(passo + 1)} estilo={{ flex: 1 }} />
        ) : (
          <Botao titulo={salvando ? 'Montando...' : 'Concluir'} onPress={concluir} carregando={salvando} estilo={{ flex: 1 }} rotulo={`Concluir configuração com renda de ${formatarBRL(renda)}`} />
        )}
      </View>
    </Folha>
  );
}
