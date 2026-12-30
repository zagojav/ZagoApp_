// Diagnóstico: testa cada leitura e gravação que a aba Finanças usa, uma por
// uma, e mostra OK ou o código real do Firebase. Não mexe em dado real: toda
// gravação de teste usa um documento próprio ("_diagnostico" ou, no caso do
// resumo, o mês impossível "0000-00") e apaga esse documento na hora, logo
// depois de confirmar que a gravação funcionou.
import { useState } from 'react';
import { View } from 'react-native';
import { Spacing } from '@/constants/design';
import { useFinancas } from '@/context/FinancasContext';
import { GRAVACOES } from '@/lib/financas/diagnostico';
import { formatarErroFin, traduzirErro } from '@/lib/financas/erros';
import type { PersonId } from '@/types/database';
import * as repo from '@/services/financas/repositorio';
import { Botao, Cartao, Texto } from './ui';

type Status = { ok: true } | { ok: false; texto: string };

interface ItemLeitura {
  id: string;
  rotulo: string;
  ler: (perfil: PersonId) => Promise<unknown>;
}

const LEITURAS: ItemLeitura[] = [
  { id: 'config', rotulo: 'Preferências', ler: (p) => repo.lerConfigUmaVez(p) },
  { id: 'contas', rotulo: 'Contas', ler: (p) => repo.lerColecaoUmaVez(p, 'contas') },
  { id: 'categorias', rotulo: 'Categorias', ler: (p) => repo.lerColecaoUmaVez(p, 'categorias') },
  { id: 'resumos', rotulo: 'Resumo do mês', ler: (p) => repo.lerColecaoUmaVez(p, 'resumos', repo.restricaoResumos()) },
  { id: 'orcamentos', rotulo: 'Orçamentos', ler: (p) => repo.lerColecaoUmaVez(p, 'orcamentos') },
  { id: 'metas', rotulo: 'Metas', ler: (p) => repo.lerColecaoUmaVez(p, 'metas') },
  { id: 'dividas', rotulo: 'Dívidas', ler: (p) => repo.lerColecaoUmaVez(p, 'dividas') },
  { id: 'recorrencias', rotulo: 'Repetições', ler: (p) => repo.lerColecaoUmaVez(p, 'recorrencias') },
  { id: 'pendentes', rotulo: 'Contas a pagar e a receber', ler: (p) => repo.lerColecaoUmaVez(p, 'transacoes', repo.restricaoPendentes()) },
];

export function DiagnosticoTela() {
  const { perfil } = useFinancas();
  const [leituras, setLeituras] = useState<Record<string, Status>>({});
  const [gravacoes, setGravacoes] = useState<Record<string, Status>>({});
  const [rodando, setRodando] = useState(false);

  async function rodar() {
    setRodando(true);
    setLeituras({});
    setGravacoes({});

    for (const item of LEITURAS) {
      try {
        await item.ler(perfil);
        setLeituras((cur) => ({ ...cur, [item.id]: { ok: true } }));
      } catch (e) {
        setLeituras((cur) => ({ ...cur, [item.id]: { ok: false, texto: formatarErroFin(traduzirErro(e, 'leitura')) } }));
      }
    }

    for (const item of GRAVACOES) {
      try {
        await repo.gravarDocumento(perfil, item.id, item.docId, item.dados);
        await repo.apagarDocumento(perfil, item.id, item.docId);
        setGravacoes((cur) => ({ ...cur, [item.id]: { ok: true } }));
      } catch (e) {
        setGravacoes((cur) => ({ ...cur, [item.id]: { ok: false, texto: formatarErroFin(traduzirErro(e)) } }));
        // Pode ter chegado a gravar antes de falhar na confirmação: tenta apagar mesmo assim.
        try {
          await repo.apagarDocumento(perfil, item.id, item.docId);
        } catch {
          // Não existia mesmo; nada a fazer.
        }
      }
    }

    setRodando(false);
  }

  return (
    <View style={{ gap: Spacing.md }}>
      <Texto v="corpo" cor="suave">
        Testa cada leitura e cada gravação que a aba Finanças usa, uma por uma. Não mexe em nenhum
        dado real: toda gravação de teste cria um registro próprio chamado Diagnóstico e apaga esse
        registro na hora, assim que confirma que funcionou.
      </Texto>
      <Botao titulo={rodando ? 'Rodando…' : 'Rodar diagnóstico'} onPress={rodar} desabilitado={rodando} />

      <Texto v="subtitulo">Leituras</Texto>
      <View style={{ gap: Spacing.sm }}>
        {LEITURAS.map((item) => (
          <LinhaDiagnostico key={`leitura-${item.id}`} rotulo={item.rotulo} status={leituras[item.id]} />
        ))}
      </View>

      <Texto v="subtitulo">Gravações</Texto>
      <View style={{ gap: Spacing.sm }}>
        {GRAVACOES.map((item) => (
          <LinhaDiagnostico key={`gravacao-${item.id}`} rotulo={item.rotulo} status={gravacoes[item.id]} />
        ))}
      </View>
    </View>
  );
}

function LinhaDiagnostico({ rotulo, status }: { rotulo: string; status: Status | undefined }) {
  return (
    <Cartao estilo={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, padding: Spacing.md }}>
      <Texto v="corpo" estilo={{ flex: 1 }}>
        {rotulo}
      </Texto>
      {!status ? (
        <Texto v="pequeno" cor="suave">
          —
        </Texto>
      ) : status.ok ? (
        <Texto v="pequeno" cor="receita">
          ✓ OK
        </Texto>
      ) : (
        <Texto v="pequeno" cor="despesa" estilo={{ maxWidth: 180, textAlign: 'right' }}>
          {status.texto}
        </Texto>
      )}
    </Cartao>
  );
}
