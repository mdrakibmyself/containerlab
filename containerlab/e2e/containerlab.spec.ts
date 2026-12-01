import { expect, test } from '@playwright/test';

test('completes first Docker lesson end-to-end', async ({ page }) => {
  await page.goto('http://localhost:5173');
  const input = page.getByLabel('Terminal command input');
  await input.fill('docker run -d -p 8080:80 --name web-proxy nginx:alpine');
  await input.press('Enter');

  await expect(page.getByText('web-proxy')).toBeVisible();
  await page.getByRole('button', { name: 'Check Solution' }).click();
  await expect(page.getByText('Lesson Passed! Badge Unlocked.')).toBeVisible();
});
