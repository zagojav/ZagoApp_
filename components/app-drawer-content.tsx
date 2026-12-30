import { useRef, useState } from 'react';
import { View, Text, TouchableOpacity, Pressable, Image, StyleSheet, ActivityIndicator } from 'react-native';
import { DrawerContentScrollView, type DrawerContentComponentProps } from '@react-navigation/drawer';
import { router } from 'expo-router';
import { useActiveProfile } from '@/hooks/useActiveProfile';
import { useFamily } from '@/hooks/useFamily';
import { otimizarFotoCloudinary } from '@/lib/fotoUrl';
import { sairDaSessao } from '@/context/SessaoContext';
import { PERSON_PROFILES } from '@/constants/personProfiles';
import { PROFILE_THEMES } from '@/constants/profileTheme';
import { parLegivel } from '@/utils/contraste';
import { registrarErro } from '@/utils/erros';
import { Radius, Spacing, shadow } from '@/constants/design';

const DRAWER_TEXT_COLOR = '#FFFFFF';

export function AppDrawerContent(props: DrawerContentComponentProps) {
  const { activeProfileId, clearActiveProfile } = useActiveProfile();
  const { members } = useFamily();
  const profile = activeProfileId ? PERSON_PROFILES[activeProfileId] ?? null : null;
  const member = members.find((m) => m.id === activeProfileId);
  const foto = otimizarFotoCloudinary(member?.photoUrl);
  // Contraste AA: o branco sobre o rosa da Emanuella (#E83E8C) dava 3.8:1.
  // Quando o texto não passa sobre `primary`, o fundo vira o `hover` da
  // mesma paleta (e o destaque do item ativo passa a ser uma sombra).
  const cores = profile
    ? parLegivel([profile.colors.primary, profile.colors.hover], [DRAWER_TEXT_COLOR, PROFILE_THEMES[profile.id].text])
    : { fundo: '#6f5947', texto: DRAWER_TEXT_COLOR };
  const bg = cores.fundo;
  const corTexto = cores.texto;
  const hover = profile && bg !== profile.colors.hover ? profile.colors.hover : 'rgba(0,0,0,0.18)';
  const currentRoute = props.state.routeNames[props.state.index];
  const [saindo, setSaindo] = useState(false);
  const saindoRef = useRef(false);

  const handleSair = async () => {
    if (saindoRef.current) return; // trava toque duplo
    saindoRef.current = true;
    setSaindo(true);
    // Limpar o perfil local não pode impedir de sair (antes, se falhasse, o
    // botão parava ali sem fazer nada).
    await clearActiveProfile().catch((e) => registrarErro('[AUTH]', 'limpar-perfil', e));
    // Encerra o login do perfil (o token). Não apaga nenhum dado.
    await sairDaSessao().catch((e) => registrarErro('[AUTH]', 'sair', e));
    router.replace('/(auth)/profile-select');
  };

  const items: { label: string; icon: string; screen: string }[] = [
    { label: 'Página Inicial', icon: '🏠', screen: 'inicio' },
    { label: 'Listas', icon: '📋', screen: 'listas' },
    { label: 'Pets', icon: '🐾', screen: 'pets' },
    { label: 'Afazeres', icon: '✅', screen: 'afazeres' },
    { label: 'Finanças', icon: '💰', screen: 'financas' },
    { label: 'Configurações', icon: '⚙️', screen: 'settings' },
    { label: 'Ajuda', icon: '❓', screen: 'ajuda' },
  ];

  return (
    <View style={[styles.container, { backgroundColor: bg }]}>
      <DrawerContentScrollView {...props} contentContainerStyle={styles.scrollContent} style={{ backgroundColor: bg }}>
        <View style={styles.logoBlock}>
          <Text style={[styles.logoTitle, { color: corTexto }]}>ZagoApp</Text>
          {profile ? (
            <View style={styles.profileRow}>
              <Image
                source={foto ? { uri: foto } : profile.image}
                style={[styles.profileAvatar, { borderColor: profile.colors.accent }]}
              />
              <Text style={[styles.logoSubtitle, { color: corTexto }]} numberOfLines={1}>
                Olá, {profile.name}
              </Text>
            </View>
          ) : null}
        </View>

        <View style={styles.itemsBlock}>
          {items.map((item) => {
            const isActive = currentRoute === item.screen;
            return (
              <Pressable
                key={item.screen}
                style={({ pressed }) => [
                  styles.item,
                  isActive && { backgroundColor: hover },
                  pressed && !isActive && { backgroundColor: hover, opacity: 0.75 },
                ]}
                onPress={() => props.navigation.navigate(item.screen)}
                accessibilityRole="button"
                accessibilityLabel={item.label}
                accessibilityState={{ selected: isActive }}
              >
                {/* Largura fixa no ícone: os rótulos ficam todos na mesma
                    coluna, em vez de dançarem conforme a largura do emoji. */}
                <Text style={styles.itemIcon}>{item.icon}</Text>
                <Text style={[styles.itemText, { color: corTexto }, isActive && styles.itemTextActive]}>{item.label}</Text>
              </Pressable>
            );
          })}
        </View>
      </DrawerContentScrollView>

      <TouchableOpacity
        style={styles.sairBtn}
        onPress={handleSair}
        disabled={saindo}
        activeOpacity={0.85}
        accessibilityRole="button"
        accessibilityLabel="Sair do perfil"
        accessibilityState={{ busy: saindo }}
      >
        {saindo ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <>
            <Text style={styles.sairIcon}>🚪</Text>
            <Text style={styles.sairText}>Sair</Text>
          </>
        )}
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: { paddingTop: 0 },
  logoBlock: {
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.xxl,
    paddingBottom: Spacing.xl,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.14)',
    marginBottom: Spacing.md,
  },
  logoTitle: {
    fontSize: 24,
    fontWeight: '300',
    fontStyle: 'italic',
    color: DRAWER_TEXT_COLOR,
    letterSpacing: 1,
  },
  profileRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm + 2, marginTop: Spacing.md },
  profileAvatar: { width: 32, height: 32, borderRadius: 16, borderWidth: 2 },
  logoSubtitle: { flex: 1, fontSize: 14, color: DRAWER_TEXT_COLOR, fontWeight: '500' },
  itemsBlock: { paddingHorizontal: Spacing.md },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.md + 2,
    borderRadius: Radius.md,
    marginBottom: Spacing.xs,
  },
  itemIcon: { fontSize: 17, lineHeight: 22, width: 28, textAlign: 'center', marginRight: Spacing.sm + 2 },
  // Sem opacidade: branco a 85% sobre as cores médias caía abaixo de AA.
  itemText: { flex: 1, fontSize: 15, color: DRAWER_TEXT_COLOR, fontWeight: '500' },
  itemTextActive: { fontWeight: '700' },
  sairBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    margin: Spacing.lg,
    paddingVertical: Spacing.md + 2,
    minHeight: 48,
    borderRadius: Radius.md,
    backgroundColor: '#C0392B',
    ...shadow(1),
  },
  sairIcon: { fontSize: 15, lineHeight: 18, marginRight: Spacing.sm },
  sairText: { fontSize: 15, color: '#fff', fontWeight: '700' },
});
