// Arquivos CSV no navegador (site e PWA no iPhone): input de arquivo e
// download por Blob. Mesma interface de arquivo.ts.
import { LIMITE_BYTES } from './csv';

export interface ArquivoLido {
  nome: string;
  bytes: Uint8Array;
}

/**
 * Abre o seletor de arquivos. Precisa ser chamada dentro de um toque
 * (onPress), senão o Safari ignora. Resolve null se a pessoa cancelar.
 */
export function escolherArquivoCsv(): Promise<ArquivoLido | null> {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.csv,.txt,text/csv,text/plain';
    // Fora da tela em vez de display:none: Safari antigo não clica em input não renderizado.
    input.style.position = 'fixed';
    input.style.left = '-9999px';
    input.style.opacity = '0';

    let finalizado = false;
    const terminar = (fn: () => void) => {
      if (finalizado) return;
      finalizado = true;
      input.remove();
      fn();
    };

    input.addEventListener('change', () => {
      const arquivo = input.files?.[0];
      if (!arquivo) return terminar(() => resolve(null));
      if (arquivo.size > LIMITE_BYTES) {
        return terminar(() => reject(Object.assign(new Error('Arquivo maior que 1 MB'), { code: 'arquivo-grande' })));
      }
      arquivo
        .arrayBuffer()
        .then((buf) => terminar(() => resolve({ nome: arquivo.name, bytes: new Uint8Array(buf) })))
        .catch(() => terminar(() => reject(Object.assign(new Error('Falha ao ler o arquivo'), { code: 'arquivo' }))));
    });
    input.addEventListener('cancel', () => terminar(() => resolve(null)));

    document.body.appendChild(input);
    input.click();
  });
}

/** Baixa o CSV pelo navegador (Blob + link temporário). */
export async function salvarCsv(nomeArquivo: string, conteudo: string): Promise<void> {
  const blob = new Blob([conteudo], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = nomeArquivo;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
