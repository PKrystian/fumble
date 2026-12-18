import { expect, test } from './fixtures';

test('cropped artwork is kept outside the 5 MB storage and survives a reload', async ({
  page,
}) => {
  await page.goto('/homebrew/');
  await page.getByRole('button', { name: 'New entry' }).click();
  const editor = page.getByRole('dialog', { name: 'New entry' });
  await editor.getByRole('textbox', { name: 'Name', exact: true }).fill('Painted entry');
  const buffer = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 480;
    canvas.height = 640;
    const context = canvas.getContext('2d')!;
    for (let x = 0; x < 480; x += 8)
      for (let y = 0; y < 640; y += 8) {
        context.fillStyle = `rgb(${x % 255}, ${y % 255}, ${(x * y) % 255})`;
        context.fillRect(x, y, 8, 8);
      }
    return canvas.toDataURL('image/png').split(',')[1]!;
  });
  await editor.locator('input[accept="image/*"]').setInputFiles({
    name: 'painted.png',
    mimeType: 'image/png',
    buffer: Buffer.from(buffer, 'base64'),
  });
  await page
    .getByRole('dialog', { name: 'Adjust artwork' })
    .getByRole('button', { name: 'Save', exact: true })
    .click();
  await editor.getByRole('button', { name: 'Create entry' }).click();
  await expect(editor).toHaveCount(0);

  const stored = await page.evaluate(() => localStorage.getItem('fumble-homebrew') ?? '');
  expect(stored).toMatch(/"fumble-image:[a-f0-9]{24}"/);
  expect(stored).not.toContain('data:image/');

  await page.reload();
  await page.getByRole('link', { name: 'Painted entry' }).click();
  const artwork = page.locator('img[src^="data:image/"]').first();
  await expect(artwork).toBeVisible();

  const data = (await artwork.getAttribute('src'))!;
  await page.evaluate(
    ({ text, image }) =>
      localStorage.setItem(
        'fumble-homebrew',
        text.replace(/"fumble-image:[a-f0-9]{24}"/, JSON.stringify(image)),
      ),
    { text: stored, image: data },
  );
  await page.reload();
  await expect(artwork).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem('fumble-homebrew') ?? ''))
    .not.toContain('data:image/');

  await page.goto('/data/');
  await expect(page.getByText('Images', { exact: true })).toBeVisible();
  await expect(page.getByText(/^about [\d.]+ MB$/)).toBeVisible();
});
