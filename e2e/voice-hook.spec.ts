import { test, expect } from '@playwright/test';

test('the chat hook captures a single stream, delivers OGG/Opus and closes the microphone', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/e2e/voice-hook.html');
  await page.getByRole('button', { name: 'Capture voice' }).click();
  await expect.poll(async () => Number(await page.locator('output').textContent()), { timeout: 10000 }).toBeGreaterThanOrEqual(1.5);
  await page.getByRole('button', { name: 'Finish voice' }).click();
  await expect(page.locator('body')).toHaveAttribute('data-audio', /"size":/);
  const audio = JSON.parse((await page.locator('body').getAttribute('data-audio'))!);
  expect(errors).toEqual([]);
  expect(audio).toMatchObject({ mime: 'audio/ogg', magic: 'OggS', opus: true, captures: 1, ended: true });
  expect(audio.size).toBeGreaterThan(1024);
});
