// Gráficos desenhados à mão com react-native-svg (sem biblioteca de gráfico).
// Toque em uma fatia/barra mostra o valor exato; o rótulo de acessibilidade
// resume o gráfico inteiro em texto.
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Svg, { Circle, G, Path, Rect, Line } from 'react-native-svg';
import { Radius, Spacing, TAP_TARGET } from '@/constants/design';
import { useFinancas } from '@/context/FinancasContext';
import { mesCurto, mesAbreviado, type MesISO } from '@/lib/financas/datas';
import { formatarBRL } from '@/lib/financas/dinheiro';
import { Texto, Valor } from './ui';

export interface Fatia {
  id: string;
  rotulo: string;
  icone?: string;
  valor: number;
  cor: string;
}

function ponto(cx: number, cy: number, r: number, graus: number) {
  const rad = ((graus - 90) * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

function arco(cx: number, cy: number, r: number, ini: number, fim: number): string {
  const a = ponto(cx, cy, r, ini);
  const b = ponto(cx, cy, r, fim);
  const grande = fim - ini > 180 ? 1 : 0;
  return `M ${a.x.toFixed(2)} ${a.y.toFixed(2)} A ${r} ${r} 0 ${grande} 1 ${b.x.toFixed(2)} ${b.y.toFixed(2)}`;
}

/** Agrupa em no máximo `max` fatias e junta o resto em "Outros". */
export function limitarFatias(itens: Fatia[], max: number, corOutros: string): Fatia[] {
  const ordenado = [...itens].filter((i) => i.valor > 0).sort((a, b) => b.valor - a.valor);
  if (ordenado.length <= max) return ordenado;
  const topo = ordenado.slice(0, max);
  const resto = ordenado.slice(max).reduce((s, i) => s + i.valor, 0);
  return [...topo, { id: 'outros-agrupado', rotulo: 'Outros', icone: '📦', valor: resto, cor: corOutros }];
}

export function Rosca({ fatias, titulo }: { fatias: Fatia[]; titulo: string }) {
  const { tema, tk, oculto } = useFinancas();
  const [sel, setSel] = useState<string | null>(null);
  const total = fatias.reduce((s, f) => s + f.valor, 0);
  const TAM = 200;
  const R = 76;
  const LARGURA = 30;
  let acumulado = 0;
  const selecionada = fatias.find((f) => f.id === sel) ?? null;
  const resumo = fatias.map((f) => `${f.rotulo} ${oculto ? 'valor oculto' : formatarBRL(f.valor)} (${Math.round((f.valor / total) * 100)}%)`).join(', ');

  return (
    <View>
      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel={`${titulo}. ${oculto ? 'Valores ocultos.' : `Total ${formatarBRL(total)}.`} ${resumo}. Toque em uma fatia para ver o valor exato.`}
        style={{ alignItems: 'center' }}
      >
        <View style={{ width: TAM, height: TAM }}>
          <Svg width={TAM} height={TAM}>
            <G>
              {fatias.length === 1 ? (
                <Circle cx={TAM / 2} cy={TAM / 2} r={R} stroke={fatias[0].cor} strokeWidth={LARGURA} fill="none" onPress={() => setSel(sel === fatias[0].id ? null : fatias[0].id)} />
              ) : (
                fatias.map((f, i) => {
                  const ini = (acumulado / total) * 360;
                  acumulado += f.valor;
                  const fim = (acumulado / total) * 360;
                  // Um pequeno vão entre fatias ajuda a separá-las sem depender só da cor.
                  const vao = fatias.length > 1 ? 1.2 : 0;
                  return (
                    <Path
                      key={f.id}
                      d={arco(TAM / 2, TAM / 2, R, ini + vao / 2, Math.max(ini + vao / 2 + 0.5, fim - vao / 2))}
                      stroke={f.cor}
                      strokeWidth={sel === f.id ? LARGURA + 8 : LARGURA}
                      fill="none"
                      onPress={() => setSel(sel === f.id ? null : f.id)}
                      opacity={sel && sel !== f.id ? 0.45 : 1}
                      id={`fatia-${i}`}
                    />
                  );
                })
              )}
            </G>
          </Svg>
          <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 44 }}>
            <Text style={{ color: tk.suave, fontSize: 12, fontWeight: '700' }} numberOfLines={1}>
              {selecionada ? `${selecionada.icone ?? ''} ${selecionada.rotulo}` : 'Saiu no mês'}
            </Text>
            <Valor centavos={selecionada ? selecionada.valor : total} v="subtitulo" estilo={{ textAlign: 'center' }} />
            {selecionada ? (
              <Text style={{ color: tk.suave, fontSize: 12 }}>{Math.round((selecionada.valor / total) * 100)}% do total</Text>
            ) : null}
          </View>
        </View>
      </View>

      <View style={{ marginTop: Spacing.md, gap: 2 }}>
        {fatias.map((f) => {
          const ativa = sel === f.id;
          return (
            <Pressable
              key={f.id}
              onPress={() => setSel(ativa ? null : f.id)}
              accessibilityRole="button"
              accessibilityLabel={`${f.rotulo}, ${oculto ? 'valor oculto' : formatarBRL(f.valor)}, ${Math.round((f.valor / total) * 100)}% das despesas`}
              accessibilityState={{ selected: ativa }}
              style={{ flexDirection: 'row', alignItems: 'center', minHeight: TAP_TARGET, gap: Spacing.sm, backgroundColor: ativa ? tema.cardSunken : 'transparent', borderRadius: Radius.sm, paddingHorizontal: 4 }}
            >
              <View style={{ width: 14, height: 14, borderRadius: 4, backgroundColor: f.cor }} />
              <Text style={{ flex: 1, color: tema.text, fontSize: 14, fontWeight: ativa ? '800' : '500' }} numberOfLines={1}>
                {f.icone ? `${f.icone} ` : ''}
                {f.rotulo}
              </Text>
              <Valor centavos={f.valor} v="pequeno" estilo={{ fontWeight: '700' }} />
              <Text style={{ width: 40, textAlign: 'right', color: tk.suave, fontSize: 13 }}>{Math.round((f.valor / total) * 100)}%</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export interface PontoMensal {
  mes: MesISO;
  entrou: number;
  saiu: number;
}

export function BarrasMensais({ pontos, titulo }: { pontos: PontoMensal[]; titulo: string }) {
  const { tema, tk, oculto } = useFinancas();
  const [largura, setLargura] = useState(320);
  const [sel, setSel] = useState<number>(pontos.length - 1);
  const ALTURA = 150;
  const BASE = 22;
  const maximo = Math.max(1, ...pontos.flatMap((p) => [p.entrou, p.saiu]));
  const colunas = pontos.length;
  const largCol = largura / colunas;
  const largBarra = Math.min(22, largCol / 2 - 4);
  const area = ALTURA - BASE;
  const alt = (v: number) => (v > 0 ? Math.max(3, (v / maximo) * (area - 8)) : 0);
  const atual = pontos[sel] ?? pontos[pontos.length - 1];
  const resumo = pontos
    .map((p) => `${mesCurto(p.mes)}: entrou ${oculto ? 'oculto' : formatarBRL(p.entrou)}, saiu ${oculto ? 'oculto' : formatarBRL(p.saiu)}`)
    .join('; ');

  return (
    <View>
      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel={`${titulo}. ${resumo}. Toque em um mês para ver os valores.`}
        onLayout={(e) => setLargura(Math.max(200, e.nativeEvent.layout.width))}
      >
        <Svg width={largura} height={ALTURA}>
          <Line x1={0} y1={area} x2={largura} y2={area} stroke={tema.line} strokeWidth={1.5} />
          {pontos.map((p, i) => {
            const x0 = i * largCol;
            const cx = x0 + largCol / 2;
            return (
              <G key={p.mes} onPress={() => setSel(i)}>
                <Rect x={x0 + 2} y={0} width={largCol - 4} height={ALTURA} rx={8} fill={i === sel ? tema.cardSunken : 'transparent'} />
                <Rect x={cx - largBarra - 2} y={area - alt(p.entrou)} width={largBarra} height={alt(p.entrou)} rx={4} fill={tk.receita} />
                <Rect x={cx + 2} y={area - alt(p.saiu)} width={largBarra} height={alt(p.saiu)} rx={4} fill={tk.despesa} />
              </G>
            );
          })}
        </Svg>
        <View style={{ flexDirection: 'row', marginTop: -BASE + 4 }}>
          {pontos.map((p, i) => (
            <Text key={p.mes} style={{ width: largCol, textAlign: 'center', color: i === sel ? tema.text : tk.suave, fontSize: 12, fontWeight: i === sel ? '800' : '500' }}>
              {mesAbreviado(p.mes)}
            </Text>
          ))}
        </View>
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'center', gap: Spacing.lg, marginTop: Spacing.md }}>
        <Texto v="pequeno" cor="receita" estilo={{ fontWeight: '700' }}>
          ▲ Entrou
        </Texto>
        <Texto v="pequeno" cor="despesa" estilo={{ fontWeight: '700' }}>
          ▼ Saiu
        </Texto>
      </View>
      {atual ? (
        <View style={{ marginTop: Spacing.sm, alignItems: 'center', gap: 2 }} accessibilityLiveRegion="polite">
          <Texto v="rotulo" cor="suave">
            {mesCurto(atual.mes).toUpperCase()}
          </Texto>
          <View style={{ flexDirection: 'row', gap: Spacing.lg }}>
            <Valor centavos={atual.entrou} tipo="receita" v="pequeno" />
            <Valor centavos={atual.saiu} tipo="despesa" v="pequeno" />
          </View>
        </View>
      ) : null}
    </View>
  );
}
