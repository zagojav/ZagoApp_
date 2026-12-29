import AsyncStorage from '@react-native-async-storage/async-storage';
import { registrarErro } from '@/utils/erros';

export async function salvar(chave: string, dados: any): Promise<void> {
  try {
    await AsyncStorage.setItem(chave, JSON.stringify(dados));
  } catch (e) {
    registrarErro('[ARMAZENAMENTO]', 'salvar', e);
  }
}

export async function carregar<T>(chave: string): Promise<T | null> {
  try {
    const raw = await AsyncStorage.getItem(chave);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch (e) {
    registrarErro('[ARMAZENAMENTO]', 'carregar', e, 'carregar');
    return null;
  }
}
