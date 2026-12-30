const { test, expect } = require('@playwright/test');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');

test.use({
  baseURL: 'http://127.0.0.1:29814',
  launchOptions: { executablePath: process.env.CHROMIUM_BIN },
});

const shelf = '/study?tab=materials';
const book = resolve('samples/study-materials/introduction-to-networking.epub');
const note = resolve('samples/study-materials/gate-cs-subnetting.md');
const reviewer = 'review@example.org';

async function signIn(page, register = false) {
  await page.goto(register ? '/register' : shelf);
  if (register) await page.locator('[name=name]').fill('Library student');
  await page.locator('[name=email]').fill(register ? 'library-' + Date.now() + '@example.org' : reviewer);
  await page.locator('[name=password]').fill('local-browser-test');
  await page.getByRole('button', { name: register ? 'Create account' : 'Sign in' }).click();
  if (register) {
    await expect(page.locator('h1')).toContainText('Welcome');
    await page.goto(shelf);
  }
  await expect(page.getByRole('heading', { name: 'My library' })).toBeVisible();
}

async function shot(page, name) {
  if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + '/' + name + '.png' });
}

test('local EPUB and Markdown imports, reading progress, download and removal', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await signIn(page, true);
  const requests = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || !request.url().startsWith('http://127.0.0.1:29814/'))
      requests.push(request.url());
  });
  await shot(page, 'empty');
  const picker = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Add material' }).click();
  await (await picker).setFiles([book, note]);
  await expect(page.getByRole('status')).toHaveText('Added 2 items.');
  const readBook = page.getByRole('link', { name: 'Read Introduction to Networking' });
  const readNote = page.getByRole('link', { name: /Read IPv4/ });
  await expect(readBook).toContainText('Charles Severance');
  await expect(readNote).toContainText('0 of 3 complete');
  await shot(page, 'shelf');
  await page.getByLabel('Study files').setInputFiles({
    name: 'another.epub',
    mimeType: 'application/epub+zip',
    buffer: readFileSync(book),
  });
  await expect(page.getByRole('alert')).toContainText('Already in your library');
  await page.reload();
  await page.getByLabel('Search library').fill('severance');
  await expect(readNote).toHaveCount(0);
  await readBook.click();
  const article = page.locator('.material-text');
  await expect(article.locator('img')).toHaveJSProperty('complete', true);
  expect(await article.locator('img').evaluate((img) => img.naturalWidth)).toBeGreaterThan(100);
  const toc = page.getByLabel('Contents', { exact: true });
  await toc.selectOption('3');
  await expect(article).toContainText('Network Architecture');
  await expect(article.locator('img').first()).toHaveJSProperty('complete', true);
  expect(
    await article
      .locator('img')
      .first()
      .evaluate((img) => img.naturalWidth)
  ).toBeGreaterThan(0);
  await page.getByRole('button', { name: 'Mark complete' }).click();
  await page.getByRole('link', { name: 'My library' }).click();
  await expect(readBook).toContainText('1 of 13 complete');
  await readBook.click();
  await expect(toc).toHaveValue('3');
  await page.getByLabel('Next section').click();
  await expect(article).toContainText('Link Layer');
  await page.getByLabel('Previous section').click();
  await expect(article).toContainText('Network Architecture');
  await page.goBack();
  await page.getByLabel('Filter library').selectOption('md');
  await expect(readBook).toHaveCount(0);
  await page.setViewportSize({ width: 375, height: 812 });
  await readNote.click();
  await expect(article.locator('table')).toBeVisible();
  await expect(article.locator('.katex').first()).toBeVisible();
  await shot(page, 'mobile-reader');
  await article.getByRole('link', { name: 'worked solution' }).click();
  await expect(article.locator('pre')).toContainText('Bitwise AND');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  await page.reload();
  await expect(toc).toHaveValue('1');
  await page.getByRole('link', { name: 'My library' }).click();
  await expect(readNote).toBeVisible();
  await shot(page, 'mobile-shelf');
  await page.getByRole('button', { name: /Manage IPv4/ }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Title').fill('Routing');
  await dialog.getByLabel('Subject').fill('Networks');
  await dialog.getByText('Save').click();
  await page.getByRole('button', { name: 'Manage Routing' }).click();
  const download = page.waitForEvent('download');
  await dialog.getByText('Download original').click();
  expect(readFileSync(await (await download).path())).toEqual(readFileSync(note));
  await dialog.getByText('Remove', { exact: true }).click();
  await dialog.getByText('Remove from library').click();
  await expect(dialog).toHaveCount(0);
  await page.reload();
  await expect(readBook).toBeVisible();
  await expect(page.getByRole('link', { name: 'Read Routing' })).toHaveCount(0);
  expect(requests).toEqual([]);
  expect(errors).toEqual([]);
});

