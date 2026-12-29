import { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator } from 'react-native';
import { router } from 'expo-router';
import { alterarPin, traduzirErroPin } from '@/utils/pin';
import { useActiveProfile } from '@/hooks/useActiveProfile';
import { PinPad } from '@/components/pin-pad';
import { DrawerMenuButton } from '@/components/drawer-menu-button';
import { TourGuiado } from '@/components/ajuda/TourGuiado';
import { TermoComAjuda } from '@/components/ajuda/TermoComAjuda';
import { PERSON_PROFILES } from '@/constants/personProfiles';
import { PROFILE_THEMES } from '@/constants/profileTheme';
import { Casa, Radius, Spacing, shadow } from '@/constants/design';

type Step = 'current' | 'new' | 'confirm' | 'done';

export default function SettingsScreen() {
  // Configurações é de TODOS os perfis: cada um troca o próprio PIN.
  // (Antes abria um listener de `users` só para travar o teclado enquanto
  // carregava, sem usar os dados; o PIN é conferido no servidor.)
  const { activeProfileId } = useActiveProfile();
  const [step, setStep] = useState<Step>('current');
  const [newPin, setNewPin] = useState('');
  // O PIN atual é conferido pelo servidor na hora de salvar (/api/alterar-pin).
  const [pinAtual, setPinAtual] = useState('');
  const [error, setError] = useState('');
  // Código técnico em letra pequena, igual à tela de PIN.
  const [codigoErro, setCodigoErro] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [saving, setSaving] = useState(false);

  const profile = activeProfileId ? PERSON_PROFILES[activeProfileId] : null;

  const goHome = () => router.replace('/(home)/inicio');

  if (!profile) {
    return (
      <View style={[styles.container, { backgroundColor: Casa.page }]}>
        <DrawerMenuButton />
        <ActivityIndicator size="large" color={Casa.accent} />
      </View>
    );
  }

  const theme = PROFILE_THEMES[profile.id];

  const handleCurrentPin = (value: string) => {
    setPinAtual(value);
    setError('');
    setCodigoErro('');
    setStep('new');
    setAttempt((a) => a + 1);
  };

  const handleNewPin = (value: string) => {
    setNewPin(value);
    setError('');
    setCodigoErro('');
    setStep('confirm');
    setAttempt((a) => a + 1);
  };

  const handleConfirmPin = async (value: string) => {
    if (value !== newPin) {
      setError('Os PINs não coincidem. Vamos tentar de novo.');
      setCodigoErro('');
      setNewPin('');
      setStep('new');
      setAttempt((a) => a + 1);
      return;
    }
    if (!activeProfileId || saving) return;
    setSaving(true);
    try {
      await alterarPin(activeProfileId, pinAtual, value);
      setPinAtual('');
      setStep('done');
    } catch (erro) {
      const { mensagem, codigo } = traduzirErroPin(erro, 'trocar');
      setError(mensagem);
      setCodigoErro(codigo === 'pin-incorreto' ? '' : codigo);
      setNewPin('');
      // PIN atual errado (ou bloqueio): volta para o primeiro passo.
      if (codigo === 'pin-incorreto' || codigo === 'bloqueado') {
        setPinAtual('');
        setStep('current');
      } else {
        setStep('new');
      }
      setAttempt((a) => a + 1);
    } finally {
      setSaving(false);
    }
  };

  /** Passo 1 de 3, 2 de 3... — deixa claro onde a pessoa está no fluxo. */
  const stepIndex = step === 'current' ? 0 : step === 'new' ? 1 : 2;

  return (
    <View style={[styles.container, { backgroundColor: theme.page }]}>
      <DrawerMenuButton />
      <TourGuiado secao="configuracoes" />
      <Text style={[styles.title, { color: theme.onPage }]} accessibilityRole="header">Configurações</Text>
      <Text style={[styles.subtitle, { color: theme.textOnPage }]}>
        Alterar PIN de {profile.name}
      </Text>
      <TermoComAjuda texto="O que é o PIN?" termo="pin" corTexto={theme.textOnPage} corFundo={theme.page} />

      {step !== 'done' && (
        <View style={styles.stepper}>
          {[0, 1, 2].map((i) => (
            <View
              key={i}
              style={[
                styles.stepDot,
                { backgroundColor: i <= stepIndex ? theme.fill : theme.track },
                i === stepIndex && styles.stepDotCurrent,
              ]}
            />
          ))}
        </View>
      )}

      {step === 'current' && (
        <>
          <Text style={[styles.stepLabel, { color: theme.onPage }]}>Digite seu PIN atual</Text>
          <PinPad key={attempt} accentColor={theme.fill} textColor={theme.onPage} errorColor={theme.erro} onComplete={handleCurrentPin} errorMessage={error} />
        </>
      )}

      {step === 'new' && (
        <>
          <Text style={[styles.stepLabel, { color: theme.onPage }]}>Digite o novo PIN</Text>
          <PinPad key={attempt} accentColor={theme.fill} textColor={theme.onPage} errorColor={theme.erro} onComplete={handleNewPin} errorMessage={error} />
        </>
      )}

      {step === 'confirm' && (
        <>
          <Text style={[styles.stepLabel, { color: theme.onPage }]}>Confirme o novo PIN</Text>
          {saving ? (
            <View style={styles.padPlaceholder}>
              <ActivityIndicator size="large" color={theme.fill} />
            </View>
          ) : (
            <PinPad key={attempt} accentColor={theme.fill} textColor={theme.onPage} errorColor={theme.erro} onComplete={handleConfirmPin} errorMessage={error} />
          )}
        </>
      )}

      {codigoErro && step !== 'done' ? (
        <Text style={[styles.codigoErro, { color: theme.textOnPage }]}>código: {codigoErro}</Text>
      ) : null}

      {step === 'done' && (
        <>
          <Text style={[styles.doneIcon]}>✅</Text>
          <Text style={[styles.stepLabel, { color: theme.onPage }]}>PIN atualizado com sucesso!</Text>
          <TouchableOpacity
            style={[styles.doneBtn, { backgroundColor: theme.accent }]}
            onPress={goHome}
            activeOpacity={0.85}
            accessibilityRole="button"
          >
            <Text style={[styles.doneBtnText, { color: theme.onAccent }]}>Voltar para a Página Inicial</Text>
          </TouchableOpacity>
        </>
      )}

      {step !== 'done' && (
        <TouchableOpacity style={styles.cancelLink} onPress={goHome} activeOpacity={0.7} accessibilityRole="button" accessibilityLabel="Cancelar troca de PIN">
          <Text style={[styles.cancelLinkText, { color: theme.textOnPage }]}>Cancelar</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: Spacing.xxl },
  title: { fontSize: 24, fontWeight: '700', marginBottom: Spacing.xs, letterSpacing: 0.3 },
  subtitle: { fontSize: 13, marginBottom: Spacing.lg, textAlign: 'center', fontWeight: '500' },
  stepper: { flexDirection: 'row', gap: Spacing.sm, marginBottom: Spacing.xl },
  stepDot: { width: 20, height: 4, borderRadius: 2 },
  stepDotCurrent: { width: 28 },
  stepLabel: { fontSize: 14, marginBottom: Spacing.lg, textAlign: 'center', fontWeight: '600' },
  padPlaceholder: { height: 282, justifyContent: 'center', alignItems: 'center' },
  doneIcon: { fontSize: 44, lineHeight: 52, marginBottom: Spacing.sm },
  doneBtn: {
    marginTop: Spacing.sm,
    paddingVertical: Spacing.md + 2,
    paddingHorizontal: Spacing.xxl,
    borderRadius: Radius.md,
    ...shadow(1),
  },
  doneBtnText: { fontWeight: '700', fontSize: 15 },
  cancelLink: { marginTop: Spacing.xl, paddingVertical: Spacing.sm, paddingHorizontal: Spacing.md, minHeight: 44, justifyContent: 'center' },
  codigoErro: { marginTop: Spacing.sm, fontSize: 11 },
  cancelLinkText: { fontSize: 13, fontWeight: '600', textDecorationLine: 'underline' },
});
