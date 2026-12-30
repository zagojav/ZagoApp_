import { test, expect } from '@playwright/test';
import { capturarErrosDeConsole } from '../helpers';
import { PIN_DE_TESTE } from '../seed';

/**
 * Caminho feliz do login (Fase 1, primeiro fio-terra): escolher o perfil,
 * digitar o PIN certo e cair na Home com o painel Hoje. Prova que o
 * servidor /api local (contra o emulador) e o app conversam de ponta a
 * ponta antes de ampliar a cobertura pros outros perfis e telas.
 */
test('Guilherme entra com o PIN e vê a Home', async ({ page }) => {
  const erros = capturarErrosDeConsole(page);

  await page.goto('/profile-select');
  await expect(page.getByRole('button', { name: 'Entrar como Guilherme' })).toBeVisible();
  await page.getByRole('button', { name: 'Entrar como Guilherme' }).click();

  await expect(page).toHaveURL(/pin-entry/);
  for (const digito of PIN_DE_TESTE) {
    await page.getByRole('button', { name: digito, exact: true }).click();
  }

  await expect(page.locator('[aria-label="Painel Hoje"]')).toBeVisible({ timeout: 10_000 });
  expect(erros, `console/erros inesperados: ${erros.join('\n')}`).toEqual([]);
});

test('PIN errado mostra erro e não entra', async ({ page }) => {
  await page.goto('/profile-select');
  await page.getByRole('button', { name: 'Entrar como Guilherme' }).click();
  await expect(page).toHaveURL(/pin-entry/);
  for (const digito of '0000') {
    await page.getByRole('button', { name: digito, exact: true }).click();
  }
  await expect(page.getByText('PIN incorreto', { exact: false })).toBeVisible({ timeout: 10_000 });
  await expect(page).toHaveURL(/pin-entry/);
});
