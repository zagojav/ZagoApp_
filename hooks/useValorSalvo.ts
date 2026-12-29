import { useCallback, useEffect, useState } from 'react';
import { carregar, salvar } from '@/utils/storage';

/**
 * Valor guardado no aparelho (utils/storage.ts), por chave. Serve para as
 * preferências por perfil: tour já visto, novidades vistas, aviso dispensado.
 * `pronto` só vira true depois da leitura: quem mostra algo "se ainda não
 * viu" precisa esperar, senão pisca na tela antes de saber.
 */
export function useValorSalvo<T>(chave: string | null): {
  valor: T | null;
  pronto: boolean;
  definir: (novo: T | null) => Promise<void>;
} {
  const [valor, setValor] = useState<T | null>(null);
  const [pronto, setPronto] = useState(false);

  useEffect(() => {
    let ativo = true;
    setPronto(false);
    if (!chave) return;
    carregar<T>(chave).then((v) => {
      if (!ativo) return;
      setValor(v);
      setPronto(true);
    });
    return () => {
      ativo = false;
    };
  }, [chave]);

  const definir = useCallback(
    async (novo: T | null) => {
      setValor(novo);
      if (chave) await salvar(chave, novo);
    },
    [chave]
  );

  return { valor, pronto, definir };
}
