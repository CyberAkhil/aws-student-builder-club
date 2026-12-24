const $ = (s) => document.querySelector(s);
const editor = $('#publish');
const notice = (text) => ($('#notice').textContent = text);
async function api(path, data) {
  const response = await fetch(
    '/api/' + path,
    data
      ? {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(data),
        }
      : {},
  );
  if (response.status === 401) {
    $('#login').hidden = false;
    $('#panel').hidden = $('#logout').hidden = true;
    throw new Error(path === 'admin/login' ? 'Invalid admin key.' : '');
  }
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'Request failed');
  return result;
}
async function refreshStatus() {
  const info = await api('admin/status');
  $('#panel').hidden = $('#logout').hidden = false;
  $('#login').hidden = true;
  $('#sender').textContent = info.mail
    ? 'SMTP configured. Accepted means handed to the mail server.'
    : 'Sender not configured. Messages are queued until SMTP is set up.';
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
  const data = await api('events');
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
      const reply = await api(
        form === editor ? 'admin/events' : 'admin/login',
        Object.fromEntries(new FormData(form)),
      );
      if (form !== editor) form.reset();
      resetEditor();
      notice(reply.message || '');
      await refresh();
    } catch (err) {
      notice(err.message || 'Please sign in again.');
    } finally {
      button.disabled = false;
    }
  };
}
$('#reset').onclick = resetEditor;
$('#logout').onclick = async () => {
  await api('admin/logout', {});
  location.reload();
};
$('#retry').onclick = async () => {
  await api('admin/retry', {});
  await refreshStatus();
};
refresh().catch((err) => notice(err.message));
setInterval(() => {
  if (!$('#panel').hidden) refreshStatus().catch((err) => notice(err.message));
}, 10000);
