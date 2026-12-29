import { expect, test, type BrowserContext, type Page } from '@playwright/test';

function normalizeBasePath(raw: string | undefined): string {
  if (raw === undefined) return '/dnb-psychiatry-prep';
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed || trimmed === '/') return '';
  return trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
}

const BASE_PATH = normalizeBasePath(process.env.NEXT_PUBLIC_BASE_PATH);
const PORT = Number(process.env.PORT ?? 4173);
const EXPECTED_ORIGIN = `http://127.0.0.1:${PORT}`;
const EXPECTED_SCOPE = `${EXPECTED_ORIGIN}${BASE_PATH}/`;

function parseMmSs(text: string): number {
  const match = text.match(/(\d{2}):(\d{2})/);
  if (!match) {
    throw new Error(`Expected MM:SS timer text, received: "${text}"`);
  }
  return Number(match[1]) * 60 + Number(match[2]);
}

async function waitForServiceWorkerControl(page: Page) {
  await page.waitForFunction(
    async (scope) => {
      if (!('serviceWorker' in navigator)) return false;
      const registration = await navigator.serviceWorker.ready;
      return Boolean(registration.active && registration.scope === scope);
    },
    EXPECTED_SCOPE,
    { timeout: 15_000 },
  );

  const hasController = await page.evaluate(() =>
    Boolean(navigator.serviceWorker.controller),
  );
  if (!hasController) {
    await page.reload({ waitUntil: 'load' });
    await page.waitForFunction(
      () => Boolean(navigator.serviceWorker.controller),
      { timeout: 10_000 },
    );
  }
}

async function completeOnboarding(page: Page) {
  await expect(
    page.getByRole('heading', { name: 'Choose your residency track' }),
  ).toBeVisible();
  await page
    .getByRole('radio', { name: /3-Year Primary DNB/i })
    .click();
  await page.getByRole('button', { name: 'Start Studying' }).click();
  await expect(
    page.getByRole('heading', { name: 'Study Dashboard' }),
  ).toBeVisible();
}

async function bootstrapOnlineApp(page: Page) {
  const response = await page.goto('./', { waitUntil: 'load' });
  expect(response?.status()).toBe(200);
  await waitForServiceWorkerControl(page);
  await expect(
    page.getByRole('heading', { name: 'Choose your residency track' }),
  ).toBeVisible();
}

async function enableAirplaneMode(context: BrowserContext, page: Page) {
  await context.setOffline(true);
  await expect
    .poll(() => page.evaluate(() => navigator.onLine))
    .toBe(false);
}

