import { DrawerMenuButton } from '@/components/drawer-menu-button';
// A tela mora em components/telas: um app/listas.tsx solto colidia com esta
// rota e o build gerava duas páginas para /listas (erro #418 de hidratação).
import ListasScreen from '@/components/telas/listas';

export default function ListasDrawerScreen() {
  return (
    <>
      <DrawerMenuButton />
      <ListasScreen />
    </>
  );
}
