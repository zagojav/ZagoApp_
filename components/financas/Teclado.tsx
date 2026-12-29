// Teclado numérico grande para digitar valores em reais (máscara de moeda).
// Cada toque empurra um dígito: 1, 2, 9, 0 => R$ 12,90.
import { Pressable, Text, View } from 'react-native';
import { Radius, Spacing } from '@/constants/design';
import { useFinancas } from '@/context/FinancasContext';

const TECLAS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '00', '0', 'apagar'];

export function Teclado({ onTecla }: { onTecla: (t: string) => void }) {
  const { tema } = useFinancas();
  return (
    <View accessibilityLabel="Teclado numérico" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm, justifyContent: 'space-between' }}>
      {TECLAS.map((t) => (
        <Pressable
          key={t}
          onPress={() => onTecla(t)}
          onLongPress={t === 'apagar' ? () => onTecla('limpar') : undefined}
          accessibilityRole="button"
          accessibilityLabel={t === 'apagar' ? 'Apagar último dígito' : t === '00' ? 'Dois zeros' : t}
          style={({ pressed }) => ({
            width: '31.5%',
            height: 52,
            borderRadius: Radius.md,
            backgroundColor: pressed ? tema.cardSunken : tema.card,
            borderWidth: 1,
            borderColor: tema.line,
            alignItems: 'center',
            justifyContent: 'center',
          })}
        >
          <Text style={{ color: tema.text, fontSize: 24, fontWeight: '600' }}>{t === 'apagar' ? '⌫' : t}</Text>
        </Pressable>
      ))}
    </View>
  );
}
