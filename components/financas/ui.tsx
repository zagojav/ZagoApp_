// Peças visuais das Finanças. Toda cor vem da paleta do perfil (tema) e dos
// tokens derivados (tk). Alvo de toque mínimo de 44 px e rótulo de
// acessibilidade em todo controle.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  AccessibilityInfo, Animated, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View,
  type StyleProp, type TextStyle, type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { APP_MAX_WIDTH, Radius, Sheet, Spacing, TAP_TARGET } from '@/constants/design';
import { useFinancas } from '@/context/FinancasContext';
import { centavosDosDigitos, formatarBRL, formatarComSinal, formatarNumero } from '@/lib/financas/dinheiro';
import { GLOSSARIO, type TermoId } from '@/lib/financas/glossario';

// ---- Movimento reduzido ------------------------------------------------------------

export function useReduzirMovimento(): boolean {
  const [reduzir, setReduzir] = useState(false);
  useEffect(() => {
    let vivo = true;
    AccessibilityInfo.isReduceMotionEnabled().then((v) => vivo && setReduzir(v)).catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduzir);
    return () => {
      vivo = false;
      sub.remove();
    };
  }, []);
  return reduzir;
}

// ---- Texto -------------------------------------------------------------------------------

type Variante = 'enorme' | 'grande' | 'titulo' | 'subtitulo' | 'corpo' | 'pequeno' | 'rotulo';

const VARIANTES: Record<Variante, TextStyle> = {
  enorme: { fontSize: 40, fontWeight: '800', letterSpacing: -0.5 },
  grande: { fontSize: 26, fontWeight: '800' },
  titulo: { fontSize: 20, fontWeight: '700' },
  subtitulo: { fontSize: 16, fontWeight: '700' },
  corpo: { fontSize: 15, fontWeight: '400', lineHeight: 21 },
  pequeno: { fontSize: 13, fontWeight: '500', lineHeight: 18 },
  rotulo: { fontSize: 12, fontWeight: '700', letterSpacing: 0.4 },
};

interface TextoProps {
  v?: Variante;
  /** Cor do texto: 'normal' (sobre cartão), 'pagina' (sobre o fundo), 'suave', 'receita', 'despesa', 'aviso', 'destaque'. */
  cor?: 'normal' | 'pagina' | 'suave' | 'receita' | 'despesa' | 'aviso' | 'destaque' | 'botao';
  children: ReactNode;
  estilo?: StyleProp<TextStyle>;
  linhas?: number;
  centro?: boolean;
  accessibilityLabel?: string;
  selecionavel?: boolean;
}

export function Texto({ v = 'corpo', cor = 'normal', children, estilo, linhas, centro, accessibilityLabel, selecionavel }: TextoProps) {
  const { tema, tk } = useFinancas();
  const cores = {
    normal: tema.text,
    pagina: tema.onPage,
    suave: tk.suave,
    receita: tk.receita,
    despesa: tk.despesa,
    aviso: tk.aviso,
    destaque: tk.destaqueTexto,
    botao: tk.sobreDestaque,
  };
  return (
    <Text
      style={[VARIANTES[v], { color: cores[cor] }, centro && { textAlign: 'center' }, estilo]}
      numberOfLines={linhas}
      accessibilityLabel={accessibilityLabel}
      selectable={selecionavel}
    >
      {children}
    </Text>
  );
}

// ---- Cartão ------------------------------------------------------------------------------

export function Cartao({ children, estilo, onPress, rotulo }: { children: ReactNode; estilo?: StyleProp<ViewStyle>; onPress?: () => void; rotulo?: string }) {
  const { tema } = useFinancas();
  const base: ViewStyle = { backgroundColor: tema.card, borderRadius: Radius.lg, borderWidth: 1, borderColor: tema.line, padding: Spacing.lg };
  if (onPress) {
    return (
      <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={rotulo} style={({ pressed }) => [base, estilo, pressed && { opacity: 0.85 }]}>
        {children}
      </Pressable>
    );
  }
  return <View style={[base, estilo]}>{children}</View>;
}

// ---- Botão -------------------------------------------------------------------------------

