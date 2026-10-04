const puppeteer = require('puppeteer');
(async () => {
  const browser = await puppeteer.launch({ headless: true });
  const page = await browser.newPage();
  page.on('console', msg => {
    if (msg.text().includes('[PERF]')) console.log(msg.text());
  });
  await page.goto('http://localhost:3000/login');
  const inputs = await page.$$('input');
  if (inputs.length >= 2) {
    await inputs[0].type('admin');
    await inputs[1].type('password123');
  }
  await page.click('button[type="submit"]');
  await new Promise(r => setTimeout(r, 8000));
  await browser.close();
})();
