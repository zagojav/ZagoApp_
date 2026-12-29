import { Text, TouchableOpacity, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Radius, shadow } from '@/constants/design';
import { abrirBusca } from '@/utils/buscaGlobal';

/**
 * Lupa flutuante no topo da Home, ao lado da foto e do menu. Mesmo tamanho e
 * mesma linha dos dois: 36 px de botão + 4 de cada lado = 44 px de toque.
 */
export function BotaoBusca() {
  const insets = useSafeAreaInsets();
  return (
    <TouchableOpacity
      style={[styles.botao, { top: insets.top + 10 }]}
      onPress={abrirBusca}
      activeOpacity={0.75}
      hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
      accessibilityRole="button"
      accessibilityLabel="Procurar em tudo"
      accessibilityHint="Abre a busca por afazeres, compras, pets, lembretes e tarefas"
    >
      <Text style={styles.icone}>🔍</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  botao: {
    position: 'absolute',
    // menu (12 + 36) + foto (8 + 36) + respiro 8 = 100
    right: 100,
    width: 36,
    height: 36,
    borderRadius: Radius.pill,
    backgroundColor: 'rgba(16, 12, 9, 0.58)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 999,
    ...shadow(1),
  },
  icone: { fontSize: 15, lineHeight: 18 },
});
