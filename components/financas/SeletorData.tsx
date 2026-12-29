// Seletor de data simples (sem biblioteca): setas de mês e grade de dias.
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Radius, Spacing, TAP_TARGET } from '@/constants/design';
import { useFinancas } from '@/context/FinancasContext';
import { diaDaSemana, diasNoMes, mesDe, nomeDoMes, proximoMes, mesAnterior, type DataISO } from '@/lib/financas/datas';
import { Folha, Texto } from './ui';

const SEMANA = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];

export function SeletorData({ visivel, valor, onEscolher, onFechar }: { visivel: boolean; valor: DataISO; onEscolher: (d: DataISO) => void; onFechar: () => void }) {
  const { tema, tk, hoje } = useFinancas();
  const [mes, setMes] = useState(mesDe(valor));
  const vazios = diaDaSemana(`${mes}-01`);
  const total = diasNoMes(mes);
  const celulas: (number | null)[] = [...Array(vazios).fill(null), ...Array.from({ length: total }, (_, i) => i + 1)];

  return (
    <Folha visivel={visivel} onFechar={onFechar} titulo="Escolher a data">
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Pressable onPress={() => setMes(mesAnterior(mes))} accessibilityRole="button" accessibilityLabel="Mês anterior" style={{ width: TAP_TARGET, height: TAP_TARGET, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: tk.destaqueTexto, fontSize: 24, fontWeight: '700' }}>‹</Text>
        </Pressable>
        <Texto v="subtitulo" cor="pagina" accessibilityLabel={nomeDoMes(mes)}>
          {nomeDoMes(mes)}
        </Texto>
        <Pressable onPress={() => setMes(proximoMes(mes))} accessibilityRole="button" accessibilityLabel="Próximo mês" style={{ width: TAP_TARGET, height: TAP_TARGET, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: tk.destaqueTexto, fontSize: 24, fontWeight: '700' }}>›</Text>
        </Pressable>
      </View>
      <View style={{ flexDirection: 'row' }}>
        {SEMANA.map((d, i) => (
          <View key={i} style={{ width: `${100 / 7}%`, alignItems: 'center' }}>
            <Texto v="rotulo" cor="suave">
              {d}
            </Texto>
          </View>
        ))}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {celulas.map((dia, i) => {
          if (dia === null) return <View key={`v${i}`} style={{ width: `${100 / 7}%`, height: TAP_TARGET }} />;
          const data = `${mes}-${String(dia).padStart(2, '0')}`;
          const escolhido = data === valor;
          return (
            <View key={data} style={{ width: `${100 / 7}%`, alignItems: 'center' }}>
              <Pressable
                onPress={() => onEscolher(data)}
                accessibilityRole="button"
                accessibilityLabel={`Dia ${dia}${data === hoje ? ', hoje' : ''}`}
                accessibilityState={{ selected: escolhido }}
                style={{
                  width: TAP_TARGET,
                  height: TAP_TARGET,
                  borderRadius: Radius.pill,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: escolhido ? tema.accent : 'transparent',
                  borderWidth: data === hoje && !escolhido ? 1.5 : 0,
                  borderColor: tk.destaqueTexto,
                  marginVertical: Spacing.xs / 2,
                }}
              >
                <Text style={{ color: escolhido ? tk.sobreDestaque : tema.onPage, fontWeight: escolhido || data === hoje ? '800' : '500', fontSize: 15 }}>{dia}</Text>
              </Pressable>
            </View>
          );
        })}
      </View>
    </Folha>
  );
}
