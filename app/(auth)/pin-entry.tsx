import { useCallback, useRef, useState } from 'react';
import { View, Text, StyleSheet, Image, ActivityIndicator } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useActiveProfile } from '@/hooks/useActiveProfile';
import { usePerfisPublicos } from '@/hooks/usePerfisPublicos';
import { entrarComPin, traduzirErroPin } from '@/utils/pin';
import { useHidratado } from '@/hooks/useHidratado';
import { PinPad } from '@/components/pin-pad';
import { BotaoTrocarPerfil } from '@/components/botao-trocar-perfil';
import { PERSON_PROFILES } from '@/constants/personProfiles';
import { PROFILE_THEMES } from '@/constants/profileTheme';
import { Casa, Spacing, shadow } from '@/constants/design';
import type { PersonId } from '@/types/database';

export default function PinEntryScreen() {
  const { userId } = useLocalSearchParams<{ userId: PersonId }>();
  // Só para a foto: o PIN é conferido no servidor, não aqui.
  const { perfis } = usePerfisPublicos();
  const { setActiveProfile } = useActiveProfile();
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [checking, setChecking] = useState(false);
  const [codigoErro, setCodigoErro] = useState('');
  const conferindoRef = useRef(false);

  // Voltar limpa dígitos (remonta o teclado) e a mensagem de erro.
  const limparTela = useCallback(() => {
    setError('');
    setCodigoErro('');
    setAttempt((a) => a + 1);
  }, []);

  // O ?userId= só existe no navegador: no HTML do build a tela não sabe o
  // perfil. Até hidratar, mostra o mesmo fundo neutro dos dois lados (#418).
  const hidratado = useHidratado();

  const profile = userId ? PERSON_PROFILES[userId] : null;
  const fotoUrl = perfis.find((p) => p.id === userId)?.fotoUrl ?? null;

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
    // Trava contra conferência dupla (toque rápido).
    if (conferindoRef.current) return;
    conferindoRef.current = true;
    setChecking(true);
    setError('');
    setCodigoErro('');
    try {
      await entrarComPin(profile.id, value);
      await setActiveProfile(profile.id);
      // O início confere a sessão, prepara os dados e leva para a Home.
      router.replace('/');
    } catch (erro) {
      const { mensagem, codigo } = traduzirErroPin(erro, 'entrar');
      setError(mensagem);
      // PIN incorreto é erro do dia a dia: sem código técnico na tela.
      setCodigoErro(codigo === 'pin-incorreto' ? '' : codigo);
      setAttempt((a) => a + 1);
      setChecking(false);
    } finally {
      conferindoRef.current = false;
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.page }]}>
      <BotaoTrocarPerfil cor={theme.onPage} aoVoltar={limparTela} desabilitado={checking} />
      <Image
        source={fotoUrl ? { uri: fotoUrl } : profile.image}
        style={[styles.avatar, { borderColor: theme.fill }]}
      />
      <Text style={[styles.title, { color: theme.onPage }]}>{profile.name}</Text>
      <Text style={[styles.subtitle, { color: theme.textOnPage }]}>Digite seu PIN</Text>

      {checking ? (
        <View style={styles.padPlaceholder}>
          <ActivityIndicator size="large" color={theme.fill} />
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
  /** Mesma altura do teclado, para a tela não "pular" durante a checagem. */
  padPlaceholder: { height: 282, justifyContent: 'center', alignItems: 'center' },
  codigoErro: { marginTop: Spacing.sm, fontSize: 11 },
});
