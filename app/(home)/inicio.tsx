import { View, ActivityIndicator, StyleSheet } from 'react-native';
import { Redirect } from 'expo-router';
import { useActiveProfile } from '@/hooks/useActiveProfile';
import { DrawerMenuButton } from '@/components/drawer-menu-button';
import { ProfileAvatarButton } from '@/components/profile-avatar-button';
import { TelaPessoal } from '@/components/telas/tela-pessoal';
import { BotaoBusca } from '@/components/busca/BotaoBusca';
import { OrientacaoDaHome } from '@/components/ajuda/OrientacaoDaHome';
import { Casa } from '@/constants/design';
import { PERSON_ORDER } from '@/constants/personProfiles';

export default function HomeIndexScreen() {
  const { activeProfileId, loading } = useActiveProfile();

  if (loading) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator size="large" color={Casa.ink} accessibilityLabel="Carregando" />
      </View>
    );
  }

  // Valor salvo no aparelho que não é um perfil conhecido (ex: de uma versão
  // antiga) quebrava a tela ao buscar a paleta: volta para a seleção.
  if (!activeProfileId || !PERSON_ORDER.includes(activeProfileId)) {
    return <Redirect href="/(auth)/profile-select" />;
  }

  return (
    <>
      <DrawerMenuButton />
      <ProfileAvatarButton profileId={activeProfileId} />
      <BotaoBusca />
      <OrientacaoDaHome key={`orientacao-${activeProfileId}`} personId={activeProfileId} />
      {/* key: trocar de perfil remonta a tela do zero (estado de modal,
          formulário e listeners não passam de uma pessoa para outra). */}
      <TelaPessoal key={activeProfileId} personId={activeProfileId} />
    </>
  );
}

const styles = StyleSheet.create({
  loading: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: Casa.page },
});
