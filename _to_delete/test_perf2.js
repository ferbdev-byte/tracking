const puppeteer = require('puppeteer');
(async () => {
  const browser = await puppeteer.launch({ headless: true });
  const page = await browser.newPage();
  
  page.on('console', msg => {
    if (msg.text().includes('[PERF]')) console.log(msg.text());
  });

  console.log('Navigating to login...');
  await page.goto('http://localhost:3000/login', { waitUntil: 'networkidle2' });
  
  const inputs = await page.$$('input');
  if (inputs.length >= 2) {
    await inputs[0].type('admin');
    await inputs[1].type('password123');
    await page.click('button[type="submit"]');
    console.log('Submitted login. Waiting for dashboard...');
  } else {
    console.log('Login form not found');
  }

  // Wait 10 seconds to collect logs
  await new Promise(r => setTimeout(r, 10000));
  await browser.close();
  console.log('Done');
})();