interface BotaoProps {
  titulo: string;
  onPress: () => void;
  tipo?: 'primario' | 'secundario' | 'perigo' | 'fantasma';
  desabilitado?: boolean;
  carregando?: boolean;
  grande?: boolean;
  estilo?: StyleProp<ViewStyle>;
  rotulo?: string;
  cheio?: boolean;
}

export function Botao({ titulo, onPress, tipo = 'primario', desabilitado, carregando, grande, estilo, rotulo, cheio }: BotaoProps) {
  const { tema, tk } = useFinancas();
  const off = desabilitado || carregando;
  const cfg = {
    primario: { bg: tema.accent, cor: tk.sobreDestaque, borda: tema.accent },
    secundario: { bg: 'transparent', cor: tk.destaqueTexto, borda: tk.destaqueTexto },
    perigo: { bg: 'transparent', cor: tk.despesa, borda: tk.despesa },
    fantasma: { bg: 'transparent', cor: tk.destaqueTexto, borda: 'transparent' },
  }[tipo];
  return (
    <Pressable
      onPress={off ? undefined : onPress}
      accessibilityRole="button"
      accessibilityLabel={rotulo ?? titulo}
      accessibilityState={{ disabled: !!off, busy: !!carregando }}
      style={({ pressed }) => [
        {
          minHeight: grande ? 56 : TAP_TARGET + 4,
          paddingHorizontal: Spacing.lg,
          borderRadius: Radius.md,
          backgroundColor: cfg.bg,
          borderWidth: 1.5,
          borderColor: cfg.borda,
          alignItems: 'center',
          justifyContent: 'center',
          opacity: off ? 0.5 : pressed ? 0.85 : 1,
        },
        cheio && { alignSelf: 'stretch' },
        estilo,
      ]}
    >
      <Text style={{ color: cfg.cor, fontSize: grande ? 18 : 15, fontWeight: '700' }}>{carregando ? 'Aguarde...' : titulo}</Text>
    </Pressable>
  );
}

// ---- Chip e segmentado ----------------------------------------------------------------------------

export function Chip({ rotulo, ativo, onPress, rotuloAcess }: { rotulo: string; ativo?: boolean; onPress: () => void; rotuloAcess?: string }) {
  const { tema, tk } = useFinancas();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={rotuloAcess ?? rotulo}
      accessibilityState={{ selected: !!ativo }}
      style={{
        minHeight: TAP_TARGET,
        paddingHorizontal: Spacing.lg,
        borderRadius: Radius.pill,
        borderWidth: 1.5,
        borderColor: ativo ? tema.accent : tema.line,
        backgroundColor: ativo ? tema.accent : tema.card,
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: Spacing.sm,
      }}
    >
      <Text style={{ color: ativo ? tk.sobreDestaque : tema.text, fontSize: 14, fontWeight: '600' }}>{ativo ? `✓ ${rotulo}` : rotulo}</Text>
    </Pressable>
  );
}