test.describe('Subpath PWA airplane-mode verification', () => {
  test('1. initial subpath load has zero 404s, valid manifest, icons, and active Service Worker', async ({
    page,
  }) => {
    const failedResponses: Array<{ url: string; status: number }> = [];
    const failedRequests: Array<{ url: string; reason: string }> = [];
    const pageErrors: string[] = [];

    page.on('response', (res) => {
      if (res.status() >= 400) {
        failedResponses.push({ url: res.url(), status: res.status() });
      }
    });
    page.on('requestfailed', (req) => {
      failedRequests.push({
        url: req.url(),
        reason: req.failure()?.errorText ?? 'unknown',
      });
    });
    page.on('pageerror', (err) => {
      pageErrors.push(err.message);
    });

    await bootstrapOnlineApp(page);

    const manifestHref = await page
      .locator('link[rel="manifest"]')
      .getAttribute('href');
    expect(manifestHref).toBeTruthy();
    expect(manifestHref).toContain(`${BASE_PATH}/manifest.webmanifest`);

    const swCheck = await page.evaluate(async () => {
      const reg = await navigator.serviceWorker.ready;
      return {
        scope: reg.scope,
        activeState: reg.active?.state ?? null,
        scriptURL: reg.active?.scriptURL ?? null,
        hasController: Boolean(navigator.serviceWorker.controller),
      };
    });
    expect(swCheck.scope).toBe(EXPECTED_SCOPE);
    expect(swCheck.activeState).toBe('activated');
    expect(swCheck.scriptURL).toBe(`${EXPECTED_SCOPE}sw.js`);
    expect(swCheck.hasController).toBe(true);

    // Explicitly verify manifest, SW script, and both PWA icons resolve with HTTP 200.
    const assetChecks = await page.evaluate(async (basePath) => {
      const urls = [
        `${basePath}/manifest.webmanifest`,
        `${basePath}/sw.js`,
        `${basePath}/icons/icon-192.png`,
        `${basePath}/icons/icon-512.png`,
      ];
      const results = [];
      for (const url of urls) {
        const res = await fetch(url);
        results.push({
          url,
          status: res.status,
          contentType: res.headers.get('content-type') ?? '',
        });
      }
      const manifestRes = await fetch(`${basePath}/manifest.webmanifest`);
      const manifest = await manifestRes.json();
      return { results, manifest };
    }, BASE_PATH);

    for (const item of assetChecks.results) {
      expect(item.status, `Expected 200 for ${item.url}`).toBe(200);
    }
    expect(assetChecks.manifest.start_url).toBe(`${BASE_PATH}/`);
    expect(assetChecks.manifest.scope).toBe(`${BASE_PATH}/`);
    expect(Array.isArray(assetChecks.manifest.icons)).toBe(true);
    for (const icon of assetChecks.manifest.icons as Array<{ src: string }>) {
      expect(icon.src.startsWith(`${BASE_PATH}/icons/`)).toBe(true);
    }

    expect(failedResponses).toEqual([]);
    expect(failedRequests).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('2. onboarding (3-Yr Primary) and offline reload preserves track and shows offline indicator', async ({
    page,
    context,
  }) => {
    await bootstrapOnlineApp(page);
    await completeOnboarding(page);
    await expect(page.getByText('3-Year Primary DNB').first()).toBeVisible();

    await enableAirplaneMode(context, page);
    await page.reload({ waitUntil: 'load' });

    await expect(
      page.getByRole('heading', { name: 'Study Dashboard' }),
    ).toBeVisible();
    await expect(page.getByText('3-Year Primary DNB').first()).toBeVisible();
    await expect(
      page.getByText('Works Offline').filter({ visible: true }).first(),
    ).toBeVisible();
  });

  test('3. mid-18-min PYQ essay draft and running wall-clock timer recover across offline reload', async ({
    page,
    context,
  }) => {
    await bootstrapOnlineApp(page);
    await completeOnboarding(page);
    await enableAirplaneMode(context, page);

    await page.goto('./pyq/', { waitUntil: 'load' });
    await expect(
      page.getByRole('heading', { name: 'PYQ 10-Mark Essays' }),
    ).toBeVisible();

    await page.getByRole('link', { name: /Practice \(18m\)/i }).first().click();
    await page.waitForURL(/\/pyq\/drill\/\?id=/);
    await expect(page.getByRole('button', { name: 'Start 18:00' })).toBeVisible();

    await page.getByRole('button', { name: 'Start 18:00' }).click();
    await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible();

    const draftText =
      'Airplane-mode draft: BNS 2023 Section 22 cognitive test and clinical documentation.';
    const firstTextarea = page.locator('textarea').first();
    await firstTextarea.fill(draftText);

    // Wait for debounced local autosave (1500ms) inside <main> and confirm wall clock advances past 18:00.
    await expect(
      page.getByRole('main').getByText('Saved on this device'),
    ).toBeVisible({
      timeout: 8_000,
    });
    await page.waitForTimeout(2_200);

    const timerTextBefore = await page
      .locator('[aria-live]')
      .filter({ hasText: /\d{2}:\d{2}/ })
      .first()
      .innerText();
    const secondsBefore = parseMmSs(timerTextBefore);
    expect(secondsBefore).toBeLessThan(18 * 60);
    expect(secondsBefore).toBeGreaterThan(0);

    await page.reload({ waitUntil: 'load' });

    await expect(page.locator('textarea').first()).toHaveValue(draftText);
    await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible();

    const timerTextAfter = await page
      .locator('[aria-live]')
      .filter({ hasText: /\d{2}:\d{2}/ })
      .first()
      .innerText();
    const secondsAfter = parseMmSs(timerTextAfter);
    expect(secondsAfter).toBeLessThanOrEqual(secondsBefore);
    expect(secondsAfter).toBeGreaterThan(0);
  });

  test('4. mid-4-min OSCE station reload and expired-station anchor transitions to Station 1 checklist and holds Station 2', async ({
    page,
    context,
  }) => {
    await bootstrapOnlineApp(page);
    await completeOnboarding(page);
    await enableAirplaneMode(context, page);

    await page.goto('./osce/', { waitUntil: 'load' });
    await expect(
      page.getByRole('heading', { name: '4-Minute OSCE Simulator' }),
    ).toBeVisible();

    await page.getByRole('button', { name: /5-Station Mini-Circuit/i }).click();
    await page
      .getByRole('button', { name: /Start 5-Station Circuit/i })
      .click();

    await page.waitForURL(/\/osce\/session\/\?runId=/);
    const runId = new URL(page.url()).searchParams.get('runId');
    expect(runId).toBeTruthy();

    await expect(page.getByText('Station 1 of 5')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible();
    const station1Title = (await page.locator('h1').innerText()).trim();
    expect(station1Title.length).toBeGreaterThan(0);

    // Wait briefly so countdown progresses, then reload mid-station offline.
    await page.waitForTimeout(2_000);
    const timerBefore = parseMmSs(
      await page.getByLabel('Station countdown timer').innerText(),
    );
    expect(timerBefore).toBeLessThan(4 * 60);

    await page.reload({ waitUntil: 'load' });
    await expect(page.getByText('Station 1 of 5')).toBeVisible();
    await expect(page.locator('h1')).toHaveText(station1Title);
    await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible();
    const timerAfterMidReload = parseMmSs(
      await page.getByLabel('Station countdown timer').innerText(),
    );
    expect(timerAfterMidReload).toBeLessThanOrEqual(timerBefore);
    expect(timerAfterMidReload).toBeGreaterThan(0);

    // Backdate the persisted Station 1 wall-clock anchor in IndexedDB so it is expired.
    await page.evaluate(async (sessionId) => {
      await new Promise<void>((resolve, reject) => {
        const openReq = indexedDB.open('dnb_psych_v1');
        openReq.onerror = () => reject(openReq.error);
        openReq.onsuccess = () => {
          const db = openReq.result;
          const tx = db.transaction('active_timers', 'readwrite');
          const store = tx.objectStore('active_timers');
          const getReq = store.get(sessionId);
          getReq.onerror = () => reject(getReq.error);
          getReq.onsuccess = () => {
            const anchor = getReq.result;
            if (!anchor) {
              reject(new Error(`Missing active_timers record for ${sessionId}`));
              return;
            }
            anchor.startedAtMs = Date.now() - 5 * 60 * 1000;
            anchor.pausedAtMs = null;
            anchor.accumulatedPauseMs = 0;
            const putReq = store.put(anchor);
            putReq.onerror = () => reject(putReq.error);
          };
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
      });
    }, runId!);

    // Offline reload must transition immediately to Station 1's 5-mark checklist and hold Station 2.
    await page.reload({ waitUntil: 'load' });
    await expect(page.getByText('Station 1 of 5')).toBeVisible();
    await expect(page.locator('h1')).toHaveText(station1Title);
    await expect(page.getByText('Time expired (04:00)')).toBeVisible();
    await expect(
      page.getByRole('heading', { name: 'Examiner Checklist' }),
    ).toBeVisible();

    const checkboxes = page.locator('input[type="checkbox"]');
    await expect(checkboxes).toHaveCount(5);

    await checkboxes.nth(0).check();
    await checkboxes.nth(1).check();
    await expect(page.getByText('Station Score: 2 / 5').first()).toBeVisible();

    // Advance only after clicking "Save & Next Station".
    await page
      .getByRole('button', { name: /Save & Next Station/i })
      .click();
    await expect(page.getByText('Station 2 of 5')).toBeVisible();
    const station2Title = (await page.locator('h1').innerText()).trim();
    expect(station2Title).not.toBe(station1Title);
    await expect(
      page.getByRole('heading', { name: 'Candidate Prompt' }),
    ).toBeVisible();
    await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible();

    const station2Timer = parseMmSs(
      await page.getByLabel('Station countdown timer').innerText(),
    );
    expect(station2Timer).toBeGreaterThan(200);
  });

  test('5. Medico-Legal "IPC 84" search returns BNS 2023 + Sec 22 offline, and IDEAS GDS = 7 shows Meets ≥40% offline', async ({
    page,
    context,
  }) => {
    await bootstrapOnlineApp(page);
    await completeOnboarding(page);
    await enableAirplaneMode(context, page);

    await page.goto('./medico-legal/', { waitUntil: 'load' });
    await expect(
      page.getByRole('heading', { name: 'Indian Laws, MHCA & IDEAS' }),
    ).toBeVisible();

    await page.getByLabel('Search Indian laws').fill('IPC 84');
    const insanityCard = page.locator('article').first();
    await expect(insanityCard).toBeVisible();
    await expect(insanityCard).toContainText('BNS 2023');
    await expect(insanityCard).toContainText('Sec 22');

    // Switch to IDEAS Calculator tab and compute GDS = 7 (Domains 2+1+1+1 = 5, DOI 2-5 yrs = +2).
    await page.getByRole('tab', { name: 'IDEAS Calculator' }).click();
    await expect(
      page.getByRole('heading', { name: 'IDEAS Disability Calculator' }),
    ).toBeVisible();

    await page
      .getByRole('group', { name: 'Self-Care' })
      .getByRole('button', { name: '2 Moderate' })
      .click();
    await page
      .getByRole('group', { name: 'Interpersonal Activities' })
      .getByRole('button', { name: '1 Mild' })
      .click();
    await page
      .getByRole('group', { name: 'Communication & Understanding' })
      .getByRole('button', { name: '1 Mild' })
      .click();
    await page
      .getByRole('group', { name: 'Work' })
      .getByRole('button', { name: '1 Mild' })
      .click();
    await page
      .getByRole('group', { name: 'Duration of Illness' })
      .getByRole('button', { name: /2–5 yrs/i })
      .click();

    await expect(page.getByTestId('ideas-domain-total')).toHaveText('5');
    await expect(page.getByTestId('ideas-doi-score')).toHaveText('2');
    await expect(page.getByTestId('ideas-global-score')).toHaveText('7');
    await expect(page.getByText('Meets ≥40% RPWD Benchmark')).toBeVisible();

    // Save practice case and verify offline reload persistence.
    await page.getByLabel('Study Case Label').fill('Offline Case GDS 7');
    await page.getByRole('button', { name: 'Save Study Case' }).click();
    await expect(page.getByText('Offline Case GDS 7')).toBeVisible();
    await expect(page.getByText('Meets ≥40%', { exact: true })).toBeVisible();

    await page.reload({ waitUntil: 'load' });
    await expect(page.getByText('Offline Case GDS 7')).toBeVisible();
    await expect(page.getByText('Meets ≥40%', { exact: true })).toBeVisible();
  });

  test('6. /videos/ library opens offline, unlocks 3-question quiz via "I finished watching — Unlock Questions", scores 3 / 3, and persists completion across offline reload', async ({
    page,
    context,
  }) => {
    await bootstrapOnlineApp(page);
    await completeOnboarding(page);
    await enableAirplaneMode(context, page);

    await page.goto('./videos/', { waitUntil: 'load' });
    await expect(
      page.getByRole('heading', { name: 'Suggested Videos & Quizzes' }),
    ).toBeVisible();
    await expect(page.getByText('Showing 15 of 15 videos')).toBeVisible();

    const mhcaCard = page.locator('article[data-video-id="vid-mhca-nimhans"]');
    await expect(mhcaCard).toBeVisible();

    // Tapping Watch Video offline must show calm Wi-Fi notice (no live iframe).
    await mhcaCard.getByRole('button', { name: 'Watch Video' }).click();
    await expect(
      mhcaCard.getByText(/Connect to Wi-Fi to stream video/i),
    ).toBeVisible();
    await expect(mhcaCard.locator('iframe')).toHaveCount(0);

    // Unlock quiz via "I finished watching — Unlock Questions".
    await mhcaCard
      .getByRole('button', { name: 'I finished watching — Unlock Questions' })
      .click();
    await expect(
      mhcaCard.getByRole('heading', { name: 'Check Your Understanding' }),
    ).toBeVisible();

    // Answer all 3 questions correctly.
    await mhcaCard
      .getByRole('radio', {
        name: 'Only when the adult lacks capacity to make the treatment decision',
      })
      .click();
    await mhcaCard.getByRole('radio', { name: '30 days' }).click();
    await mhcaCard
      .getByRole('radio', {
        name: 'MHCA Section 115 presumes severe stress and directs care rather than prosecution',
      })
      .click();

    await mhcaCard.getByRole('button', { name: 'Check Answers' }).click();
    await expect(mhcaCard.getByText('3 / 3').first()).toBeVisible();
    await expect(mhcaCard.getByText(/Quiz Done · Best 3 \/ 3/i)).toBeVisible();

    // Reload offline and confirm watch & quiz completion persist.
    await page.reload({ waitUntil: 'load' });
    await expect(
      page.getByRole('heading', { name: 'Suggested Videos & Quizzes' }),
    ).toBeVisible();
    await expect(page.getByText('1 / 15 watched')).toBeVisible();
    await expect(page.getByText('1 / 15 quizzes done')).toBeVisible();
    await expect(
      page
        .locator('article[data-video-id="vid-mhca-nimhans"]')
        .getByText(/Quiz Done · Best 3 \/ 3/i),
    ).toBeVisible();
  });
});
