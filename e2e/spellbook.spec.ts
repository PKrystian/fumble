import { test, expect } from './fixtures';
import { SPELLBOOKS_KEY, type SpellbookData } from '../src/features/spellbook/model';
import type { Page } from '@playwright/test';

async function stored(page: Page): Promise<SpellbookData> {
  return page.evaluate(
    (key) => JSON.parse(localStorage.getItem(key)!).state,
    SPELLBOOKS_KEY,
  );
}

test('spellbooks track spells from the class list and spell slots', async ({ page }) => {
  await page.goto('/spellbooks/');
  await page.getByRole('button', { name: 'New spellbook', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'New spellbook' });
  await expect(
    dialog.getByRole('option', { name: 'Wizard', exact: true }),
  ).toBeAttached();
  await dialog.getByRole('textbox', { name: 'Name', exact: true }).fill('Mira');
  await dialog
    .getByRole('combobox', { name: 'Class', exact: true })
    .selectOption('wizard');
  await dialog.getByRole('textbox', { name: 'Class level', exact: true }).fill('5');
  await dialog.getByRole('textbox', { name: 'Spellcasting ability modifier' }).fill('4');
  await dialog.getByRole('button', { name: 'Create spellbook', exact: true }).click();

  await expect(page).toHaveURL(/\/spellbooks\/[^/]+\/?$/);
  await expect(page.getByRole('heading', { name: 'Mira', exact: true })).toBeVisible();
  await expect(page.getByText('Save DC', { exact: true }).locator('..')).toContainText(
    '15',
  );

  await page.getByRole('tab', { name: 'Class spell list', exact: true }).click();
  const search = page.getByRole('searchbox', { name: 'Search the class spell list' });
  await search.fill('fireball');
  await page
    .getByRole('button', { name: 'Add Fireball to the spellbook', exact: true })
    .click();
  await search.fill('magic missile');
  await page
    .getByRole('button', { name: 'Add Magic Missile to the spellbook', exact: true })
    .click();

  await page.getByRole('tab', { name: 'Spellbook', exact: true }).click();
  await page.getByRole('button', { name: 'Prepared: Fireball', exact: true }).click();
  await page.getByRole('button', { name: 'Spend a level 3 slot', exact: true }).click();
  let data = await stored(page);
  expect(data.books[0]!.spells).toEqual([
    { id: 'fireball', name: 'Fireball', level: 3, prepared: true, classId: 'wizard' },
    {
      id: 'magic-missile',
      name: 'Magic Missile',
      level: 1,
      prepared: false,
      classId: 'wizard',
    },
  ]);
  expect(data.books[0]!.slotsUsed[2]).toBe(1);
  await page.getByRole('button', { name: 'Long rest', exact: true }).click();
  data = await stored(page);
  expect(data.books[0]!.slotsUsed).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 0]);

  await page.goto('/pl/spellbooks/');
  await expect(
    page.getByRole('heading', { name: 'Księgi zaklęć', exact: true }),
  ).toBeVisible();
  await expect(page.getByText('Czarodziej 5 - D&D 2024 (5.5e)')).toBeVisible();
});
