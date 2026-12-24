const { chromium } = require('playwright');
const assert = require('node:assert');
(async () => {
  const b = await chromium.launch({ channel: 'msedge' });
  try {
    const p = await b.newPage();
    const google = await require('./test-google.cjs')(p);
    p.on('pageerror', console.error);
    await p.setContent('<h1>Test applicant</h1>');
    const resume = await p.pdf();
    for (const width of [1366, 390, 320, 810, 951, 1024]) {
      await p.setViewportSize({ width, height: 900 });
      await p.goto(require('node:url').pathToFileURL(process.cwd() + '/site/index.html').href);
      await p.evaluate(() =>
        Promise.all([
          document.fonts.ready,
          ...Array.from(document.querySelectorAll('.icon'), (img) => img.decode()),
        ]),
      );
      if ([1366, 390].includes(width)) await p.screenshot({ path: width + '.png' });

      assert(await p.evaluate(() => document.body.scrollWidth <= innerWidth));
      if (width <= 950) await p.click('#menu');
      await p.click('nav a[href="#events"]');
      assert(await p.isVisible('#upcoming'));
      assert(await p.isHidden('#past'));
      assert(
        await p.evaluate(() => {
          const box = (s) => document.querySelector(s).getBoundingClientRect();
          return (
            box('.brand div').left - box('.brand svg').right >= 12 &&
            box('[role="tablist"]').right < box('#more').left
          );
        }),
      );
      assert.equal(await p.locator('#cards .details:visible').count(), 3);
      await p.click('#past-tab');
      assert(await p.isHidden('#upcoming'));
      assert(await p.isVisible('#past'));
      assert(await p.isHidden('#more'));
      await p.keyboard.press('ArrowLeft');
      assert(await p.isVisible('#upcoming'));
      assert(await p.evaluate(() => document.body.scrollWidth <= innerWidth));
      await p.click('#more');
      assert.equal(await p.locator('#cards .card:visible').count(), 6);
      await p.locator('#cards .details').first().click();
      const [d] = await Promise.all([p.waitForEvent('download'), p.click('dialog a')]);
      assert(
        require('fs')
          .readFileSync(await d.path(), 'utf8')
          .includes('DTSTART:20270116T083000Z'),
      );
      await p.keyboard.press('Escape');
      assert.equal(await p.locator('#resources a').count(), 3);
      assert.equal(await p.locator('#domains article').count(), 3);
      assert.equal(await p.locator('#recaps button').count(), 3);
      await p.click('#past-tab');
      for (const card of await p.locator('#recaps button').all()) {
        await card.click();
        assert.equal(await p.locator('blockquote').count(), 2);
        const urls = new Set();
        for (let i = 0; i < 3; i++) {
          urls.add(
            await p.locator('#slide').evaluate(async (img) => {
              await img.decode();
              return img.src;
            }),
          );
          await p.click('[aria-label="Next photo"]');
        }
        assert.equal(urls.size, 3);
        await p.click('[aria-label="Previous photo"]');
        assert.equal(await p.textContent('#count'), 'Stock photo 3 of 3');
        await p.click('.close');
      }
      await p.click('.join');
      assert.equal(await p.locator('select[name=domain] option[value=""]').count(), 1);
      await p.click('form button');
      assert(await p.isVisible('form'));
      await p.fill('input[name=name]', 'Test User');
      await p.fill('[type=email]', `test${width}@example.com`);
      await p.click('form button');
      assert(await p.isVisible('form'));
      await p.fill('[name=enrollment]', `00CS${width}`);
      await p.selectOption('[name=year]', '2nd year');
      await p.fill('[name=branch]', 'Computer Science');
      assert.deepEqual(await p.locator('select[name=year] option').allTextContents(), [
        'Choose year',
        '1st year',
        '2nd year',
        '3rd year',
        '4th year',
      ]);
      assert(
        await p.evaluate(
          () =>
            document.querySelector('dialog').scrollWidth <=
            document.querySelector('dialog').clientWidth,
        ),
      );
      const choices = ['Technical', 'Social Media', 'Content Writer'];
      assert.deepEqual(await p.locator('select[name=domain] option').allTextContents(), [
        'Choose a domain',
        ...choices,
      ]);
      await p.selectOption(
        'select[name=domain]',
        choices[[1366, 390, 320, 810, 951, 1024].indexOf(width) % 3],
      );
      await p.click('form button');
      assert(await p.locator('[name=phone]').evaluate((input) => input.validity.valueMissing));
      await p.fill('[name=phone]', '+91 90000 00000');
      await p.click('form button');
      assert(await p.locator('[name=resume]').evaluate((input) => input.validity.valueMissing));
      await p.setInputFiles('[name=resume]', {
        name: 'student.pdf',
        mimeType: 'application/pdf',
        buffer: resume,
      });
      await p.click('form button');
      await p.waitForSelector('#detail bdi', { timeout: 5000 });
      assert.equal(await p.textContent('#title'), 'Application received');
      await p.click('dialog a');
      const row = google.sheets.Applications.rows.at(-1);
      assert.equal(row[5], '00CS' + width);
      assert.equal(row[8], '+91 90000 00000');
      assert.equal(row[9], 'https://example.com/test.pdf');
      console.log(width, 'passed');
    }
    assert.equal(google.files.length, 6);
  } finally {
    await b.close();
  }
})();