export function Segmentado<T extends string>({ opcoes, valor, onChange, rotulo }: { opcoes: { id: T; rotulo: string }[]; valor: T; onChange: (v: T) => void; rotulo: string }) {
  const { tema, tk } = useFinancas();
  return (
    <View
      accessibilityRole="tablist"
      accessibilityLabel={rotulo}
      style={{ flexDirection: 'row', backgroundColor: tema.cardSunken, borderRadius: Radius.md, padding: 3, borderWidth: 1, borderColor: tema.line }}
    >
      {opcoes.map((o) => {
        const ativo = o.id === valor;
        return (
          <Pressable
            key={o.id}
            onPress={() => onChange(o.id)}
            accessibilityRole="tab"
            accessibilityLabel={o.rotulo}
            accessibilityState={{ selected: ativo }}
            style={{ flex: 1, minHeight: TAP_TARGET, borderRadius: Radius.sm, alignItems: 'center', justifyContent: 'center', backgroundColor: ativo ? tema.accent : 'transparent', paddingHorizontal: 2 }}
          >
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ color: ativo ? tk.sobreDestaque : tema.text, fontWeight: ativo ? '800' : '600', fontSize: 13 }}>
              {o.rotulo}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

// ---- Selo ---------------------------------------------------------------------------------------------

export function Selo({ texto, tom = 'neutro', simbolo }: { texto: string; tom?: 'receita' | 'despesa' | 'aviso' | 'neutro'; simbolo?: string }) {
  const { tema, tk } = useFinancas();
  const mapa = {
    receita: { bg: tk.receitaSuave, cor: tk.receita },
    despesa: { bg: tk.despesaSuave, cor: tk.despesa },
    aviso: { bg: tk.avisoSuave, cor: tk.aviso },
    neutro: { bg: tema.cardSunken, cor: tk.suave },
  }[tom];
  return (
    <View style={{ backgroundColor: mapa.bg, borderRadius: Radius.pill, paddingHorizontal: 8, paddingVertical: 2, alignSelf: 'flex-start' }}>
      <Text style={{ color: mapa.cor, fontSize: 12, fontWeight: '700' }}>{simbolo ? `${simbolo} ${texto}` : texto}</Text>
    </View>
  );
}

// ---- Skeleton -----------------------------------------------------------------------------------------------

export function Skeleton({ largura = '100%', altura = 16, estilo }: { largura?: number | `${number}%`; altura?: number; estilo?: StyleProp<ViewStyle> }) {
  const { tema } = useFinancas();
  const reduzir = useReduzirMovimento();
  const anim = useRef(new Animated.Value(0.45)).current;
  useEffect(() => {
    if (reduzir) {
      anim.setValue(0.6);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(anim, { toValue: 0.9, duration: 700, useNativeDriver: Platform.OS !== 'web' }),
        Animated.timing(anim, { toValue: 0.45, duration: 700, useNativeDriver: Platform.OS !== 'web' }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [reduzir, anim]);
  return <Animated.View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[{ width: largura, height: altura, borderRadius: Radius.sm, backgroundColor: tema.cardSunken, opacity: anim }, estilo]} />;
}

export function SkeletonLista({ linhas = 5 }: { linhas?: number }) {
  return (
    <View accessibilityLabel="Carregando" accessibilityRole="progressbar" style={{ gap: Spacing.md, padding: Spacing.lg }}>
      {Array.from({ length: linhas }, (_, i) => (
        <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.md }}>
          <Skeleton largura={40} altura={40} estilo={{ borderRadius: 20 }} />
          <View style={{ flex: 1, gap: 6 }}>
            <Skeleton largura="60%" altura={14} />
            <Skeleton largura="35%" altura={11} />
          </View>
          <Skeleton largura={70} altura={16} />
        </View>
      ))}
    </View>
  );
}

// ---- Estado vazio ---------------------------------------------------------------------------------------------

export function EstadoVazio({ emoji, titulo, texto, acao }: { emoji: string; titulo: string; texto: string; acao?: { rotulo: string; onPress: () => void } }) {
  return (
    <View style={{ alignItems: 'center', padding: Spacing.xxl, gap: Spacing.md }}>
      <Text style={{ fontSize: 44 }} accessibilityElementsHidden importantForAccessibility="no">
        {emoji}
      </Text>
      <Texto v="subtitulo" centro cor="pagina">
        {titulo}
      </Texto>
      <Texto v="corpo" centro cor="pagina" estilo={{ opacity: 0.85 }}>
        {texto}
      </Texto>
      {acao ? <Botao titulo={acao.rotulo} onPress={acao.onPress} /> : null}
    </View>
  );
}

// ---- Folha (modal de baixo) ------------------------------------------------------------------------------------

export function Folha({ visivel, onFechar, titulo, children, cheia }: { visivel: boolean; onFechar: () => void; titulo: string; children: ReactNode; cheia?: boolean }) {
  const { tema, tk } = useFinancas();
  const insets = useSafeAreaInsets();
  const reduzir = useReduzirMovimento();
  return (
    <Modal visible={visivel} transparent animationType={reduzir ? 'none' : 'slide'} onRequestClose={onFechar} statusBarTranslucent>
      <View style={{ flex: 1, backgroundColor: Sheet.scrim, justifyContent: 'flex-end', alignItems: 'center' }}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onFechar} accessibilityLabel="Fechar" accessibilityRole="button" />
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ width: '100%', maxWidth: APP_MAX_WIDTH, maxHeight: '92%', ...(cheia ? { height: '92%' } : null) }}>
          <View style={{ flex: cheia ? 1 : undefined, backgroundColor: tema.page, borderTopLeftRadius: Radius.xl, borderTopRightRadius: Radius.xl, paddingBottom: insets.bottom + Spacing.md, borderWidth: 1, borderColor: tema.line }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: Spacing.lg, paddingTop: Spacing.md }}>
              <View style={{ flex: 1 }}>
                <Texto v="titulo" cor="pagina" linhas={1}>
                  {titulo}
                </Texto>
              </View>
              <Pressable onPress={onFechar} accessibilityRole="button" accessibilityLabel="Fechar" style={{ width: TAP_TARGET, height: TAP_TARGET, alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ color: tk.destaqueTexto, fontSize: 22, fontWeight: '700' }}>✕</Text>
              </Pressable>
            </View>
            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: Spacing.lg, paddingTop: Spacing.sm, gap: Spacing.md }}>
              {children}
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

