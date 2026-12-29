import { Drawer } from 'expo-router/drawer';
import { AppDrawerContent } from '@/components/app-drawer-content';
import { BuscaGlobalHost } from '@/components/busca/BuscaGlobalHost';

// As telas ficam sempre registradas aqui: o Drawer do expo-router
// (withLayoutContext) não aceita filhos condicionais, nem `null` no meio.
//
// Configurações é para TODOS os perfis (cada um troca o próprio PIN). O
// comentário antigo dizia que era só do Guilherme, com o menu escondendo o
// item e a tela redirecionando os outros; nenhuma das duas coisas existia
// mais no código, e o comportamento certo é o atual (aparece para todos).
export default function HomeLayout() {
  return (
    <>
    <Drawer
      screenOptions={{ headerShown: false }}
      drawerContent={(props) => <AppDrawerContent {...props} />}
    >
      <Drawer.Screen name="inicio" options={{ drawerLabel: 'Página Inicial' }} />
      <Drawer.Screen name="listas" options={{ drawerLabel: 'Listas' }} />
      <Drawer.Screen name="pets" options={{ drawerLabel: 'Pets' }} />
      <Drawer.Screen name="afazeres" options={{ drawerLabel: 'Afazeres' }} />
      <Drawer.Screen name="financas" options={{ drawerLabel: 'Finanças' }} />
      <Drawer.Screen name="settings" options={{ drawerLabel: 'Configurações' }} />
      <Drawer.Screen name="ajuda" options={{ drawerLabel: 'Ajuda' }} />
      <Drawer.Screen name="comecar" options={{ drawerLabel: 'Começar aqui' }} />
    </Drawer>
    <BuscaGlobalHost />
    </>
  );
}
