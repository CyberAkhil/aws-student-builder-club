const { chromium } = require('playwright');
const assert = require('node:assert');
const fs = require('fs');
(async () => {
  const b = await chromium.launch({ channel: 'msedge' });
  try {
    const p = await b.newPage({ viewport: { width: 390, height: 844 } });
    const google = await require('./test-google.cjs')(p);
    p.setDefaultTimeout(5000);
    await p.goto(require('node:url').pathToFileURL(process.cwd() + '/site/index.html').href);
    await p.click('#subscribe');
    await p.fill('dialog input', 'participant@example.com');
    await p.click('dialog form button');
    await p.getByText('Request saved.', { exact: false }).waitFor();
    await p.click('.close');
    google.send();
    assert.equal(google.messages.length, 1);
    const token = google.sheets.Subscribers.rows[1][1];
    assert(google.post({ action: 'confirm', token }).ok);
    await p.click('footer a[href="admin.html"]');
    const key = google.adminKey;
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
    google.send();
    assert.equal(google.messages.length, 2);
    assert(google.messages[1][2].includes('Hall B'));
    assert(google.post({ action: 'unsubscribe', token }).ok);
    assert.equal(google.sheets.Subscribers.rows.length, 1);
    await p.click('#logout');
    await p.waitForSelector('#login input');
    await p.goto(
      require('node:url').pathToFileURL(process.cwd() + '/site/index.html').href + '#events',
    );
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