// ---- Ajuda (?) -----------------------------------------------------------------------------------------------------------

export function Ajuda({ termo }: { termo: TermoId }) {
  const { tema, tk } = useFinancas();
  const [aberto, setAberto] = useState(false);
  const info = GLOSSARIO[termo];
  return (
    <>
      <Pressable
        onPress={() => setAberto(true)}
        accessibilityRole="button"
        accessibilityLabel={`O que é ${info.titulo}?`}
        hitSlop={8}
        style={{ width: TAP_TARGET, height: TAP_TARGET, alignItems: 'center', justifyContent: 'center', marginVertical: -12 }}
      >
        <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, borderColor: tk.destaqueTexto, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: tk.destaqueTexto, fontSize: 13, fontWeight: '800' }}>?</Text>
        </View>
      </Pressable>
      <Folha visivel={aberto} onFechar={() => setAberto(false)} titulo={info.titulo}>
        <Texto v="corpo" cor="pagina">
          {info.texto}
        </Texto>
        <Botao titulo="Entendi" onPress={() => setAberto(false)} tipo="secundario" />
        <View style={{ height: 1, backgroundColor: tema.line }} />
      </Folha>
    </>
  );
}

// ---- Campos ---------------------------------------------------------------------------------------------------------------------

export function Campo({
  rotulo, valor, onChange, placeholder, teclado, maxLength, multilinha, onFoco, onDesfoco, erro,
}: {
  rotulo: string;
  valor: string;
  onChange: (v: string) => void;
  placeholder?: string;
  teclado?: 'default' | 'numeric' | 'decimal-pad';
  maxLength?: number;
  multilinha?: boolean;
  onFoco?: () => void;
  onDesfoco?: () => void;
  erro?: string | null;
}) {
  const { tema, tk } = useFinancas();
  return (
    <View style={{ gap: 4 }}>
      <Texto v="rotulo" cor="pagina">
        {rotulo}
      </Texto>
      <TextInput
        value={valor}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={tk.suave}
        keyboardType={teclado}
        maxLength={maxLength}
        multiline={multilinha}
        onFocus={onFoco}
        onBlur={onDesfoco}
        accessibilityLabel={rotulo}
        style={{ minHeight: TAP_TARGET + 4, borderRadius: Radius.md, borderWidth: 1.5, borderColor: erro ? tk.despesa : tema.line, backgroundColor: tema.card, color: tema.text, paddingHorizontal: Spacing.md, fontSize: 16 }}
      />
      {erro ? (
        <Texto v="pequeno" cor="despesa">
          {erro}
        </Texto>
      ) : null}
    </View>
  );
}

/** Campo de dinheiro com máscara: digitou 1290, mostra 12,90. */
export function CampoMoeda({ rotulo, centavos, onChange, erro }: { rotulo: string; centavos: number; onChange: (c: number) => void; erro?: string | null }) {
  const { tema, tk } = useFinancas();
  return (
    <View style={{ gap: 4 }}>
      <Texto v="rotulo" cor="pagina">
        {rotulo}
      </Texto>
      <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: TAP_TARGET + 4, borderRadius: Radius.md, borderWidth: 1.5, borderColor: erro ? tk.despesa : tema.line, backgroundColor: tema.card, paddingHorizontal: Spacing.md }}>
        <Text style={{ color: tk.suave, fontSize: 16, fontWeight: '700', marginRight: 6 }}>R$</Text>
        <TextInput
          value={centavos > 0 ? formatarNumero(centavos) : ''}
          onChangeText={(t) => onChange(centavosDosDigitos(t))}
          placeholder="0,00"
          placeholderTextColor={tk.suave}
          keyboardType="numeric"
          accessibilityLabel={rotulo}
          style={{ flex: 1, color: tema.text, fontSize: 18, fontWeight: '700', minHeight: TAP_TARGET }}
        />
      </View>
      {erro ? (
        <Texto v="pequeno" cor="despesa">
          {erro}
        </Texto>
      ) : null}
    </View>
  );
}

