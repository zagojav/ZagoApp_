import { useEffect, useMemo, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { useRouter, type Href } from 'expo-router';
import { usePets } from '@/hooks/usePets';
import { useItensMercado } from '@/hooks/useItensMercado';
import { useHidratado } from '@/hooks/useHidratado';
import { AvisoErro } from '@/components/aviso-erro';
import { ContasAVencer } from '@/components/hoje/ContasAVencer';
import { Radius, Spacing, TAP_TARGET } from '@/constants/design';
import { coresDoPerfil } from '@/utils/coresOrientacao';
import { hojeEmSaoPaulo } from '@/lib/hoje/data';
import {
  afazeresDeHoje,
  cuidadosDePets,
  itensPendentes,
  lembretesDoDia,
  type AtividadeBasica,
  type ContaAVencer,
  type LembreteBasico,
} from '@/lib/hoje/hoje';
import type { PersonId } from '@/types/database';

interface Props {
  personId: PersonId;
  atividades: AtividadeBasica[];
  lembretes: (LembreteBasico & { id: string })[];
  carregandoTarefas: boolean;
  /** Abre o lembrete para edição na própria Home. */
  aoAbrirLembrete: (id: string) => void;
  /** Contas pendentes do módulo Finanças. Sem o módulo, fica indefinido. */
  contas?: ContaAVencer[];
}

const DIAS = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

/**
 * Painel "Hoje": o que é de hoje para esta pessoa, num lugar só. Não tira
 * nada do lugar na Home: é um cartão a mais no alto. Cada linha leva à tela
 * onde o assunto mora.
 */
export function PainelHoje({ personId, atividades, lembretes, carregandoTarefas, aoAbrirLembrete, contas }: Props) {
  const router = useRouter();
  const cores = useMemo(() => coresDoPerfil(personId), [personId]);
  const hidratado = useHidratado();
  const { pets, loading: carregandoPets, error: erroPets } = usePets();
  const { itens, loading: carregandoItens, error: erroItens } = useItensMercado();

  // Atualiza a cada minuto: o painel vira o dia sozinho, sem precisar reabrir o app.
  const [agora, setAgora] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setAgora(new Date()), 60000);
    return () => clearInterval(t);
  }, []);
  const hoje = useMemo(() => hojeEmSaoPaulo(agora), [agora]);

  const afazeres = useMemo(() => afazeresDeHoje(atividades, personId, hoje), [atividades, personId, hoje]);
  const lembretesHoje = useMemo(() => lembretesDoDia(lembretes, hoje), [lembretes, hoje]);
  const cuidados = useMemo(() => cuidadosDePets(pets, hoje), [pets, hoje]);
  const faltaComprar = itensPendentes(itens);
  const afazeresPendentes = afazeres.filter((a) => !a.feito);
  const atrasados = lembretesHoje.filter((l) => l.situacao === 'atrasado').length;

  const ir = (rota: string) => router.push(rota as Href);
  const carregando = carregandoTarefas || carregandoPets || carregandoItens;
  const contasAtivas = (contas ?? []).length > 0;
  const vazio =
    afazeres.length === 0 && lembretesHoje.length === 0 && faltaComprar === 0 && cuidados.length === 0 && !contasAtivas;

  const titulo = hidratado ? `Hoje, ${DIAS[hoje.diaSemana]}, ${hoje.dia} de ${MESES[hoje.mes - 1]}` : 'Hoje';

  return (
    <View style={[styles.cartao, { backgroundColor: cores.cartao, borderColor: cores.linha }]} accessibilityLabel="Painel Hoje">
      <Text style={[styles.titulo, { color: cores.texto }]} accessibilityRole="header">
        {titulo}
      </Text>

      <AvisoErro erro={erroPets} titulo="Não foi possível carregar os pets" corTexto={cores.texto} corFundo={cores.cartao} />
      <AvisoErro erro={erroItens} titulo="Não foi possível carregar as compras" corTexto={cores.texto} corFundo={cores.cartao} />

      {!hidratado || carregando ? (
        <View accessibilityRole="progressbar" accessibilityLabel="Carregando o painel de hoje">
          {[0, 1].map((i) => (
            <View key={i} style={[styles.esqueleto, { backgroundColor: cores.trilha }]} />
          ))}
        </View>
      ) : vazio ? (
        <View>
          <Text style={[styles.vazio, { color: cores.texto }]}>Nada para hoje. Aproveite!</Text>
          <Text style={[styles.vazioDica, { color: cores.mudo }]}>
            Quando criar afazeres, lembretes com data ou itens de compras, eles aparecem aqui.
          </Text>
          <TouchableOpacity
            style={[styles.botao, { backgroundColor: cores.botaoFundo }]}
            onPress={() => ir('/(home)/afazeres')}
            accessibilityRole="button"
            accessibilityLabel="Criar um afazer"
          >
            <Text style={[styles.botaoTexto, { color: cores.botaoTexto }]}>Criar um afazer</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <View>
          {afazeres.length > 0 ? (
            <Linha
              cores={cores}
              rotulo="Afazeres de hoje"
              resumo={
                afazeresPendentes.length === 0
                  ? `Tudo feito (${afazeres.length})`
                  : `${afazeresPendentes.length} para fazer${afazeres.length > afazeresPendentes.length ? `, ${afazeres.length - afazeresPendentes.length} já feito` : ''}`
              }
              detalhe={afazeresPendentes.slice(0, 3).map((a) => a.titulo).join(', ')}
              aoPressionar={() => ir('/(home)/afazeres')}
            />
          ) : null}

          {lembretesHoje.length > 0 ? (
            <View>
              <Text style={[styles.secao, { color: cores.mudo }]} accessibilityRole="header">
                Lembretes{atrasados > 0 ? ` (${atrasados} atrasado${atrasados > 1 ? 's' : ''})` : ''}
              </Text>
              {lembretesHoje.slice(0, 4).map((l) => (
                <TouchableOpacity
                  key={l.id}
                  style={styles.linhaSimples}
                  onPress={() => aoAbrirLembrete(l.id)}
                  accessibilityRole="button"
                  accessibilityLabel={`Lembrete ${l.assunto}, ${l.situacao === 'atrasado' ? 'atrasado' : 'para hoje'}. Toque para abrir`}
                >
                  <Text style={[styles.texto, { color: cores.texto }]} numberOfLines={1}>
                    {l.assunto}
                  </Text>
                  <Text style={[styles.detalhe, { color: l.situacao === 'atrasado' ? cores.destaque : cores.mudo }]}>
                    {l.situacao === 'atrasado' ? `Atrasado desde ${l.data}` : 'Para hoje'}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          ) : null}

          {faltaComprar > 0 ? (
            <Linha
              cores={cores}
              rotulo="Compras"
              resumo={`${faltaComprar} ${faltaComprar === 1 ? 'item falta' : 'itens faltam'} no Mercado`}
              aoPressionar={() => ir('/listas/mercado')}
            />
          ) : null}

          {cuidados.length > 0 ? (
            <Linha
              cores={cores}
              rotulo="Cuidados dos pets"
              resumo={cuidados.slice(0, 2).map((c) => `${c.pet}: ${c.assunto}`).join(' · ')}
              aoPressionar={() => ir('/(home)/pets')}
            />
          ) : null}

          <ContasAVencer contas={contas} hoje={hoje} cores={cores} aoAbrir={() => ir('/(home)/financas')} />
        </View>
      )}

      <View style={styles.atalhos}>
        <Atalho cores={cores} rotulo="Começar aqui" aoPressionar={() => ir('/(home)/comecar')} />
        <Atalho cores={cores} rotulo="Ajuda" aoPressionar={() => ir('/(home)/ajuda')} />
      </View>
    </View>
  );
}

function Linha({
  cores,
  rotulo,
  resumo,
  detalhe,
  aoPressionar,
}: {
  cores: ReturnType<typeof coresDoPerfil>;
  rotulo: string;
  resumo: string;
  detalhe?: string;
  aoPressionar: () => void;
}) {
  return (
    <TouchableOpacity
      style={styles.linha}
      onPress={aoPressionar}
      accessibilityRole="button"
      accessibilityLabel={`${rotulo}: ${resumo}${detalhe ? `. ${detalhe}` : ''}. Toque para abrir`}
    >
      <View style={styles.linhaTexto}>
        <Text style={[styles.secao, { color: cores.mudo }]}>{rotulo}</Text>
        <Text style={[styles.texto, { color: cores.texto }]}>{resumo}</Text>
        {detalhe ? (
          <Text style={[styles.detalhe, { color: cores.mudo }]} numberOfLines={1}>
            {detalhe}
          </Text>
        ) : null}
      </View>
      <Text style={[styles.seta, { color: cores.mudo }]} importantForAccessibility="no">
        ›
      </Text>
    </TouchableOpacity>
  );
}

function Atalho({ cores, rotulo, aoPressionar }: { cores: ReturnType<typeof coresDoPerfil>; rotulo: string; aoPressionar: () => void }) {
  return (
    <TouchableOpacity
      style={[styles.atalho, { borderColor: cores.linha }]}
      onPress={aoPressionar}
      accessibilityRole="button"
      accessibilityLabel={rotulo}
    >
      <Text style={[styles.atalhoTexto, { color: cores.destaque }]}>{rotulo}</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  cartao: { borderRadius: Radius.lg, borderWidth: 1, padding: Spacing.lg, marginBottom: Spacing.lg },
  titulo: { fontSize: 16, fontWeight: '700', marginBottom: Spacing.sm },
  esqueleto: { height: 44, borderRadius: Radius.sm, marginBottom: Spacing.sm, opacity: 0.5 },
  vazio: { fontSize: 15, fontWeight: '600' },
  vazioDica: { fontSize: 13, lineHeight: 18, marginTop: Spacing.xs },
  botao: { minHeight: TAP_TARGET, borderRadius: Radius.md, alignItems: 'center', justifyContent: 'center', marginTop: Spacing.md, paddingHorizontal: Spacing.lg },
  botaoTexto: { fontSize: 14, fontWeight: '700' },
  linha: { minHeight: TAP_TARGET, flexDirection: 'row', alignItems: 'center', paddingVertical: Spacing.xs },
  linhaTexto: { flex: 1 },
  linhaSimples: { minHeight: TAP_TARGET, justifyContent: 'center' },
  secao: { fontSize: 12, fontWeight: '700', letterSpacing: 0.3, marginTop: Spacing.sm, marginBottom: 2 },
  texto: { fontSize: 14, fontWeight: '600' },
  detalhe: { fontSize: 12, marginTop: 2 },
  seta: { fontSize: 22, paddingHorizontal: Spacing.sm },
  atalhos: { flexDirection: 'row', gap: Spacing.sm, marginTop: Spacing.md },
  atalho: { flex: 1, minHeight: TAP_TARGET, borderWidth: 1, borderRadius: Radius.md, alignItems: 'center', justifyContent: 'center' },
  atalhoTexto: { fontSize: 13, fontWeight: '700' },
});
