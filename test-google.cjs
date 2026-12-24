// Exercise the actual Code.gs handlers using in-memory versions of Google services.
const fs = require('node:fs');
const vm = require('node:vm');
const { randomUUID } = require('node:crypto');
const assert = require('node:assert/strict');

function fakeSheet() {
  const rows = [[]];
  return {
    rows,
    getDataRange: () => ({ getDisplayValues: () => rows }),
    getLastRow: () => rows.length,
    deleteRow: (row) => rows.splice(row - 1, 1),
    getRange(row, col, height, width) {
      return {
        setNumberFormat() {
          return this;
        },
        setValues([values]) {
          rows[row - 1] ||= [];
          values.forEach((v, i) => (rows[row - 1][col - 1 + i] = String(v).replace(/^'/, '')));
        },
        setValue(v) {
          this.setValues([[v]]);
        },
        clearContent() {
          this.setValues([Array(width).fill('')]);
        },
      };
    },
  };
}

module.exports = async function connectTestServices(page) {
  const sheets = {
    Applications: fakeSheet(),
    Events: fakeSheet(),
    Subscribers: fakeSheet(),
    Outbox: fakeSheet(),
  };
  const files = [],
    messages = [];
  const adminKey = randomUUID();
  const gas = {
    console,
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (key) => (key === 'ADMIN_KEY' ? adminKey : 'test'),
      }),
    },
    SpreadsheetApp: { openById: () => ({ getSheetByName: (name) => sheets[name] }) },
    DriveApp: {
      getFolderById: () => ({
        createFile(blob) {
          files.push(blob);
          return { getUrl: () => 'https://example.com/test.pdf' };
        },
      }),
    },
    Utilities: {
      getUuid: randomUUID,
      formatDate: (date) => new Date(+date + 330 * 60000).toISOString().slice(0, 16),
      base64Decode: (s) => Buffer.from(s, 'base64'),
      newBlob: (bytes) => ({ getDataAsString: () => bytes.toString() }),
    },
    MailApp: { getRemainingDailyQuota: () => 100, sendEmail: (...args) => messages.push(args) },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) },
    ContentService: {
      MimeType: { JSON: 'json' },
      createTextOutput: (body) => ({ setMimeType: () => body }),
    },
  };
  vm.runInNewContext(fs.readFileSync('apps-script/Code.gs', 'utf8'), gas);
  const post = (data) => JSON.parse(gas.doPost({ postData: { contents: JSON.stringify(data) } }));
  const url = 'https://script.google.com/macros/s/test/exec';
  await page.route('**/google.js', (route) =>
    route.fulfill({
      contentType: 'text/javascript',
      body: fs
        .readFileSync('site/google.js', 'utf8')
        .replace(/const scriptUrl = .*?;/, `const scriptUrl = '${url}';`),
    }),
  );
  await page.route(url, (route) => {
    const req = route.request();
    const body =
      req.method() === 'GET' ? gas.doGet() : gas.doPost({ postData: { contents: req.postData() } });
    return route.fulfill({
      body,
      contentType: 'application/json',
      headers: { 'Access-Control-Allow-Origin': '*' },
    });
  });
  assert.equal(post({ action: 'status', key: 'wrong' }).unauthorized, true);
  return { adminKey, sheets, files, messages, post, send: () => gas.sendPending() };
};
