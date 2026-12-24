// Run setup once from the Apps Script editor, then deploy as a web app.
const WEBSITE = 'https://cyberakhil.github.io/aws-student-builder-club/';
const HEADERS = {
  Applications: [
    'ID',
    'Submitted (IST)',
    'Name',
    'Email',
    'Club domain',
    'Enrollment number',
    'Year of study',
    'Branch',
    'Phone',
    'Resume',
    'Request ID',
  ],
  Events: ['ID', 'Title', 'Category', 'Starts (IST)', 'Minutes', 'Location', 'Description'],
  Subscribers: ['Email', 'Token', 'Status', 'Requested'],
  Outbox: ['Recipient', 'Subject', 'Body', 'Status', 'Attempts', 'Event ID'],
};

function setup() {
  const props = PropertiesService.getScriptProperties();
  if (!props.getProperty('SHEET_ID')) {
    const book = SpreadsheetApp.create('AWS Student Builder Club - SATI');
    book.setSpreadsheetTimeZone('Asia/Kolkata');
    book.getSheets()[0].setName('Applications');
    props.setProperty('SHEET_ID', book.getId());
  }
  if (!props.getProperty('FOLDER_ID')) {
    props.setProperty('FOLDER_ID', DriveApp.createFolder('SATI Club - Private resumes').getId());
  }
  if (!props.getProperty('ADMIN_KEY')) props.setProperty('ADMIN_KEY', Utilities.getUuid());
  const book = SpreadsheetApp.openById(props.getProperty('SHEET_ID'));
  for (const [name, headers] of Object.entries(HEADERS)) {
    const sheet = book.getSheetByName(name) || book.insertSheet(name);
    if (sheet.getLastRow()) continue;
    sheet.appendRow(headers);
    sheet.setFrozenRows(1);
    sheet
      .getRange(1, 1, 1, headers.length)
      .setBackground('#101d32')
      .setFontColor('#ffb43b')
      .setFontWeight('bold');
    sheet.setColumnWidths(1, headers.length, 170);
  }
  if (!ScriptApp.getProjectTriggers().some((t) => t.getHandlerFunction() === 'sendPending')) {
    ScriptApp.newTrigger('sendPending').timeBased().everyMinutes(5).create();
  }
  console.log(book.getUrl());
}

