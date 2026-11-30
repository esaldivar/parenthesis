module.exports = async (browser, { url }) => {
  const origin = new URL(url).origin;
  if (!['https://dev.parenthesisfamily.com', 'https://localhost:8443'].includes(origin)) {
    throw new Error('Unexpected authentication origin');
  }

  const page = await browser.newPage();
  try {
    await page.goto(origin + '/sign-in');
    if (new URL(page.url()).origin !== origin) throw new Error('Unexpected sign-in redirect');
    const signedIn = await page.evaluate(async ({ email, password }) => {
      const tokenResponse = await fetch('/api/antiforgery', { redirect: 'error' });
      const cookie = document.cookie.split('; ').find(value => value.startsWith('XSRF-TOKEN='));
      if (tokenResponse.status !== 204 || !cookie) return false;
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        redirect: 'error',
        headers: {
          'Content-Type': 'application/json',
          'X-XSRF-TOKEN': decodeURIComponent(cookie.slice('XSRF-TOKEN='.length)),
        },
        body: JSON.stringify({ email, password }),
      });
      return response.status === 204;
    }, { email: process.env.LIGHTHOUSE_EMAIL, password: process.env.LIGHTHOUSE_PASSWORD });
    if (!signedIn) throw new Error('Synthetic sign-in failed');
  } finally {
    await page.close();
  }
};
