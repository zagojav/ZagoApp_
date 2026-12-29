import { useCallback, useRef, useState } from 'react';
import { avisarErro } from '@/utils/erros';
import { withTimeout } from '@/utils/withTimeout';

/** Tempo máximo de espera por uma gravação antes de avisar a pessoa. */
export const TEMPO_LIMITE_ACAO_MS = 10000;

/**
 * Executa uma ação assíncrona (salvar, excluir, marcar) com:
 *  - trava de toque duplo (um segundo toque enquanto a primeira roda é ignorado);
 *  - estado `ocupado` para o botão mostrar carregando;
 *  - tempo limite de 10 s (sem isso, sem internet o botão girava para sempre);
 *  - aviso amigável por tipo de erro + log sem dado pessoal.
 *
 * `executar` devolve true se deu certo, false se falhou ou foi ignorada.
 */
export function useAcaoComTrava(prefixo: string) {
  const travaRef = useRef(false);
  const [ocupado, setOcupado] = useState(false);

  const executar = useCallback(
    async (etapa: string, acao: () => Promise<unknown>): Promise<boolean> => {
      if (travaRef.current) return false;
      travaRef.current = true;
      setOcupado(true);
      try {
        await withTimeout(acao(), TEMPO_LIMITE_ACAO_MS);
        return true;
      } catch (erro) {
        avisarErro(prefixo, etapa, erro);
        return false;
      } finally {
        travaRef.current = false;
        setOcupado(false);
      }
    },
    [prefixo]
  );

  return { ocupado, executar };
}

/**
 * Versão sem trava, para toques rápidos e independentes (marcar várias
 * caixinhas seguidas, excluir depois de confirmar). Também tem tempo limite
 * e aviso amigável; só não bloqueia o próximo toque.
 */
export async function executarComAviso(prefixo: string, etapa: string, acao: () => Promise<unknown>): Promise<boolean> {
  try {
    await withTimeout(acao(), TEMPO_LIMITE_ACAO_MS);
    return true;
  } catch (erro) {
    avisarErro(prefixo, etapa, erro);
    return false;
  }
}
