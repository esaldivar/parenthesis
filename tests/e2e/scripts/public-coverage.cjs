const { chromium, devices } = require('@playwright/test');

async function main() {
  const origin = 'https://dev.parenthesisfamily.com';
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH,
  });
  try {
    for (const route of ['/sign-in', '/privacy']) {
      const results = [];
      for (let iteration = 0; iteration < 3; iteration++) {
        const context = await browser.newContext(devices['Pixel 7']);
        try {
          const page = await context.newPage();
          await page.coverage.startJSCoverage();
          await page.goto(origin + route, { waitUntil: 'networkidle' });
          await page.locator('app-root h1').first().waitFor({ state: 'visible' });
          if (page.url() !== origin + route) throw new Error('Unexpected audit route');
          const scripts = (await page.coverage.stopJSCoverage()).filter(entry =>
            entry.url.startsWith(origin + '/') && new URL(entry.url).pathname.endsWith('.js'));
          const rows = scripts.filter(script => script.source).map(script => {
            const ranges = script.functions.flatMap(fn => fn.ranges);
            const events = ranges.flatMap(range => [
              { at: range.startOffset, range, start: true },
              { at: range.endOffset, range, start: false },
            ]).sort((a, b) => a.at - b.at);
            const active = new Set();
            const source = script.source;
            let position = 0;
            let used = 0;
            for (const { at, range, start } of events) {
              if (at > position) {
                const inner = [...active].reduce((best, item) =>
                  !best || item.endOffset - item.startOffset < best.endOffset - best.startOffset ? item : best,
                undefined);
                if (inner?.count) used += Buffer.byteLength(source.slice(position, at));
                position = at;
              }
              if (start) active.add(range);
              else active.delete(range);
            }
            const total = Buffer.byteLength(source);
            return { file: new URL(script.url).pathname, total, unused: total - used };
          });
          if (!rows.length) throw new Error('No application script coverage collected');
          results.push({
            total: rows.reduce((sum, row) => sum + row.total, 0),
            unused: rows.reduce((sum, row) => sum + row.unused, 0),
            largest: rows.sort((a, b) => b.unused - a.unused).slice(0, 3),
          });
        } finally {
          await context.close();
        }
      }
      console.log(JSON.stringify({ browser: browser.version(), route, results }));
    }
  } finally {
    await browser.close();
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
