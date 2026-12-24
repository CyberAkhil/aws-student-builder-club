const $ = (selector) => document.querySelector(selector);
const staticSite = document.documentElement.hasAttribute('data-static');

if (staticSite) {
  $('.subscribe-box').remove();
  $('footer a[href="/admin"]').remove();
  $('#contact p').textContent = 'Explore the three domains and see what you need to apply.';
  for (const button of document.querySelectorAll('[data-join]')) {
    button.lastChild.textContent = 'How to join';
  }
}

const modal = $('dialog');
function openPanel(tag, title, content) {
  $('#tag').textContent = tag;
  $('#title').textContent = title;
  $('#detail').innerHTML = content;
  modal.showModal();
  modal.scrollTop = 0;
}
$('.close').onclick = () => modal.close();

function toggleMenu(open) {
  $('nav').classList.toggle('open', open);
  $('#menu').setAttribute('aria-expanded', String(open));
  $('#menu img').src = open ? 'icons/x.svg' : 'icons/menu.svg';
  $('#menu').setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
}
$('#menu').onclick = () => toggleMenu(!$('nav').classList.contains('open'));
document.addEventListener('click', (e) => {
  if ($('nav').classList.contains('open') && !e.target.closest('#menu')) toggleMenu(false);
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') toggleMenu(false);
});
function highlight() {
  document
    .querySelectorAll('nav a')
    .forEach((a) => a.classList.toggle('active', a.hash === (location.hash || '#home')));
}
window.addEventListener('hashchange', highlight);
highlight();
$('#domains').innerHTML = domains
  .map(
    ([icon, name, project]) =>
      `<article><img class="icon" src="icons/${icon}.svg" alt=""><h3>${name}</h3><p>${project}</p></article>`,
  )
  .join('');
