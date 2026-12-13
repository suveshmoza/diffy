import { expect, test } from './fixtures';

const CREATE_TOKEN_LINK = /Create a token on GitHub/;

test('extension service worker starts and popup renders token setup', async ({
  page,
  extensionId,
}) => {
  await page.goto(`chrome-extension://${extensionId}/popup.html`);

  await expect(page.getByRole('heading', { name: 'diffy', level: 1 })).toBeVisible();
  await expect(page.getByText('Browser extension for reviewing large PRs on GitHub')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'GitHub token' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Save token' })).toBeVisible();
  await expect(page.getByRole('link', { name: CREATE_TOKEN_LINK })).toBeVisible();
});
