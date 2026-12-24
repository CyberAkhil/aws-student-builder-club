const $ = (s) => document.querySelector(s);
const editor = $('#publish');
const notice = (text) => ($('#notice').textContent = text);
// The key stays in this tab's memory and is cleared on reload.
let adminKey = '';
async function adminRequest(action, data = {}) {
  try {
    return await requestClub(action, { ...data, key: adminKey });
  } catch (error) {
    if (error.unauthorized) {
      adminKey = '';
      $('#login').hidden = false;
      $('#panel').hidden = $('#logout').hidden = true;
    }
    throw error;
  }
}
async function refreshStatus() {
  const info = await adminRequest('status');
  $('#panel').hidden = $('#logout').hidden = false;
  $('#login').hidden = true;
  $('#sender').textContent = 'Google Mail processes queued messages every five minutes.';
  const q = info.queue;
  $('#stats').textContent =
    `${info.subscribers} confirmed · ${info.waiting} awaiting confirmation · ${q.pending || 0} queued · ${q.accepted || 0} accepted · ${q.failed || 0} failed`;
  $('#retry').hidden = !q.failed;
}
function resetEditor() {
  editor.reset();
  editor.elements.namedItem('id').value = '';
  $('#edit-title').textContent = 'New event';
}
async function refresh() {
  await refreshStatus();
  const data = await requestClub('events');
  $('#list').textContent = data.events.length ? '' : 'No events published yet.';
  for (const item of data.events) {
    const article = document.createElement('article');
    article.innerHTML = '<div class="row"><h3></h3><button>Edit</button></div><p></p>';
    article.querySelector('h3').textContent = item.title;
    article.querySelector('p').textContent = item.starts.replace('T', ' ') + ' IST · ' + item.venue;
    article.querySelector('button').onclick = () => {
      const [date, time] = item.starts.split('T');
      for (const [key, value] of Object.entries({ ...item, date, time })) {
        const field = editor.elements.namedItem(key);
        if (field) field.value = value;
      }
      $('#edit-title').textContent = 'Edit event';
      notice('');
      $('#editor').scrollIntoView();
    };
    $('#list').append(article);
  }
}
for (const form of document.forms) {
  form.onsubmit = async (e) => {
    e.preventDefault();
    const button = form.querySelector('button');
    button.disabled = true;
    try {
      const fields = Object.fromEntries(new FormData(form));
      let message = '';
      if (form === editor) {
        const reply = await adminRequest('saveEvent', fields);
        message = reply.message;
      } else {
        adminKey = fields.key.trim();
        form.reset();
      }
      resetEditor();
      notice(message);
      await refresh();
    } catch (err) {
      notice(err.message || 'Please sign in again.');
    } finally {
      button.disabled = false;
    }
  };
}
$('#reset').onclick = resetEditor;
$('#logout').onclick = () => location.reload();
$('#retry').onclick = async () => {
  try {
    await adminRequest('retry');
    await refreshStatus();
  } catch (error) {
    notice(error.message);
  }
};
if (staticSite) notice('Connect the Apps Script web app first.');
