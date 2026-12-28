const { test, expect } = require('@playwright/test');

test.use({
  baseURL: 'http://127.0.0.1:29814',
  launchOptions: { executablePath: process.env.CHROMIUM_BIN },
});
test.setTimeout(45000);

async function screenshot(page, name) {
  if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + '/' + name + '.jpg' });
}

test('login survives closing the tab and sign-out applies across tabs', async ({ page, context }) => {
  await page.goto('/profile');
  await page.locator('[name=email]').fill('review@example.org');
  await page.locator('[name=password]').fill('local-browser-test');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByText('review@example.org')).toBeVisible();
  await page.close();

  const reopened = await context.newPage();
  await reopened.goto('/profile');
  await expect(reopened.getByText('review@example.org')).toBeVisible();

  const other = await context.newPage();
  await other.goto('/profile');
  await other.getByRole('button', { name: 'Sign out' }).click();
  await expect(reopened).toHaveURL('/login');
  await reopened.goto('/profile');
  await expect(reopened).toHaveURL('/login');
});

test('guest lab, learner journey, real answer persistence and mobile practice', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => {
    errors.push(e.message);
    console.error(e.message);
  });
  page.on('response', (r) => {
    if (r.status() >= 400) console.log(r.url(), r.status());
  });
  const btn = (name) => page.getByRole('button', { name, exact: true });
  const goto = async (path) => {
    await page.goto(path);
    await page.waitForLoadState('networkidle');
  };
  await goto('/');
  await screenshot(page, 'landing');
  await page.getByPlaceholder('Your prediction').fill('6.67');
  await btn('Check prediction').click();
  await page.getByPlaceholder('Your prediction').fill('7');
  await btn('Check prediction').click();
  await expect(page.getByText('Compare your calculation')).toBeVisible();
  await expect(page.getByText(/Your number fits Average start times/)).toBeVisible();
  await page.getByLabel(/How did you calculate/).selectOption('start');
  await page.locator('[name=wait]').fill('0');
  await btn('Check this step').click();
  await expect(page.getByText(/Step corrected with help/)).toBeVisible();
  await page.getByText('How the case was chosen').click();
  await expect(page.getByText(/Separated 3 of 3/)).toBeVisible();
  await page.getByText('Verify the simulator').click();
  await btn('Compare 15,625 schedules').click();
  await expect(page.getByText(/15,625 of 15,625/)).toBeVisible();
  await page.getByText('Save my progress').click();
  await page.locator('[name=name]').fill('Test student');
  await page.locator('[name=email]').fill('learner-' + Date.now() + '@example.org');
  await page.locator('[name=password]').fill('study-test-only');
  await btn('Create account').click();
  await expect(page.locator('h1')).toContainText('Welcome');
  await expect(page.getByText(/You used “Average start times”/)).toBeVisible();
  await screenshot(page, 'today');
  await goto('/analytics');
  await expect(page.getByText(/1 of 2 unseen first tries correct · 1 assisted/)).toBeVisible();
  await goto('/mock');
  await btn('Select all').click();
  await page.locator('summary').first().click();
  await page.locator('input[value=MSQ]').check();
  await expect(btn('Start 4 questions')).toBeEnabled();
  await screenshot(page, 'mock');
  await btn('Start 4 questions').click();
  await expect(page.getByText(/^Saved ·/)).toBeVisible();
  await page.context().setOffline(true);
  await page.locator('.choice-hit').first().click();
  await expect(page.getByText(/^Unsaved ·/)).toBeVisible();
  await page.context().setOffline(false);
  await expect(page.getByText(/^Saved ·/)).toBeVisible();
  await btn('Save & exit').click();
  await page.locator('.resume').click();
  await expect(page.locator('.choice-hit').first()).toHaveAttribute('aria-pressed', 'true');
  await btn('Q1 / 4').click();
  await expect(page.locator('.palette')).toBeHidden();
  await btn('Next').click();
  await expect(page.locator('.palette')).toBeHidden();
  await btn('Q2 / 4').click();
  await expect(page.locator('.palette')).toBeVisible();
  await expect(page.getByText(/^Saved ·/)).toBeVisible();
  await page.reload();
  await expect(btn('Q2 / 4')).toBeVisible();
  await screenshot(page, 'run');
  await btn('Submit').click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  expect(await dialog.evaluate((d) => d.contains(document.activeElement))).toBe(true);
  await page.keyboard.press('Escape');
  await btn('Submit').click();
  await dialog.getByText('Submit', { exact: true }).click();
  await expect(page.locator('h1')).toHaveText('Test result');
  await expect(page.getByText('Retry skipped')).toBeVisible();
  await screenshot(page, 'result');
  await page.locator('.time-bars button').first().click();
  await expect(page.locator('.review-list details').first()).toHaveAttribute('open', '');
  await page.getByText(/Attempt replay/).click();
  await btn('Next event').click();
  await expect(page.getByText(/marks from this edit/)).toBeVisible();
  await page.setViewportSize({ width: 360, height: 800 });
  await goto('/practice');
  await screenshot(page, 'practice');
  const first = page.locator('.practice-result').first();
  expect((await first.boundingBox()).y).toBeLessThan(700);
  await first.click();
  await btn('Show a hint').click();
  await page.locator('.practice-choice').first().click();
  await btn('Check Answer').click();
  await expect(page.locator('.practice-feedback')).toContainText('Correct answer');
  await btn('Save for later').click();
  await expect(btn('Remove bookmark')).toBeVisible();
  await goto('/practice?status=SAVED');
  await expect(page.locator('.practice-result')).toHaveCount(1);
  for (const path of [
    '/',
    '/lab',
    '/lab?mode=db',
    '/lab?mode=cache',
    '/lab?mode=algo',
    '/lab?mode=network',
    '/analytics',
    '/mock',
    '/profile',
  ]) {
    await goto(path);
    await screenshot(page, 'mobile' + path.replace(/\W/g, ''));
    expect(await page.evaluate(() => document.body.scrollWidth), path).toBeLessThanOrEqual(360);
  }
  expect(errors).toEqual([]);
});

