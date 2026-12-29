// Entrega um arquivo gerado no app (CSV/JSON) pela folha de compartilhar do celular.
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

export async function entregarArquivo(nome: string, conteudo: string, mime: string): Promise<void> {
  const arquivo = new File(Paths.cache, nome);
  if (arquivo.exists) arquivo.delete();
  arquivo.create();
  arquivo.write(conteudo);
  if (!(await Sharing.isAvailableAsync())) {
    throw new Error('Compartilhar arquivo não está disponível neste aparelho.');
  }
  await Sharing.shareAsync(arquivo.uri, { mimeType: mime, dialogTitle: nome });
}
