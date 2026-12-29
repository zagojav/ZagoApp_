// Arquivos CSV no celular (Android/iOS): escolher com o seletor do sistema e
// salvar/compartilhar pelo expo-file-system + expo-sharing.
// A versão da web está em arquivo.web.ts (mesma interface).
import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { LIMITE_BYTES } from './csv';

export interface ArquivoLido {
  nome: string;
  bytes: Uint8Array;
}

/** Abre o seletor de arquivos. Resolve null se a pessoa cancelar; lança erro com code 'arquivo' se não der para ler. */
export async function escolherArquivoCsv(): Promise<ArquivoLido | null> {
  const r = await DocumentPicker.getDocumentAsync({
    type: ['text/csv', 'text/comma-separated-values', 'text/plain', 'application/vnd.ms-excel', '*/*'],
    copyToCacheDirectory: true,
    multiple: false,
  });
  if (r.canceled || !r.assets?.[0]) return null;
  const asset = r.assets[0];
  if (typeof asset.size === 'number' && asset.size > LIMITE_BYTES) {
    throw Object.assign(new Error('Arquivo maior que 1 MB'), { code: 'arquivo-grande' });
  }
  try {
    const bytes = await new File(asset.uri).bytes();
    if (bytes.length > LIMITE_BYTES) throw Object.assign(new Error('Arquivo maior que 1 MB'), { code: 'arquivo-grande' });
    return { nome: asset.name, bytes };
  } catch (e) {
    if ((e as { code?: string })?.code === 'arquivo-grande') throw e;
    throw Object.assign(new Error('Falha ao ler o arquivo'), { code: 'arquivo' });
  }
}

/** Grava o CSV num arquivo temporário e abre a folha de compartilhar (salvar em Arquivos, enviar por WhatsApp, e-mail...). */
export async function salvarCsv(nomeArquivo: string, conteudo: string): Promise<void> {
  const arquivo = new File(Paths.cache, nomeArquivo);
  arquivo.create({ overwrite: true, intermediates: true });
  arquivo.write(conteudo);
  if (!(await Sharing.isAvailableAsync())) {
    throw Object.assign(new Error('Compartilhar não disponível'), { code: 'arquivo' });
  }
  await Sharing.shareAsync(arquivo.uri, {
    mimeType: 'text/csv',
    UTI: 'public.comma-separated-values-text',
    dialogTitle: nomeArquivo,
  });
}
