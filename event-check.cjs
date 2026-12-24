const { chromium } = require('playwright');
const assert = require('node:assert');
const fs = require('fs');
(async () => {
  const b = await chromium.launch({ channel: 'msedge' });
  try {
    const p = await b.newPage({ viewport: { width: 390, height: 844 } });
    p.setDefaultTimeout(5000);
    await p.goto('http://127.0.0.1:18765/');
    await p.click('#subscribe');
    await p.fill('dialog input', 'participant@example.com');
    await p.click('dialog form button');
    await p.getByText('Request saved.', { exact: false }).waitFor();
    await p.click('.close');
    await p.click('footer a[href="/admin"]');
    const key = fs.readFileSync(process.env.CLUB_DATA_DIR + '/Admin-Key.txt', 'utf8').trim();
    await p.fill('input[name=key]', key);
    await p.click('#login button');
    await p.fill('input[name=title]', 'Live <Cloud> Lab');
    await p.fill('input[name=date]', '2099-12-03');
    await p.fill('input[name=time]', '16:15');
    await p.fill('input[name=venue]', 'Hall A');
    await p.click('#publish button');
    await p.click('#list button');
    await p.fill('input[name=venue]', 'Hall B');
    await p.click('#publish button');
    await p.getByText(/Hall B/).waitFor();
    assert(await p.evaluate(() => document.body.scrollWidth <= innerWidth));
    await p.click('#logout');
    await p.waitForSelector('#login input');
    await p.goto('http://127.0.0.1:18765/#events');
    await p.click('#cards .details');
    assert.equal(await p.textContent('#title'), 'Live <Cloud> Lab');
    assert((await p.textContent('#detail')).includes('Hall B'));
    const [d] = await Promise.all([p.waitForEvent('download'), p.click('dialog a')]);
    const content = fs.readFileSync(await d.path(), 'utf8');
    assert(content.includes('DTSTART:20991203T104500Z') && content.includes('LOCATION:Hall B'));
    console.log('Admin login, create, edit, subscription, public calendar and IST export passed');
  } finally {
    await b.close();
  }
})();
