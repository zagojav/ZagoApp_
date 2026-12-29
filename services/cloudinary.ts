import { Platform } from 'react-native';
import { withTimeout } from '@/utils/withTimeout';

const CLOUDINARY_CLOUD_NAME = process.env.EXPO_PUBLIC_CLOUDINARY_CLOUD_NAME;
const CLOUDINARY_UPLOAD_PRESET = process.env.EXPO_PUBLIC_CLOUDINARY_UPLOAD_PRESET;

// Unsigned upload: only cloudName + upload_preset are needed. The Cloudinary
// API key/secret must never appear in client code — they'd give anyone who
// decompiles the app full control of the account. The upload_preset is what
// scopes what an anonymous client is allowed to do.

/** Erro de envio de foto com código curto, para a tela mostrar por tipo. */
export class ErroDeFoto extends Error {
  constructor(public code: string, mensagem: string) {
    super(mensagem);
    this.name = 'ErroDeFoto';
  }
}

/** true quando o site/app foi publicado com as variáveis do Cloudinary. */
export const fotoConfigurada = Boolean(CLOUDINARY_CLOUD_NAME && CLOUDINARY_UPLOAD_PRESET);

const TEMPO_LIMITE_MS = 30000; // foto grande em 4G pode levar mais que 10 s

export async function uploadToCloudinary(imageUri: string): Promise<string> {
  if (!CLOUDINARY_CLOUD_NAME || !CLOUDINARY_UPLOAD_PRESET) {
    // Antes esta mensagem mostrava o nome das variáveis para a família.
    throw new ErroDeFoto('foto-sem-config', 'Envio de foto não configurado.');
  }

  const data = new FormData();
  if (Platform.OS === 'web') {
    // No navegador o seletor devolve um endereço blob:/data:. O FormData da
    // web não entende o objeto { uri, type, name } do React Native (mandava
    // "[object Object]"), então é preciso transformar em arquivo de verdade.
    const arquivo = await (await fetch(imageUri)).blob();
    data.append('file', arquivo, 'foto-perfil.jpg');
  } else {
    data.append('file', {
      uri: imageUri,
      type: 'image/jpeg',
      name: 'foto-perfil.jpg',
    } as unknown as Blob);
  }
  data.append('upload_preset', CLOUDINARY_UPLOAD_PRESET);

  let response: Response;
  try {
    response = await withTimeout(
      fetch(`https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/image/upload`, { method: 'POST', body: data }),
      TEMPO_LIMITE_MS
    );
  } catch (e) {
    throw new ErroDeFoto((e as { code?: string })?.code === 'timeout' ? 'timeout' : 'sem-conexao', 'Sem conexão.');
  }

  if (!response.ok) {
    // A mensagem técnica do Cloudinary vai só para o log, nunca para a tela.
    let detalhe = '';
    try {
      detalhe = ((await response.json()) as { error?: { message?: string } }).error?.message ?? '';
    } catch {
      // resposta sem JSON
    }
    console.error('[FOTO]', JSON.stringify({ etapa: 'cloudinary', status: response.status, detalhe }));
    throw new ErroDeFoto(`cloudinary-${response.status}`, 'O serviço de fotos recusou o envio.');
  }

  const json = (await response.json()) as { secure_url?: string };
  if (!json.secure_url) throw new ErroDeFoto('cloudinary-sem-url', 'O serviço de fotos não devolveu o endereço.');
  return json.secure_url;
}

/** Mensagem amigável por tipo de erro (foto). */
export function traduzirErroFoto(erro: unknown): { mensagem: string; codigo: string } {
  const codigo = ((erro as { code?: string })?.code ?? 'desconhecido').replace(/^firestore\//, '');
  console.error('[FOTO]', JSON.stringify({ codigo, mensagem: (erro as Error)?.message }));
  if (codigo === 'foto-sem-config') {
    return { mensagem: 'O envio de foto ainda não foi ligado no site. Avise o Zago.', codigo };
  }
  if (codigo === 'sem-conexao' || codigo === 'timeout' || codigo === 'unavailable') {
    return { mensagem: 'Sem conexão. Tente de novo com internet melhor.', codigo };
  }
  if (codigo === 'permission-denied') {
    return { mensagem: 'Sem permissão pra salvar a foto. Avise o Zago.', codigo };
  }
  if (codigo.startsWith('cloudinary-')) {
    return { mensagem: 'Não foi possível enviar a foto. Tente outra imagem.', codigo };
  }
  return { mensagem: 'Erro inesperado ao trocar a foto.', codigo };
}
