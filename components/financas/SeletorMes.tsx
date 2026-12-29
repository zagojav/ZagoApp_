// Setas de mês com "Este mês". Usado no Resumo e nos Lançamentos.
import { Pressable, Text, View } from 'react-native';
import { Spacing, TAP_TARGET } from '@/constants/design';
import { useFinancas } from '@/context/FinancasContext';
import { mesAnterior, mesDe, nomeDoMes, proximoMes } from '@/lib/financas/datas';
import { Texto } from './ui';

export function SeletorMes() {
  const { mes, setMes, hoje, tk } = useFinancas();
  const atual = mesDe(hoje);
  const seta = (rotulo: string, simbolo: string, aoTocar: () => void) => (
    <Pressable onPress={aoTocar} accessibilityRole="button" accessibilityLabel={rotulo} style={{ width: TAP_TARGET, height: TAP_TARGET, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: tk.destaqueTexto, fontSize: 28, fontWeight: '700' }}>{simbolo}</Text>
    </Pressable>
  );
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
      {seta('Mês anterior', '‹', () => setMes(mesAnterior(mes)))}
      <View style={{ alignItems: 'center', flex: 1 }}>
        <Texto v="subtitulo" cor="pagina" accessibilityLabel={`Mês: ${nomeDoMes(mes)}`}>
          {nomeDoMes(mes)}
        </Texto>
        {mes !== atual ? (
          <Pressable onPress={() => setMes(atual)} accessibilityRole="button" accessibilityLabel="Voltar para este mês" style={{ minHeight: TAP_TARGET - 8, justifyContent: 'center', paddingHorizontal: Spacing.md }}>
            <Text style={{ color: tk.destaqueTexto, fontSize: 13, fontWeight: '800', textDecorationLine: 'underline' }}>Este mês</Text>
          </Pressable>
        ) : (
          <Text style={{ color: tk.suave, fontSize: 12 }}>Este mês</Text>
        )}
      </View>
      {seta('Próximo mês', '›', () => setMes(proximoMes(mes)))}
    </View>
  );
}
