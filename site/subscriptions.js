async function postMail(path, data) {
  const response = await fetch('/api/' + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  const result = await response.json();
  if (!response.ok) throw Error(result.error || 'Unable to save. Please retry.');
  return result;
}
$('#subscribe').onclick = () => {
  openPanel(
    'Event updates',
    'Subscribe by email',
    `<p>Get an email when the club publishes or changes an event. Confirm your address before receiving updates. Unsubscribe anytime.</p>
    <form method="post"><label>Email<input name="email" type="email" required maxlength="254" autocomplete="email"></label>
    <p role="status"></p><button class="primary">Subscribe</button></form>`,
  );
  const form = $('#detail form');
  form.onsubmit = async (e) => {
    e.preventDefault();
    const button = form.querySelector('button');
    button.disabled = true;
    try {
      const result = await postMail('subscribe', { email: form.elements.email.value });
      form.textContent = result.mail
        ? 'Request saved. Check your inbox for a confirmation link if you’re new.'
        : 'Request saved. Email delivery is not configured yet. Your confirmation will be queued.';
    } catch (err) {
      form.querySelector('p').textContent = 'Check your email address and try again.';
      button.disabled = false;
    }
  };
};
const link = location.hash.match(/^#(confirm|unsubscribe)=([A-Za-z0-9_-]+)$/);
if (link) {
  const action = link[1];
  const confirm = action === 'confirm';
  openPanel(
    'Event updates',
    confirm ? 'Confirm subscription' : 'Unsubscribe from updates',
    '<button class="primary">' + (confirm ? 'Confirm my email' : 'Stop event emails') + '</button>',
  );
  const area = $('#detail');
  area.querySelector('button').onclick = async () => {
    try {
      await postMail('subscription', { action, token: link[2] });
      area.textContent = confirm
        ? 'You’re subscribed to event updates.'
        : 'You have been unsubscribed.';
      history.replaceState({}, '', location.pathname);
    } catch {
      area.textContent =
        'Unable to process this link. Check your connection or request a new link.';
    }
  };
}
