// Compartilhar a lista como texto (WhatsApp) e abrir endereços de busca.
import { Linking, Platform, Share } from 'react-native';
import { urlWhatsapp } from './redes';

/** No celular abre a folha de compartilhar do sistema; na web abre o WhatsApp com o texto pronto. */
export async function compartilharTexto(texto: string): Promise<void> {
  if (Platform.OS === 'web') {
    await Linking.openURL(urlWhatsapp(texto));
    return;
  }
  await Share.share({ message: texto });
}

export async function abrirEndereco(url: string): Promise<void> {
  await Linking.openURL(url);
}