test('libraries are scoped to the signed-in account, including identical files', async ({ page }) => {
  await signIn(page);
  await page.getByLabel('Study files').setInputFiles(note);
  const readNote = page.getByRole('link', { name: /Read IPv4/ });
  await readNote.click();
  await page.getByRole('button', { name: 'Mark complete' }).click();
  await page.getByRole('link', { name: 'My library' }).click();
  await expect(readNote).toContainText('1 of 3 complete');
  await page.goto('/profile');
  await page.getByRole('button', { name: 'Sign out' }).click();
  await signIn(page, true);
  await expect(readNote).toHaveCount(0);
  await page.getByLabel('Study files').setInputFiles(note);
  await expect(readNote).toContainText('0 of 3 complete');
  await page.goto('/profile');
  await page.getByText('Account, recovery and data').click();
  await page.getByLabel('Current password').fill('local-browser-test');
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Delete account' }).click();
  await expect(page).toHaveURL(/login/);
  const counts = await page.evaluate(async () => {
    const request = indexedDB.open('gatego-materials');
    const db = await new Promise((resolve) => {
      request.onsuccess = () => resolve(request.result);
    });
    return Promise.all(
      ['files', 'books'].map(
        (store) =>
          new Promise((resolve) => {
            const count = db.transaction(store).objectStore(store).count();
            count.onsuccess = () => resolve(count.result);
          })
      )
    );
  });
  expect(counts).toEqual([1, 1]);
  await signIn(page);
  await expect(readNote).toContainText('1 of 3 complete');
});

test('drop accepts mixed batches, reports bad files and blocks active Markdown', async ({ page }) => {
  await signIn(page, true);
  const outbound = [];
  await page.route('https://example.org/**', (route) => {
    outbound.push(route.request().url());
    route.abort();
  });
  const files = await page.evaluateHandle(() => {
    const data = new DataTransfer();
    for (const file of [
      new File(['bad'], 'bad.epub'),
      new File(['pdf'], 'file.pdf'),
      new File(['  '], 'empty.md'),
      new File([new Uint8Array([255])], 'binary.md'),
      new File([new Uint8Array(8 * 1024 * 1024 + 1)], 'big.md'),
      new File(
        [
          '# Safe\n\n![test](https://example.org/track)\n\n<script>alert(1)</script>\n\n[bad](javascript:alert(1))\n\n```\n## code\n```',
        ],
        'safe.MD'
      ),
    ])
      data.items.add(file);
    return data;
  });
  await page.locator('.material-drop').dispatchEvent('drop', { dataTransfer: files });
  const report = page.getByRole('alert');
  for (const filename of ['bad.epub', 'file.pdf', 'empty.md', 'binary.md', 'big.md'])
    await expect(report).toContainText(filename);
  await expect(page.getByRole('link', { name: 'Read Safe' })).toContainText('0 of 1 complete');
  await page.getByRole('link', { name: 'Read Safe' }).click();
  await expect(page.locator('.material-text pre')).toContainText('## code');
  await expect(page.locator('.material-text :is(img, script, a)')).toHaveCount(0);
  expect(outbound).toEqual([]);
});

test('EPUB 3 chapters use local links and exclude scripts and remote assets', async ({ page }) => {
  const { createRequire } = require('node:module');
  const { zipSync, strToU8 } = createRequire(resolve('web/package.json'))('fflate');
  const chapter = (body) =>
    strToU8('<html xmlns="http://www.w3.org/1999/xhtml"><body>' + body + '</body></html>');
  const payload = zipSync({
    mimetype: strToU8('application/epub+zip'),
    'META-INF/container.xml': strToU8(
      '<container><rootfiles><rootfile full-path="OPS/book.opf"/></rootfiles></container>'
    ),
    'OPS/book.opf': strToU8(`<package version="3.0">
      <metadata><title>Local book</title></metadata>
      <manifest><item id="one" href="one.xhtml"/><item id="two" href="two.xhtml"/>
      <item id="nav" properties="nav" href="nav.xhtml"/></manifest>
      <spine><itemref idref="one"/><itemref idref="two"/></spine>
    </package>`),
    'OPS/nav.xhtml': chapter('<nav><a href="two.xhtml">Subnet practice</a></nav>'),
    'OPS/one.xhtml': chapter(`<script>window.injected = 1</script>
      <img src="https://example.org/tracker" onerror="window.injected=1"/>
      <iframe src="https://example.org/track"/><a href="javascript:alert(1)">Bad</a>
      <a onclick="window.injected=1" href="./two.xhtml#subnets">Next chapter</a>`),
    'OPS/two.xhtml': chapter('<h1 id="subnets">Subnet masks</h1>'),
  });
  await signIn(page, true);
  const outbound = [];
  await page.route('https://example.org/**', (route) => {
    outbound.push(route.request().url());
    route.abort();
  });
  await page.getByLabel('Study files').setInputFiles({
    name: 'local.epub',
    mimeType: 'application/epub+zip',
    buffer: Buffer.from(payload),
  });
  await page.getByRole('link', { name: 'Read Local book' }).click();
  await expect(page.locator('.material-text a')).toHaveCount(1);
  await expect(page.locator('.material-text :is(script, img, iframe)')).toHaveCount(0);
  await page.getByRole('link', { name: 'Next chapter' }).click();
  await expect(page.locator('.material-text h1')).toHaveText('Subnet masks');
  await expect(page.getByLabel('Contents', { exact: true })).toContainText('Subnet practice');
  expect(await page.evaluate(() => window.injected)).toBeUndefined();
  expect(outbound).toEqual([]);
});

test('unavailable local storage gives a recoverable library error', async ({ page }) => {
  await signIn(page, true);
  await page.evaluate(() => {
    window.savedIndexedDB = window.indexedDB;
  });
  await page.evaluate(() =>
    Object.defineProperty(window, 'indexedDB', { value: undefined, configurable: true })
  );
  await page.getByRole('link', { name: 'Materials', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Allow site storage');
  await page.evaluate(() => {
    Object.defineProperty(window, 'indexedDB', { value: window.savedIndexedDB, configurable: true });
  });
  await page.getByRole('link', { name: 'Retry' }).click();
  await expect(page.getByRole('button', { name: 'Add material' })).toBeVisible();
});