test('reviewer verifies the simulated import before approval', async ({ page }) => {
  await page.goto('/admin');
  await page.locator('[name=email]').fill('review@example.org');
  await page.locator('[name=password]').fill('local-browser-test');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.getByRole('button', { name: 'Review', exact: true }).click();
  await screenshot(page, 'admin');
  await page.locator('[name=explanation]').fill('Waits are 0, 8 and 12. The average is 20/3.');
  await page.locator('[name=reviewNote]').fill('Checked waits and choices on the simulated item.');
  await page.getByRole('button', { name: 'Mark reviewed' }).click();
  await expect(page.getByText('Question marked ready for bulk publishing')).toBeVisible();
});

test('public samples and compact numerical exam on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const btn = (name) => page.getByRole('button', { name, exact: true });
  await page.goto('/');
  await screenshot(page, 'phone');
  await page.getByText('Browse questions').click();
  await page.getByText(/Operating Systems · CPU Scheduling/).click();
  await page.getByRole('textbox', { name: 'Numerical answer' }).fill('7');
  await btn('Check Answer').click();
  await expect(page.locator('.practice-feedback')).toContainText('Divide 28');
  await page.goto('/register');
  await page.locator('[name=name]').fill('Phone user');
  await page.locator('[name=email]').fill('phone@example.org');
  await page.locator('[name=password]').fill('phone-test-only');
  await btn('Create account').click();
  await expect(page.locator('h1')).toContainText('Welcome');
  await page.goto('/mock');
  await btn('Select all').click();
  await page.locator('#count').fill('1');
  await page.locator('#duration').selectOption('custom');
  await page.getByLabel(/Custom duration/).fill('1');
  await page.locator('summary').first().click();
  await page.locator('input[value=NAT]').check();
  await btn('Start 1 question').click();
  const nat = page.getByLabel('Numerical answer');
  await nat.fill('-');
  await expect(page.getByText(/Incomplete number/)).toBeVisible();
  await page.reload();
  await expect(nat).toHaveValue('-');
  await expect(page.getByText(/Time is running low/)).toHaveCount(0);
  // Lose the HTTP acknowledgment after MongoDB accepted the first number.
  let drop = true;
  await page.route('**/api/v1/tests/*', async (route) => {
    if (!drop || route.request().method() !== 'PATCH') return route.continue();
    drop = false;
    await route.fetch();
    return route.abort();
  });
  await nat.fill('-0.4');
  await expect(page.getByText(/^Unsaved ·/)).toBeVisible();
  await nat.fill('-0.5');
  await expect(page.getByText(/^Saved ·/)).toBeVisible();
  await btn('Calculator').click();
  for (const key of ['8', '÷', '4', '=']) await btn(key).click();
  await expect(page.locator('output')).toHaveText('2');
  await page.keyboard.press('Escape');
  await btn('Mark for review').click();
  await btn('Q1 / 1').click();
  await expect(page.getByRole('button', { name: /Question 1, answered, flagged/ })).toBeVisible();
  await screenshot(page, 'phonerun');
  expect(
    await page
      .locator('.dot.current')
      .evaluate((el) => getComputedStyle(el).color !== getComputedStyle(el).backgroundColor)
  ).toBe(true);
  expect(await page.evaluate(() => document.body.scrollWidth)).toBeLessThanOrEqual(360);
  await page.reload();
  await expect(nat).toHaveValue('-0.5');
});

