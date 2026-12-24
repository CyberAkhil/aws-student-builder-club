function showApplication() {
  if (staticSite) {
    openPanel(
      'Recruitment',
      'How to join',
      `<p>Choose a domain: Technical, Social Media or Content Writer.</p>
       <p>Students in years 1–4 need their enrollment number, branch, email, phone number and a PDF resume up to 5 MB.</p>
       <p>Applications are not open yet.</p>
       <a class="primary" href="#about">Explore domains</a>`,
    );
    $('#detail a').onclick = () => modal.close();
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
      const result = await requestClub('apply', {
        ...Object.fromEntries(payload),
        resume: await readPdf(resume),
      });
      if (!result.saved) throw new Error('Application was not saved.');
      if (!form.isConnected || !modal.open) return;
      $('#title').textContent = 'Application received';
      $('#detail').innerHTML =
        '<p>Your application has been saved. Your reference number is <bdi></bdi>.</p><a class="primary" href="#events">Explore events</a>';
      $('#detail bdi').textContent = result.id;
      $('#detail a').onclick = () => modal.close();
      $('#detail a').focus();
    } catch (error) {
      alert.textContent =
        error.message || 'Could not confirm your submission. Check the connection and retry here.';
    } finally {
      for (const field of form.elements) field.disabled = false;
      submit.textContent = 'Submit application';
    }
  };
}
document.querySelectorAll('[data-join]').forEach((button) => (button.onclick = showApplication));
if (location.hash === '#apply') showApplication();
