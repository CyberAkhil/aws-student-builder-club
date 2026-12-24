function showApplication() {
  if (staticSite) {
    openPanel(
      'Recruitment',
      'How to join',
      `<p>Choose a domain: Technical, Social Media or Content Writer.</p>
       <p>Students in years 1–4 need their enrollment number, branch, email, phone number and a PDF resume up to 5 MB.</p>
       <p>This preview does not accept applications. Submissions require the club server.</p>
       <a class="primary" href="#about">Explore domains</a>`,
    );
    $('#detail a').onclick = () => modal.close();
    return;
  }
  if (location.protocol === 'file:') {
    openPanel(
      'Recruitment',
      'Open the club server',
      `<p>Run Start-Club.cmd from the project folder to enable applications.</p>
      <a class="primary" href="http://127.0.0.1:8765/#apply">Open application</a>`,
    );
    return;
  }
  openPanel('Recruitment', 'Apply to the club', $('#application-template').innerHTML);
  const form = $('#detail form');
  for (const [, name] of domains) form.elements.domain.add(new Option(name, name));
  const submit = form.querySelector('button');
  const token = crypto.randomUUID();
  form.onsubmit = async (e) => {
    e.preventDefault();
    if (submit.disabled) return;
    const payload = new FormData(form);
    payload.set('token', token);
    const alert = form.querySelector('[role="alert"]');
    alert.textContent = '';
    const resume = form.elements.resume.files[0];
    if (!resume || !/\.pdf$/i.test(resume.name) || !resume.size || resume.size > 5 * 1024 * 1024) {
      alert.textContent = 'Choose a PDF up to 5 MB.';
      return;
    }
    submit.textContent = 'Submitting…';
    for (const field of form.elements) field.disabled = true;
    try {
      const response = await fetch('/api/applications', {
        method: 'POST',
        body: payload,
        signal: AbortSignal.timeout(60000),
      });
      if (response.status === 413) {
        alert.textContent = 'Choose a PDF up to 5 MB.';
        return;
      }
      const result = await response.json();
      if (!response.ok || !result.saved) {
        alert.textContent = result.error || 'Could not save your application. Please try again.';
        return;
      }
      if (!form.isConnected || !modal.open) return;
      $('#title').textContent = 'Application received';
      $('#detail').innerHTML =
        '<p>Your application has been saved. Your reference number is <bdi></bdi>.</p><a class="primary" href="#events">Explore events</a>';
      $('#detail bdi').textContent = result.id;
      $('#detail a').onclick = () => modal.close();
      $('#detail a').focus();
    } catch {
      alert.textContent = 'Could not confirm your submission. Check the connection and retry here.';
    } finally {
      for (const field of form.elements) field.disabled = false;
      submit.textContent = 'Submit application';
    }
  };
}
document.querySelectorAll('[data-join]').forEach((button) => (button.onclick = showApplication));
if (location.hash === '#apply') showApplication();