export function Interruptor({ rotulo, valor, onChange, detalhe }: { rotulo: string; valor: boolean; onChange: (v: boolean) => void; detalhe?: string }) {
  const { tema, tk } = useFinancas();
  return (
    <Pressable
      onPress={() => onChange(!valor)}
      accessibilityRole="switch"
      accessibilityLabel={rotulo}
      accessibilityState={{ checked: valor }}
      style={{ flexDirection: 'row', alignItems: 'center', minHeight: TAP_TARGET + 4, gap: Spacing.md }}
    >
      <View style={{ flex: 1 }}>
        <Texto v="corpo" cor="pagina" estilo={{ fontWeight: '600' }}>
          {rotulo}
        </Texto>
        {detalhe ? (
          <Texto v="pequeno" cor="suave">
            {detalhe}
          </Texto>
        ) : null}
      </View>
      <Switch value={valor} onValueChange={onChange} trackColor={{ false: tema.track, true: tema.accent }} thumbColor={valor ? tk.sobreDestaque : tema.card} accessibilityLabel={rotulo} />
    </Pressable>
  );
}

// ---- Progresso -------------------------------------------------------------------------------------------------------------------

export function BarraProgresso({ pct, cor, rotulo }: { pct: number; cor?: string; rotulo: string }) {
  const { tema } = useFinancas();
  const valor = Math.max(0, Math.min(100, pct));
  return (
    <View accessibilityRole="progressbar" accessibilityLabel={rotulo} accessibilityValue={{ min: 0, max: 100, now: Math.round(valor) }} style={{ height: 10, borderRadius: 5, backgroundColor: tema.track, overflow: 'hidden' }}>
      <View style={{ width: `${valor}%`, height: '100%', backgroundColor: cor ?? tema.fill, borderRadius: 5 }} />
    </View>
  );
}

// ---- Valor (com privacidade) ------------------------------------------------------------------------------------------------------

interface ValorProps {
  centavos: number;
  /** receita: ▲ +R$; despesa: ▼ −R$; neutro: o próprio sinal do número. */
  tipo?: 'receita' | 'despesa' | 'neutro';
  v?: Variante;
  /** Cor fixa (usada sobre o cartão de destaque). */
  corFixa?: string;
  estilo?: StyleProp<TextStyle>;
  semSeta?: boolean;
}

export function Valor({ centavos, tipo = 'neutro', v = 'subtitulo', corFixa, estilo, semSeta }: ValorProps) {
  const { tema, tk, oculto } = useFinancas();
  const abs = Math.abs(centavos);
  let texto: string;
  let rotulo: string;
  if (tipo === 'receita' || tipo === 'despesa') {
    texto = `${semSeta ? '' : tipo === 'receita' ? '▲ ' : '▼ '}${formatarComSinal(abs, tipo)}`;
    rotulo = `${tipo === 'receita' ? 'Entrou' : 'Saiu'} ${formatarBRL(abs)}`;
  } else {
    texto = formatarBRL(centavos);
    rotulo = centavos < 0 ? `Negativo ${formatarBRL(abs)}` : formatarBRL(centavos);
  }
  if (oculto) {
    texto = 'R$ ••••';
    rotulo = 'Valor oculto';
  }
  const cor = corFixa ?? (tipo === 'receita' ? tk.receita : tipo === 'despesa' ? tk.despesa : tema.text);
  return (
    <Text accessibilityLabel={rotulo} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} style={[VARIANTES[v], { color: cor }, estilo]}>
      {texto}
    </Text>
  );
}

export function Divisor() {
  const { tema } = useFinancas();
  return <View style={{ height: 1, backgroundColor: tema.line }} />;
}

/** Memoiza um estilo que depende do tema. */
export function useEstilo<T extends StyleSheet.NamedStyles<T>>(fabrica: () => T, deps: unknown[]): T {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => StyleSheet.create(fabrica()), deps);
}
