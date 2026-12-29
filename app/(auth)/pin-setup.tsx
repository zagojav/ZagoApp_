import { useCallback, useRef, useState } from 'react';
import { View, Text, StyleSheet, Image, ActivityIndicator } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { criarPin, traduzirErroPin } from '@/utils/pin';
import { marcarPinCriado } from '@/hooks/usePerfisPublicos';
import { useActiveProfile } from '@/hooks/useActiveProfile';
import { useHidratado } from '@/hooks/useHidratado';
import { PinPad } from '@/components/pin-pad';
import { BotaoTrocarPerfil } from '@/components/botao-trocar-perfil';
import { PERSON_PROFILES } from '@/constants/personProfiles';
import { PROFILE_THEMES } from '@/constants/profileTheme';
import { Casa, Spacing, shadow } from '@/constants/design';
import type { PersonId } from '@/types/database';

type Step = 'create' | 'confirm';

export default function PinSetupScreen() {
  const { userId } = useLocalSearchParams<{ userId: PersonId }>();
  const { setActiveProfile } = useActiveProfile();
  const [step, setStep] = useState<Step>('create');
  const [firstPin, setFirstPin] = useState('');
  const [error, setError] = useState('');
  const [codigoErro, setCodigoErro] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
  // Trava contra gravação dupla (toque rápido ou efeito disparando duas vezes).
  const gravandoRef = useRef(false);

  // Voltar limpa dígitos (remonta o teclado) e a mensagem de erro.
  const limparTela = useCallback(() => {
    setError('');
    setCodigoErro('');
    setFirstPin('');
    setStep('create');
    setAttempt((a) => a + 1);
  }, []);

  // O ?userId= só existe no navegador: no HTML do build a tela não sabe o
  // perfil. Até hidratar, mostra o mesmo fundo neutro dos dois lados (#418).
  const hidratado = useHidratado();

  const profile = userId ? PERSON_PROFILES[userId] : null;

  if (!hidratado) {
    return <View style={[styles.container, { backgroundColor: Casa.page }]} />;
  }

  if (!profile) {
    return (
      <View style={[styles.container, { backgroundColor: Casa.page }]}>
        <BotaoTrocarPerfil cor={Casa.ink} />
        <Text style={[styles.title, { color: Casa.ink }]}>Perfil não encontrado</Text>
      </View>
    );
  }

  const theme = PROFILE_THEMES[profile.id];

  const handleComplete = async (value: string) => {
    if (step === 'create') {
      setFirstPin(value);
      setError('');
      setCodigoErro('');
      setStep('confirm');
      setAttempt((a) => a + 1);
      return;
    }

    if (value !== firstPin) {
      setError('Os PINs não coincidem. Vamos tentar de novo.');
      setCodigoErro('');
      setFirstPin('');
      setStep('create');
      setAttempt((a) => a + 1);
      return;
    }

    if (gravandoRef.current) return;
    gravandoRef.current = true;
    setSaving(true);
    setError('');
    setCodigoErro('');
    try {
      // O servidor guarda o hash forte e já devolve o login do perfil.
      await criarPin(profile.id, value);
      marcarPinCriado(profile.id);
      await setActiveProfile(profile.id);
      // O início confere a sessão, prepara os dados e leva para a Home.
      router.replace('/');
    } catch (erro) {
      const { mensagem, codigo } = traduzirErroPin(erro, 'criar');
      setError(mensagem);
      setCodigoErro(codigo);
      setSaving(false);
      setFirstPin('');
      setStep('create');
      setAttempt((a) => a + 1);
    } finally {
      gravandoRef.current = false;
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.page }]}>
      <BotaoTrocarPerfil cor={theme.onPage} aoVoltar={limparTela} desabilitado={saving} />
      <Image source={profile.image} style={[styles.avatar, { borderColor: theme.fill }]} />
      <Text style={[styles.title, { color: theme.onPage }]}>Oi, {profile.name}!</Text>
      <Text style={[styles.subtitle, { color: theme.textOnPage }]}>
        {step === 'create' ? 'Crie um PIN de 4 dígitos' : 'Digite o PIN novamente para confirmar'}
      </Text>

      {saving ? (
        <View style={styles.padPlaceholder} accessibilityLabel="Salvando PIN">
          <ActivityIndicator size="large" color={theme.fill} />
          <Text style={[styles.savingText, { color: theme.textOnPage }]}>Salvando…</Text>
        </View>
      ) : (
        <PinPad
          key={attempt}
          accentColor={theme.fill}
          textColor={theme.onPage}
          errorColor={theme.erro}
          onComplete={handleComplete}
          errorMessage={error}
        />
      )}

      {codigoErro ? (
        <Text style={[styles.codigoErro, { color: theme.textOnPage }]}>código: {codigoErro}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: Spacing.xxl },
  avatar: {
    width: 92,
    height: 92,
    borderRadius: 46,
    borderWidth: 3,
    marginBottom: Spacing.lg,
    ...shadow(2),
  },
  title: { fontSize: 24, fontWeight: '700', marginBottom: Spacing.xs, letterSpacing: 0.3 },
  subtitle: { fontSize: 14, marginBottom: Spacing.xl, textAlign: 'center', fontWeight: '500' },
  padPlaceholder: { height: 282, justifyContent: 'center', alignItems: 'center' },
  savingText: { marginTop: Spacing.md, fontSize: 13, fontWeight: '500' },
  codigoErro: { marginTop: Spacing.sm, fontSize: 11 },
});
