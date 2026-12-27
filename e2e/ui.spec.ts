import { expect, test } from './fixtures';

test('tools and catalogs reflow at 320 pixels', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  for (const route of [
    '/dice/',
    '/dm/initiative/',
    '/dm/encounter/',
    '/dm/loot/',
    '/compendium/spells/',
    '/homebrew/',
    '/legal/',
  ]) {
    await page.goto(route);
    const dimensions = await page
      .locator('main')
      .evaluate((main) => ({ width: main.clientWidth, content: main.scrollWidth }));
    expect(dimensions.content, route).toBeLessThanOrEqual(dimensions.width + 1);
  }
});

for (const locale of ['', '/pl']) {
  test(`dice modes reflow with wider text: ${locale || '/en'}`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await page.goto(`${locale}/dice/`);
    await page.addStyleTag({ content: '.ui-chip { letter-spacing: 1px; }' });
    const labels = locale
      ? ['Normalny', 'Przewaga', 'Utrudnienie']
      : ['Normal', 'Advantage', 'Disadvantage'];
    for (const label of labels) {
      const mode = page.getByRole('button', { name: label, exact: true });
      await mode.click();
      await expect(mode).toHaveAttribute('aria-pressed', 'true');
      await mode.focus();
      await expect(mode).toBeFocused();
    }
    const dimensions = await page
      .locator('main')
      .evaluate((main) => ({ width: main.clientWidth, content: main.scrollWidth }));
    expect(dimensions.content).toBeLessThanOrEqual(dimensions.width + 1);
  });

  for (const route of [
    '/character',
    '/dice',
    '/books',
    '/homebrew',
    '/fumble-homebrew',
    '/data',
    '/dm/initiative',
    '/dm/encounter',
    '/dm/loot',
    '/dm/soundboard',
    '/session-log',
    '/wiki',
    '/legal',
    '/legal/privacy',
    '/legal/connections',
    '/legal/terms',
    '/legal/licenses',
    '/legal/accessibility',
    '/legal/contact',
  ]) {
    test(`shared heading and reflow: ${locale}${route}`, async ({ page }) => {
      await page.goto(`${locale}${route}/`);
      const heading = page.locator('main h1').first();
      await expect(heading).toBeVisible();
      await expect(heading).toHaveCSS('font-size', '30px');
      const dimensions = await page
        .locator('main')
        .evaluate((main) => ({ width: main.clientWidth, content: main.scrollWidth }));
      expect(dimensions.content).toBeLessThanOrEqual(dimensions.width + 1);
    });
  }
}

test('category navigation stays compact and filters contain keyboard focus', async ({
  page,
}) => {
  await page.goto('/compendium/spells/');
  const navigation = page.getByRole('navigation', { name: 'Compendium categories' });
  await expect(
    navigation.getByRole('link', { name: 'Spells', exact: true }),
  ).toHaveAttribute('aria-current', 'page');
  if ((page.viewportSize()?.width ?? 1000) < 768) {
    expect((await navigation.boundingBox())!.height).toBeLessThan(80);
  }
  await page.getByRole('button', { name: /^Filters/ }).click();
  const dialog = page.getByRole('dialog', { name: 'Filters', exact: true });
  await expect(dialog).toBeVisible();
  const search = dialog.getByRole('searchbox');
  await expect(search).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  expect(await dialog.evaluate((node) => node.contains(document.activeElement))).toBe(
    true,
  );
  await page.keyboard.press('Escape');
  await expect(dialog).not.toBeVisible();
  await expect(page.getByRole('button', { name: /^Filters/ })).toBeFocused();
});

test('initiative name remains usable on a narrow screen', async ({ page }) => {
  await page.goto('/dm/initiative/');
  const name = page.getByRole('textbox', { name: 'Name', exact: true });
  await expect(name).toBeVisible();
  expect((await name.boundingBox())!.width).toBeGreaterThan(200);
  await name.fill('A character with a readable name');
  await expect(name).toHaveValue('A character with a readable name');
});

test('failed artwork leaves the detail title and no blank image block', async ({
  page,
}) => {
  await page.route('**/*', async (route) => {
    if (route.request().resourceType() === 'image') await route.abort();
    else await route.continue();
  });
  await page.goto('/compendium/bestiary/aarakocra/');
  const title = page.getByRole('heading', { level: 1, name: 'Aarakocra', exact: true });
  await expect(title).toBeVisible();
  const image = page.locator('img[alt="Aarakocra"]');
  if (await image.count()) await expect(image.first()).not.toBeVisible();
  expect((await title.boundingBox())!.y).toBeLessThan(420);
});

test('reduced motion also disables smooth scrolling', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/dice/');
  await expect(page.locator('html')).toHaveCSS('scroll-behavior', 'auto');
});

test('class progression and table cards fit a phone screen', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 664 });
  await page.goto('/compendium/classes/wizard/');
  const progression = page.getByRole('region', { name: 'Progression' });
  await expect(progression.getByRole('listitem').first()).toContainText('Level 1');
  const dimensions = await progression.evaluate((region) => ({
    width: region.clientWidth,
    content: region.scrollWidth,
  }));
  expect(dimensions.content).toBeLessThanOrEqual(dimensions.width + 1);

  await page.goto('/session-zero/');
  await page.getByRole('button', { name: 'Table cards' }).click();
  const dialog = page.getByRole('dialog', { name: 'Table cards' });
  for (const card of [/^X-Card/, /^Rewind/, /^Pause/, /^Fast forward/])
    await expect(dialog.getByRole('button', { name: card })).toBeInViewport({ ratio: 1 });
});

test('back closes a dialog on a page opened directly', async ({ page }) => {
  await page.goto('/plans/');
  await page.getByRole('button', { name: 'New plan' }).first().click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.evaluate(() => window.history.back());
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(page).toHaveURL(/\/plans\/?$/);
});

test('a tablet keeps the narrow rail and shows one compendium pane', async ({ page }) => {
  await page.setViewportSize({ width: 820, height: 1000 });
  await page.goto('/compendium/species/dwarf/');
  await expect(page.locator('article').first()).toBeVisible();
  await expect(page.locator('main').getByRole('searchbox')).toBeHidden();
  await page.getByRole('button', { name: 'Expand sidebar' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();
});