function sheet_(name) {
  const id = PropertiesService.getScriptProperties().getProperty('SHEET_ID');
  return SpreadsheetApp.openById(id).getSheetByName(name);
}
function rows_(sheet) {
  return sheet.getDataRange().getDisplayValues().slice(1);
}
function write_(sheet, values, row = sheet.getLastRow() + 1) {
  // Preserve leading zeroes and keep user input out of spreadsheet formulas.
  const text = values.map((value) => String(value).replace(/^([=+@-])/, "'$1"));
  sheet.getRange(row, 1, 1, text.length).setNumberFormat('@').setValues([text]);
}
function json_(data) {
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(
    ContentService.MimeType.JSON,
  );
}
function doGet() {
  const events = rows_(sheet_('Events')).map(
    ([id, title, category, starts, duration, venue, description]) => ({
      id,
      title,
      category,
      starts,
      duration: Number(duration),
      venue,
      description,
    }),
  );
  return json_({ events: events.sort((a, b) => a.starts.localeCompare(b.starts)) });
}
function doPost(e) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) return json_({ error: 'Please retry in a few seconds.' });
  try {
    const data = JSON.parse(e.postData.contents);
    switch (data.action) {
      case 'apply':
        return json_(apply_(data));
      case 'subscribe':
        return json_(subscribe_(data.email));
      case 'confirm':
      case 'unsubscribe':
        return json_(preference_(data));
      default:
        return json_(admin_(data));
    }
  } catch (err) {
    console.error(err.message);
    return json_({ error: 'Could not save the request. Please try again.' });
  } finally {
    lock.releaseLock();
  }
}
function validEmail_(email) {
  return (
    typeof email === 'string' &&
    email.length <= 254 &&
    /^[a-z0-9._%+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(email)
  );
}
function validText_(text, limit) {
  return typeof text === 'string' && text.trim() && text.length <= limit && !/[\r\n]/.test(text);
}
function apply_(data) {
  const { name, email, phone, enrollment, branch, year, domain, token, resume } = data;
  if (
    !validText_(name, 70) ||
    !validEmail_(email) ||
    !validText_(branch, 100) ||
    !/^[A-Za-z0-9][A-Za-z0-9 ./_-]{0,39}$/.test(enrollment || '') ||
    !/^\+?[0-9 ()-]{7,24}$/.test(phone || '') ||
    !/^\d{7,15}$/.test(phone.replace(/\D/g, '')) ||
    !['1st year', '2nd year', '3rd year', '4th year'].includes(year) ||
    !['Technical', 'Social Media', 'Content Writer'].includes(domain) ||
    !/^[a-f0-9-]{36}$/.test(token || '')
  )
    return { error: 'Check your application details and phone number.' };
  if (typeof resume !== 'string' || !resume.startsWith('JVBERi0') || resume.length > 6990508)
    return { error: 'Attach a PDF up to 5 MB.' };
  const bytes = Utilities.base64Decode(resume);
  if (
    bytes.length > 5242880 ||
    !Utilities.newBlob(bytes.slice(-1024)).getDataAsString().includes('%%EOF')
  )
    return { error: 'Invalid PDF.' };
  const sheet = sheet_('Applications');
  const previous = rows_(sheet).find((row) => row[10] === token);
  if (previous) return { saved: true, id: previous[0] };
  const id = Utilities.getUuid().slice(0, 12);
  const folder = DriveApp.getFolderById(
    PropertiesService.getScriptProperties().getProperty('FOLDER_ID'),
  );
  const file = folder.createFile(Utilities.newBlob(bytes, 'application/pdf', id + '.pdf'));
  const stamp = Utilities.formatDate(new Date(), 'Asia/Kolkata', 'yyyy-MM-dd HH:mm:ss');
  write_(sheet, [
    id,
    stamp,
    name,
    email,
    domain,
    enrollment,
    year,
    branch,
    phone,
    file.getUrl(),
    token,
  ]);
  return { saved: true, id };
}

function subscribe_(address) {
  if (!validEmail_(address)) return { error: 'Check your email address.' };
  const email = address.toLowerCase();
  const sheet = sheet_('Subscribers');
  const rows = rows_(sheet);
  const index = rows.findIndex((row) => row[0] === email);
  const old = rows[index];
  if (old && (old[2] === 'confirmed' || Date.now() - Number(old[3]) < 600000))
    return { mail: true };
  const token = old ? old[1] : Utilities.getUuid();
  write_(sheet, [email, token, 'waiting', Date.now()], old ? index + 2 : sheet.getLastRow() + 1);
  write_(sheet_('Outbox'), [
    email,
    'Confirm AWS Student Builder Club updates',
    'Confirm your subscription to SATI event emails:\n' +
      WEBSITE +
      '#confirm=' +
      token +
      '\n\nIgnore this email if you did not request it.',
    'pending',
    0,
    '',
  ]);
  return { mail: true };
}

function preference_({ action, token }) {
  if (!token) return { error: 'Invalid link.' };
  const sheet = sheet_('Subscribers');
  const rows = rows_(sheet);
  const index = rows.findIndex((row) => row[1] === token);
  if (index < 0) return { error: 'Invalid link.' };
  if (action === 'confirm') sheet.getRange(index + 2, 3).setValue('confirmed');
  else {
    const queue = sheet_('Outbox');
    rows_(queue).forEach(([email], i) => {
      if (email === rows[index][0]) queue.getRange(i + 2, 1, 1, 6).clearContent();
    });
    sheet.deleteRow(index + 2);
  }
  return { ok: true };
}
function admin_(data) {
  const key = PropertiesService.getScriptProperties().getProperty('ADMIN_KEY');
  if (!key || data.key !== key) return { error: 'Invalid admin key.', unauthorized: true };
  if (data.action === 'saveEvent') return saveEvent_(data);
  const queue = sheet_('Outbox');
  const counts = { pending: 0, failed: 0, accepted: 0 };
  rows_(queue).forEach((row, i) => {
    if (data.action === 'retry' && row[3] === 'failed') {
      queue.getRange(i + 2, 4, 1, 2).setValues([['pending', 0]]);
      row[3] = 'pending';
    }
    if (row[3] in counts) counts[row[3]]++;
  });
  const rows = rows_(sheet_('Subscribers'));
  const subscribers = rows.filter((row) => row[2] === 'confirmed').length;
  return { subscribers, waiting: rows.length - subscribers, queue: counts };
}
function saveEvent_(data) {
  const { title, venue, description, category, date, time, duration } = data;
  const starts = date + 'T' + time;
  const start = new Date(starts + ':00+05:30');
  if (
    !validText_(title, 90) ||
    !validText_(category, 32) ||
    !validText_(venue, 120) ||
    typeof description !== 'string' ||
    description.length > 650 ||
    !Number.isInteger(Number(duration)) ||
    duration < 10 ||
    duration > 720 ||
    !(start > new Date()) ||
    Utilities.formatDate(start, 'Asia/Kolkata', "yyyy-MM-dd'T'HH:mm") !== starts
  )
    return { error: 'Enter a future event in IST with a valid title, location and duration.' };
  const sheet = sheet_('Events');
  const events = rows_(sheet);
  const index = events.findIndex((row) => row[0] === data.id);
  if (data.id && index < 0) return { error: 'Event not found.' };
  if (events.some((row) => row[1] === title && row[3] === starts && row[0] !== data.id))
    return { error: 'Event already exists.' };
  const id = data.id || Utilities.getUuid();
  const record = [id, title, category, starts, String(duration), venue, description];
  if (JSON.stringify(events[index]) === JSON.stringify(record))
    return { message: 'No changes. No emails queued.' };
  write_(sheet, record, index < 0 ? sheet.getLastRow() + 1 : index + 2);
  const queue = sheet_('Outbox');
  rows_(queue).forEach((row, i) => {
    if (row[5] === id && row[3] !== 'accepted') queue.getRange(i + 2, 4).setValue('cancelled');
  });
  const subject = (data.id ? 'Updated event: ' : 'New event: ') + title;
  const details = [
    subject,
    category,
    date + ' ' + time + ' IST (' + duration + ' min)',
    venue,
    description,
    WEBSITE + '#events',
  ].join('\n');
  const confirmed = rows_(sheet_('Subscribers')).filter((row) => row[2] === 'confirmed');
  for (const [email, token] of confirmed) {
    write_(queue, [
      email,
      subject,
      details + '\n\nUnsubscribe: ' + WEBSITE + '#unsubscribe=' + token,
      'pending',
      0,
      id,
    ]);
  }
  return { message: 'Event saved. ' + confirmed.length + ' email(s) queued.' };
}

// The time trigger sends a small batch so form requests are not blocked by a large mailing list.
function sendPending() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(2000)) return;
  try {
    const sheet = sheet_('Outbox');
    let remaining = Math.min(10, MailApp.getRemainingDailyQuota());
    for (const [i, row] of rows_(sheet).entries()) {
      if (!remaining) break;
      const [email, subject, body, status, tries] = row;
      if (status !== 'pending') continue;
      let next = 'accepted';
      try {
        MailApp.sendEmail(email, subject, body);
      } catch (err) {
        next = Number(tries) >= 4 ? 'failed' : 'pending';
      }
      sheet.getRange(i + 2, 4, 1, 2).setValues([[next, Number(tries) + 1]]);
      remaining--;
    }
  } finally {
    lock.releaseLock();
  }
}
