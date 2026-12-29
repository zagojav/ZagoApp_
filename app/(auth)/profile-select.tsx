import { View, Text, StyleSheet, Image, TouchableOpacity, ScrollView, ActivityIndicator } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { usePerfisPublicos } from '@/hooks/usePerfisPublicos';
import type { PerfilPublico } from '@/services/api';
import { PERSON_ORDER, PERSON_PROFILES } from '@/constants/personProfiles';
import { Casa, Radius, Spacing, Type, shadow } from '@/constants/design';
import { classificarErro } from '@/utils/erros';

export default function ProfileSelectScreen() {
  const insets = useSafeAreaInsets();
  // Antes do login o app não lê o banco: a lista vem do servidor (/api/perfis).
  const { perfis: members, carregando: loading, erro: error, recarregar } = usePerfisPublicos();
  const erroAmigavel = error ? classificarErro(error, 'carregar') : null;
  // Só os perfis conhecidos pelo app, na ordem da família.
  const visiveis = PERSON_ORDER.filter((id) => members.some((m) => m.id === id));

  const handleSelectProfile = (member: PerfilPublico) => {
    if (member.pinDefinido) {
      router.push({ pathname: '/(auth)/pin-entry', params: { userId: member.id } });
    } else {
      router.push({ pathname: '/(auth)/pin-setup', params: { userId: member.id } });
    }
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top + Spacing.xxxl }]}>
      <View style={styles.intro}>
        <Text style={styles.brand}>ZagoApp</Text>
        <Text style={styles.title}>Deseja entrar em qual perfil?</Text>
      </View>

      {erroAmigavel ? (
        <View style={styles.errorBox} accessibilityRole="alert">
          <Text style={styles.errorTitle}>Não foi possível carregar os perfis</Text>
          <Text style={styles.errorMessage}>{erroAmigavel.mensagem}</Text>
          <Text style={styles.errorHint}>código: {erroAmigavel.codigo}</Text>
          <TouchableOpacity
            style={styles.retry}
            onPress={recarregar}
            accessibilityRole="button"
            accessibilityLabel="Tentar carregar os perfis de novo"
          >
            <Text style={styles.retryText}>Tentar de novo</Text>
          </TouchableOpacity>
        </View>
      ) : loading ? (
        <ActivityIndicator
          size="large"
          color={Casa.ink}
          style={{ marginTop: Spacing.xxxl }}
          accessibilityLabel="Carregando perfis"
        />
      ) : visiveis.length === 0 ? (
        <View style={styles.errorBox}>
          <Text style={styles.errorTitle}>Nenhum perfil encontrado</Text>
          <Text style={styles.errorMessage}>Avise o Zago para conferir o cadastro da família.</Text>
          <TouchableOpacity
            style={styles.retry}
            onPress={recarregar}
            accessibilityRole="button"
            accessibilityLabel="Tentar carregar os perfis de novo"
          >
            <Text style={styles.retryText}>Tentar de novo</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.scrollInner} showsVerticalScrollIndicator={false}>
          <View style={styles.grid}>
            {visiveis.map((id) => {
              const member = members.find((m) => m.id === id);
              const profile = PERSON_PROFILES[id];
              if (!member) return null;
              return (
                <TouchableOpacity
                  key={id}
                  style={styles.card}
                  activeOpacity={0.75}
                  onPress={() => handleSelectProfile(member)}
                  accessibilityRole="button"
                  accessibilityLabel={`Entrar como ${profile.name}`}
                >
                  <Image
                    source={member.fotoUrl ? { uri: member.fotoUrl } : profile.image}
                    style={[styles.avatar, { borderColor: profile.colors.accent }]}
                  />
                  <Text style={styles.name} numberOfLines={1}>{profile.name}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </ScrollView>
      )}
    </View>
  );
}

/** Célula de largura fixa: as colunas ficam no prumo em qualquer tela, e a
 *  grade fecha em 3 colunas — com seis pessoas, isso dá duas linhas cheias
 *  em vez de uma linha de quatro e outra de duas. */
const CARD = 104;
const COLUMNS = 3;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Casa.page, paddingHorizontal: Spacing.xl },
  intro: { alignItems: 'center', marginBottom: Spacing.xxl },
  brand: { ...Type.screenTitle, fontSize: 26, color: Casa.ink, marginBottom: Spacing.xs },
  // Casa.inkMuted sobre Casa.page dava 1.98:1; Casa.inkOnPage passa AA (5.3:1).
  title: { fontSize: 14, color: Casa.inkOnPage, fontWeight: '500', textAlign: 'center' },
  scrollInner: { paddingBottom: Spacing.xxl },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignSelf: 'center',
    maxWidth: CARD * COLUMNS + Spacing.xl * (COLUMNS - 1),
    gap: Spacing.xl,
  },
  card: { width: CARD, alignItems: 'center' },
  avatar: {
    width: 82,
    height: 82,
    borderRadius: 41,
    borderWidth: 3,
    marginBottom: Spacing.sm + 2,
    backgroundColor: Casa.surfaceWarm,
    ...shadow(2),
  },
  name: { fontSize: 14, fontWeight: '600', color: Casa.ink, textAlign: 'center' },
  errorBox: {
    marginTop: Spacing.xxl,
    backgroundColor: Casa.surface,
    borderRadius: Radius.md,
    padding: Spacing.xl,
    ...shadow(1),
  },
  errorTitle: { fontSize: 15, fontWeight: '700', color: Casa.ink, textAlign: 'center', marginBottom: Spacing.sm },
  errorMessage: { fontSize: 13, color: Casa.inkMuted, textAlign: 'center', marginBottom: Spacing.md },
  // Código técnico em letra pequena. inkFaint sobre branco dava 3.1:1.
  errorHint: { fontSize: 11, color: Casa.inkMuted, textAlign: 'center' },
  retry: { marginTop: Spacing.md, minHeight: 44, justifyContent: 'center', alignSelf: 'center', paddingHorizontal: Spacing.lg },
  retryText: { fontSize: 14, fontWeight: '700', color: Casa.ink, textDecorationLine: 'underline' },
});
