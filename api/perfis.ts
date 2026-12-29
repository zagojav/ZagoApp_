// GET /api/perfis
// Lista pública para a tela de seleção (antes do login ninguém lê o banco):
// só nome, foto e se o perfil já tem PIN. Nada de hash, nada de dado privado.
import { bancoAdmin } from './_lib/admin';
import { PERFIS, comTimeout, rota } from './_lib/http';

export default rota('perfis', 'GET', async () => {
  const db = bancoAdmin();
  const docs = await comTimeout(db.getAll(...PERFIS.map((id) => db.collection('users').doc(id))));
  return {
    perfis: docs
      .filter((d) => d.exists)
      .map((d) => ({
        id: d.id,
        nome: (d.get('name') as string | undefined) ?? d.id,
        fotoUrl: (d.get('photoUrl') as string | null | undefined) ?? null,
        pinDefinido: d.get('pinSet') === true,
      })),
  };
});