test('study desk search, theme and interactive lab diagrams', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Arrival', exact: true }).click();
  await expect(page.locator('.plot-row b')).toHaveText(['0 ms', '0 ms', '0 ms']);
  await page.getByRole('button', { name: 'Switch to dark theme' }).click();
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.getByRole('heading', { name: 'GATE CS study desk' }).waitFor();
  await page.keyboard.press('/');
  await page.getByRole('searchbox').fill('recursion');
  await page.keyboard.press('Enter');
  await expect(page.locator('.diagram circle')).toHaveCount(7);
  await page.getByRole('combobox', { name: 'Branches per call' }).selectOption('3');
  await expect(page.locator('.diagram circle')).toHaveCount(13);
  await page.getByRole('link', { name: 'Networks' }).click();
  await page.getByLabel('Arrival at C in ms').fill('13');
  await page.getByRole('button', { name: 'Check prediction' }).click();
  await expect(page.locator('.packet-chart span')).toHaveCount(8);
  await page.getByRole('link', { name: 'Transactions' }).click();
  await page.getByRole('button', { name: 'Serializable' }).click();
  await expect(page.locator('.precedence')).toContainText('→ X');
  await page.getByRole('link', { name: 'Page replacement' }).click();
  await page.getByRole('button', { name: 'Different victims' }).click();
  await expect(page.locator('.insight')).toContainText('reference 5');
});

