import { useEffect, useState } from 'react';
import { View, Text, ActivityIndicator, StyleSheet, TouchableOpacity } from 'react-native';
import { Redirect } from 'expo-router';
import { useSessao } from '@/context/SessaoContext';
import { useActiveProfile } from '@/hooks/useActiveProfile';
import { ensureFamilySeeded, ensurePetsSeeded } from '@/services/seed';
import { withTimeout } from '@/utils/withTimeout';
import { classificarErro, registrarErro } from '@/utils/erros';
import { Casa, Radius, Spacing, Type, shadow } from '@/constants/design';

export default function Index() {
  // Sessão = token do perfil (Fase 0). Sem sessão, vai para a seleção.
  const { perfilDaSessao: user, carregando: authLoading, erro: authError } = useSessao();
  const { activeProfileId, loading: profileLoading, setActiveProfile, clearActiveProfile } = useActiveProfile();
  const [seeded, setSeeded] = useState(false);
  const [seedError, setSeedError] = useState<Error | null>(null);

  useEffect(() => {
    if (user && !seeded && !seedError) {
      withTimeout(
        Promise.all([ensureFamilySeeded(), ensurePetsSeeded()]),
        10000,
        'Não foi possível carregar os dados da família. Tente recarregar a página.'
      )
        .then(() => setSeeded(true))
        .catch((err) => {
          registrarErro('[INICIO]', 'preparar-dados', err, 'carregar');
          setSeedError(err instanceof Error ? err : Object.assign(new Error(String(err)), { code: (err as { code?: string })?.code }));
        });
    }
  }, [user, seeded, seedError]);

  // O token manda: o perfil ativo salvo no aparelho acompanha quem entrou.
  useEffect(() => {
    if (authLoading || profileLoading) return;
    if (user && activeProfileId !== user) setActiveProfile(user).catch(() => {});
    if (!user && activeProfileId) clearActiveProfile().catch(() => {});
  }, [user, activeProfileId, authLoading, profileLoading, setActiveProfile, clearActiveProfile]);

  const fatalError = authError || seedError;
  if (fatalError) {
    // Antes mostrava a mensagem crua do Firebase (em inglês, ex: "Missing or
    // insufficient permissions.") e não havia como tentar de novo.
    const amigavel = classificarErro(fatalError, 'carregar');
    return (
      <View style={styles.container}>
        <View style={styles.errorCard}>
          <Text style={styles.errorIcon}>📡</Text>
          <Text style={styles.errorTitle}>Não foi possível conectar</Text>
          <Text style={styles.errorMessage}>{amigavel.mensagem}</Text>
          <Text style={styles.errorHint}>código: {amigavel.codigo}</Text>
          {seedError && !authError ? (
            <TouchableOpacity
              style={styles.retry}
              onPress={() => setSeedError(null)}
              accessibilityRole="button"
              accessibilityLabel="Tentar conectar de novo"
            >
              <Text style={styles.retryText}>Tentar de novo</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      </View>
    );
  }

  if (authLoading || profileLoading || (user && !seeded)) {
    return (
      <View style={styles.container}>
        <Text style={styles.brand}>ZagoApp</Text>
        <ActivityIndicator size="large" color={Casa.ink} style={{ marginTop: Spacing.xl }} accessibilityLabel="Carregando" />
      </View>
    );
  }

  if (user) {
    return <Redirect href="/(home)/inicio" />;
  }

  return <Redirect href="/(auth)/profile-select" />;
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: Casa.page,
    paddingHorizontal: Spacing.xxl,
  },
  brand: { ...Type.screenTitle, fontSize: 26, color: Casa.ink },
  errorCard: {
    backgroundColor: Casa.surface,
    borderRadius: Radius.lg,
    padding: Spacing.xxl,
    alignItems: 'center',
    maxWidth: 420,
    ...shadow(2),
  },
  errorIcon: { fontSize: 34, lineHeight: 40, marginBottom: Spacing.md },
  errorTitle: { fontSize: 17, fontWeight: '700', color: Casa.ink, marginBottom: Spacing.sm, textAlign: 'center' },
  errorMessage: { fontSize: 13, color: Casa.inkMuted, textAlign: 'center', marginBottom: Spacing.md, lineHeight: 19 },
  // Código técnico em letra pequena. inkFaint sobre branco dava 3.1:1.
  errorHint: { fontSize: 11, color: Casa.inkMuted, textAlign: 'center', lineHeight: 16 },
  retry: { marginTop: Spacing.md, minHeight: 44, justifyContent: 'center', paddingHorizontal: Spacing.lg },
  retryText: { fontSize: 14, fontWeight: '700', color: Casa.ink, textDecorationLine: 'underline' },
});
