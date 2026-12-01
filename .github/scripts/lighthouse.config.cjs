const { target, profile, authenticated } = JSON.parse(process.env.LIGHTHOUSE_CASE);
const candidate = new URL(target).origin === 'https://localhost:8443';

module.exports = {
  ci: {
    collect: {
      url: [target],
      numberOfRuns: 3,
      ...(authenticated && { puppeteerScript: 'lighthouse-login.cjs' }),
      settings: {
        ...(profile === 'desktop' && { preset: 'desktop' }),
        ...(candidate && { chromeFlags: '--ignore-certificate-errors' }),
        disableStorageReset: authenticated,
        onlyCategories: ['performance', 'accessibility', 'best-practices', 'seo'],
      },
      ...(candidate && authenticated && { puppeteerLaunchOptions: { acceptInsecureCerts: true } }),
    },
  },
};
