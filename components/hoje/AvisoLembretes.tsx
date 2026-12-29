import { useEffect, useMemo, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { useHidratado } from '@/hooks/useHidratado';
import { useValorSalvo } from '@/hooks/useValorSalvo';
import { Radius, Spacing, TAP_TARGET } from '@/constants/design';
import { coresDoPerfil } from '@/utils/coresOrientacao';
import { hojeEmSaoPaulo } from '@/lib/hoje/data';
import { lembretesDoDia, type LembreteBasico } from '@/lib/hoje/hoje';
import { assinaturaDoAviso, avisoDispensado, chaveAvisoDispensado, textoDoAviso } from '@/lib/orientacao/orientacao';
import type { PersonId } from '@/types/database';

interface Props {
  personId: PersonId;
  lembretes: (LembreteBasico & { id: string })[];
  aoAbrirLembrete: (id: string) => void;
}

/**
 * Aviso dentro do app ao abrir. O iPhone (PWA) não recebe push, então o
 * aviso acontece aqui: um banner discreto quando há lembrete atrasado ou
 * para hoje. Dispensar esconde até o dia seguinte (ou até surgir outro
 * lembrete).
 */
export function AvisoLembretes({ personId, lembretes, aoAbrirLembrete }: Props) {
  const hidratado = useHidratado();
  const cores = useMemo(() => coresDoPerfil(personId), [personId]);
  const [agora, setAgora] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setAgora(new Date()), 60000);
    return () => clearInterval(t);
  }, []);
  const hoje = useMemo(() => hojeEmSaoPaulo(agora), [agora]);
  const { valor: dispensadoEm, pronto, definir } = useValorSalvo<string>(chaveAvisoDispensado(personId));

  const devidos = useMemo(() => lembretesDoDia(lembretes, hoje), [lembretes, hoje]);
  if (!hidratado || !pronto || devidos.length === 0) return null;

  const assinatura = assinaturaDoAviso(hoje.chave, devidos.map((d) => d.id));
  if (avisoDispensado(dispensadoEm, assinatura)) return null;

  const atrasados = devidos.filter((d) => d.situacao === 'atrasado').length;
  const texto = textoDoAviso(atrasados, devidos.length - atrasados);

  return (
    <View style={[styles.faixa, { backgroundColor: cores.cartao, borderColor: cores.linha }]} accessibilityRole="alert" accessibilityLiveRegion="polite">
      <TouchableOpacity
        style={styles.corpo}
        onPress={() => aoAbrirLembrete(devidos[0].id)}
        accessibilityRole="button"
        accessibilityLabel={`Aviso: ${texto}. Toque para abrir o primeiro`}
      >
        <Text style={[styles.texto, { color: cores.texto }]}>{texto}</Text>
        <Text style={[styles.dica, { color: cores.destaque }]} numberOfLines={1}>
          {devidos[0].assunto}
        </Text>
      </TouchableOpacity>
      <TouchableOpacity
        style={styles.fechar}
        onPress={() => definir(assinatura)}
        accessibilityRole="button"
        accessibilityLabel="Dispensar o aviso de lembretes"
      >
        <Text style={[styles.fecharTexto, { color: cores.mudo }]}>Dispensar</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  faixa: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderRadius: Radius.md, marginBottom: Spacing.md, paddingLeft: Spacing.md },
  corpo: { flex: 1, minHeight: TAP_TARGET, justifyContent: 'center', paddingVertical: Spacing.xs },
  texto: { fontSize: 13, fontWeight: '700' },
  dica: { fontSize: 12, marginTop: 2 },
  fechar: { minHeight: TAP_TARGET, minWidth: TAP_TARGET, justifyContent: 'center', paddingHorizontal: Spacing.md },
  fecharTexto: { fontSize: 12, fontWeight: '600' },
});