test('daily activity, subject coverage and mock presets', async ({ page }) => {
  await page.goto('/register');
  await page.locator('[name=name]').fill('Study user');
  await page.locator('[name=email]').fill('study-' + Date.now() + '@example.org');
  await page.locator('[name=password]').fill('study-test-only');
  await page.getByRole('button', { name: 'Create account' }).click();
  await page.getByRole('link', { name: 'Open scheduling lab' }).click();
  await page.getByPlaceholder('Your prediction').fill('6.67');
  await page.getByRole('button', { name: 'Check prediction' }).click();
  await expect(page.getByText(/Step 2 of 2/)).toBeVisible();
  await page.getByRole('link', { name: 'Profile and history' }).click();
  const calendar = page.getByRole('radiogroup', { name: 'Study day' });
  await expect(calendar.getByRole('radio')).toHaveCount(28);
  await expect(page.locator('.day-detail')).toContainText('1 prediction');
  await calendar.getByRole('radio').last().press('ArrowLeft');
  await expect(page.locator('.day-detail')).toContainText('No activity recorded');
  await calendar.getByRole('radio').last().click();
  await expect(page.locator('.day-detail')).toContainText('1 prediction');
  await page.getByRole('link', { name: 'View full progress', exact: true }).click();
  await expect(page.locator('.activity .bar-legend')).toContainText('1 scheduling prediction');
  await page.getByRole('button', { name: '28 days' }).click();
  await expect(page.locator('.activity-plot button')).toHaveCount(28);
  await page.locator('.activity-plot button').nth(1).click();
  await expect(page.locator('.activity .bar-legend')).toContainText('0 scheduling predictions');
  await page.getByRole('button', { name: 'Accuracy' }).click();
  await expect(page.locator('.subject-chart')).toContainText('including retries');
  await page.getByRole('link', { name: 'Mocks' }).click();
  await page.getByRole('button', { name: '10 questions · 30 min' }).click();
  await expect(page.getByRole('button', { name: 'Start 10 questions' })).toBeEnabled();
  await expect(page.locator('.pace')).toContainText('3 min per question');
});
test('weekly plan, checked pair, local notebook, generated sprint and mistake review', async ({ page }) => {
  const button = (name) => page.getByRole('button', { name, exact: true });
  const assertFit = async () =>
    expect(await page.evaluate(() => document.body.scrollWidth)).toBeLessThanOrEqual(360);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/register');
  await page.locator('[name=name]').fill('Study learner');
  await page.locator('[name=email]').fill('study-' + Date.now() + '@example.org');
  await page.locator('[name=password]').fill('study-test-only');
  await button('Create account').click();
  await page.getByText('Open study plan').click();
  await expect(button('Edit plan')).toBeVisible();
  await screenshot(page, 'plan');
  await button('Edit plan').click();
  await page.getByLabel('Focus subject').selectOption('DBMS');
  await button('Save plan').click();
  await expect(page.locator('.workshop-row').first()).toContainText('DBMS');
  await page.setViewportSize({ width: 360, height: 800 });
  await screenshot(page, 'plan-mobile');
  await assertFit();
  await page.getByText('Start next task').click();
  await page.getByLabel('Case A answer').fill('-1');
  await page.getByLabel('Case B answer').fill('-1');
  await page.getByLabel('How confident').selectOption('Sure');
  await button('Check both cases').click();
  await expect(page.getByText('Compare your reasoning')).toBeVisible();
  await assertFit();
  await button('Another pair').click();
  await expect(page.getByLabel('Case A answer')).toHaveValue('');
  await page.getByText('Try the examiner').click();
  await button('Notes to cards').click();
  await page.getByLabel('Your notes').fill('A left outer join preserves unmatched rows from the left table.');
  await button('Use local sources').click();
  await page.getByText('Edit & save card').first().click();
  await button('Save card').click();
  await button('Reveal answer').click();
  await button('Recalled').click();
  await expect(page.getByText('Next review ·', { exact: false })).toBeVisible();
  await page.reload();
  await expect(page.getByText('Notebook · 0 due')).toBeVisible();
  await assertFit();
  await page.getByText('AI examiner', { exact: true }).first().click();
  await expect(button('Use local sources')).toBeVisible();
  await screenshot(page, 'coach');
  await assertFit();
  await page.getByText('Syllabus', { exact: true }).click();
  await page.getByLabel('Search topics and saved notes').fill('dynamic programming');
  await page.getByText(/Define subproblems/).click();
  await page
    .getByLabel('My topic notes')
    .fill('Use a prefix to represent the state and remember the best value.');
  await button('Add to plan').click();
  await expect(page.getByText('Added to your study queue')).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('My topic notes')).toHaveValue(/prefix/);
  await screenshot(page, 'topic');
  await assertFit();
  await page.getByText('Workshops', { exact: true }).click();
  await page.getByText('Timed set').click();
  await page.getByLabel('Sprint length').selectOption('5');
  await button('Start 5 questions').click();
  await expect(page.getByText(/^Saved ·/)).toBeVisible();
  await button('Submit').click();
  await page.getByRole('dialog').getByText('Submit', { exact: true }).click();
  await page.getByText('Review mistakes').click();
  await expect(page.getByText('Repair queue · 5')).toBeVisible();
  await screenshot(page, 'inbox');
  await assertFit();
  await page.getByText('Open original', { exact: false }).first().click();
  await expect(page.locator('.review-list details[open]')).toHaveCount(1);
  await expect(page.getByText(/left the bank/)).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('study notes, bank filters and focus preserve the current input', async ({ page }) => {
  const button = (name) => page.getByRole('button', { name, exact: true });
  await page.goto('/practice');
  await page.getByLabel('Email').fill('review@example.org');
  await page.locator('[name=password]').fill('local-browser-test');
  await button('Show password').click();
  await expect(page.locator('[name=password]')).toHaveAttribute('type', 'text');
  await button('Hide password').click();
  await button('Next study note').click();
  await expect(page.getByRole('link', { name: 'Try in Labs' })).toHaveAttribute('href', '/lab?mode=cache');
  await button('Sign in').click();
  await expect(button('MCQ')).toBeHidden();
  await button('More filters').click();
  await button('MCQ').click();
  await button('Fewer filters').click();
  await page.locator('.practice-result').first().click();
  const choice = page.getByRole('radio').first();
  await choice.check();
  await button('Focus').click();
  await expect(page.getByRole('navigation', { name: 'Main' })).toBeHidden();
  await expect(choice).toBeChecked();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible();
  await expect(choice).toBeChecked();
  await button('Focus').click();
  await page.getByRole('link', { name: 'Next Question' }).click();
  await expect(button('Exit focus')).toBeVisible();
  await expect(choice).not.toBeChecked();
  await page.getByRole('link', { name: 'Back to bank' }).click();
  await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible();
  await expect(page).toHaveURL(/question_type=MCQ/);
});
