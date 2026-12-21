import { expect, test } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';

test.use({ trace: 'off', video: 'off', screenshot: 'off' });

test('password recovery resets a confirmed account using its email and signs in with an eight-character password', async ({ page, baseURL }) => {
  test.skip(!process.env.E2E_MAIL_LOG, 'Requires the isolated mail log and disposable database.');
  const email = `recovery-${randomUUID()}@example.test`;
  const password = randomUUID();
  const newPassword = randomUUID().slice(0, 8);
  const { csrfToken } = await (await page.request.get('/api/auth/session')).json();
  const headers = { 'X-CSRF-Token': csrfToken };
  const latestMail = async () => (await readFile(process.env.E2E_MAIL_LOG, 'utf8'))
    .split('\n---\n').findLast((entry) => entry.includes(`TO: ${email}\n`)) ?? '';
  const registration = await page.request.post('/api/auth/register', {
    headers, data: { name: 'Recovery Test', email, password, role: 'customer', acceptTerms: true },
  });
  expect(registration.status()).toBe(202);
  const code = (await latestMail()).match(/código de confirmação é ([0-9]{8})/)?.[1];
  expect(Boolean(code)).toBe(true);
  const verification = await page.request.post('/api/auth/verify-email', { headers, data: { email, password, code } });
  expect(verification.ok()).toBe(true);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/login');
  await page.locator('[name="loginEmail"]').fill(email);
  const forgot = page.getByRole('button', { name: 'Forgot password?' });
  await expect(forgot).toHaveCSS('border-top-width', '0px');
  await expect(forgot).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  await forgot.click();
  await expect(page).toHaveURL('/forgot-password');
  await expect(page.locator('[name="forgotEmail"]')).toHaveValue(email);
  await page.getByRole('button', { name: 'Send reset link' }).click();
  await expect(page.locator('.auth-form [role="status"]')).toContainText('inbox');
  await expect(page.getByRole('button', { name: 'Resend reset link' })).toBeVisible();
  const link = (await latestMail()).split('\n').find((line) => line.startsWith(`${baseURL}/reset-password#token=`));
  expect(Boolean(link)).toBe(true);
  await page.goto(link);
  await page.locator('[name="resetPassword"]').fill(newPassword);
  await page.locator('[name="resetConfirmPassword"]').fill(newPassword);
  await page.getByRole('button', { name: 'Save new password' }).click();
  await expect(page).toHaveURL('/login');
  await expect(page.locator('.auth-form [role="status"]')).toContainText('Password changed');
  await page.locator('[name="loginEmail"]').fill(email);
  await page.locator('[name="loginPassword"]').fill(newPassword);
  await page.locator('.auth-form button[type="submit"]').click();
  await expect(page).toHaveURL('/account');
});
