import { DrawerMenuButton } from '@/components/drawer-menu-button';
// A tela mora em components/telas (mesmo padrão de Listas, Pets e Afazeres).
import AjudaScreen from '@/components/telas/ajuda';

export default function AjudaDrawerScreen() {
  return (
    <>
      <DrawerMenuButton />
      <AjudaScreen />
    </>
  );
}
