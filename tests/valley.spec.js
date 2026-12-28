const { test, expect } = require('@playwright/test');

test.use({
  baseURL: 'http://127.0.0.1:29814',
  launchOptions: { executablePath: process.env.CHROMIUM_BIN },
});

test('the desk remembers paused motion and keeps nature sounds opt-in', async ({ page }) => {
  const button = (name) => page.getByRole('button', { name });
  const track = page.locator('audio');
  await page.goto('/');
  await expect(track).toHaveJSProperty('paused', true);
  await button('Nature sounds').click();
  await expect.poll(() => track.evaluate((audio) => audio.currentTime)).toBeGreaterThan(0);
  await button('Nature sounds').click();
  await expect(track).toHaveJSProperty('paused', true);

  await button('Pause animation').click();
  await page.getByRole('link', { name: 'Sign in', exact: true }).click();
  await expect(button('Play animation')).toBeVisible();
  await expect(page.locator('.steam path').first()).toHaveCSS('animation-play-state', 'paused');
  await button('Play animation').click();
  await expect(page.locator('.steam path').first()).toHaveCSS('animation-play-state', 'running');
  await button('Pet the cat').click();
  await expect(button('Pet the cat').locator('svg')).toBeVisible();
});

test('small screens and reduced motion work throughout account setup', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const path of ['/', '/register', '/login', '/recover']) {
    await page.goto(path);
    await expect(page.getByRole('button', { name: 'Play animation' })).toBeVisible();
    expect(await page.evaluate(() => document.body.scrollWidth)).toBeLessThanOrEqual(360);
    if (path !== '/') {
      const password = page.locator('[name=password]');
      await page.getByRole('button', { name: 'Show password' }).click();
      await expect(password).toHaveAttribute('type', 'text');
      await page.getByRole('button', { name: 'Hide password' }).click();
      await expect(password).toHaveAttribute('type', 'password');
    }
  }
});

test('switching account forms clears the revealed password', async ({ page }) => {
  await page.goto('/login');
  const password = page.locator('[name=password]');
  await password.fill('only-for-this-test');
  await page.getByRole('button', { name: 'Show password' }).click();
  await page.getByRole('link', { name: 'Create an account' }).click();
  await expect(password).toHaveAttribute('type', 'password');
  await expect(password).toHaveValue('');
});
