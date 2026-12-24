const detailsLink =
  '<span class="details">Details <img class="icon" src="icons/arrow-right.svg" alt=""></span>';
function escapeText(value) {
  const node = document.createElement('span');
  node.textContent = value;
  return node.innerHTML;
}
function icsText(value) {
  return value.replace(/([\\,;])/g, '\\$1').replace(/\r?\n/g, '\\n');
}
const utc = (d) => d.toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
const localTime = (d) =>
  d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' });

const previewSize = 3;
const covers = [0, 7, 8, 1, 3, 6].map((i) => photos[i]);

function calendarLink(event, start, end, sample) {
  const calendar = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//SATI//AWS Student Builder Club//EN',
    'BEGIN:VEVENT',
    'UID:' + event.id + '@sati-cloud-club',
    'DTSTAMP:' + utc(new Date()),
    'DTSTART:' + utc(start),
    'DTEND:' + utc(end),
    'SUMMARY:' + (sample ? '[Sample] ' : '') + icsText(event.title),
    'LOCATION:' + icsText(event.venue),
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ].join('\r\n');

  return `<a class="primary" download="club-${event.id}.ics" href="data:text/calendar;charset=utf-8,${encodeURIComponent(calendar)}">
    <img class="icon" src="icons/calendar-plus.svg" alt="">Add to calendar
  </a>`;
}

function eventCard(event, index, sample) {
  // Always interpret the club schedule in IST, even on devices in another timezone.
  const start = new Date(event.starts + ':00+05:30');
  const end = new Date(start.getTime() + event.duration * 60000);
  const past = !sample && end < new Date();
  const month = start.toLocaleDateString('en-US', { month: 'short', timeZone: 'Asia/Kolkata' });
  const day = Number(event.starts.slice(8, 10));
  const year = event.starts.slice(0, 4);
  const room = escapeText(event.venue);
  const category = escapeText(event.category);
  const title = escapeText(event.title);
  const card = document.createElement('button');
  card.className = 'card';
  const cover = covers[index % covers.length];
  card.innerHTML = `
      <div class="banner">
        <img src="${cover}" alt="">
        <time><small>${month}</small>${day}</time>
      </div>
      <div class="body">
        <small>${category}${sample ? '' : ' · ' + year}</small>
        <h3>${title}</h3>
        <p class="meta">
          <span><img class="icon" src="icons/clock.svg" alt="">${localTime(start)} IST</span>
          <span><img class="icon" src="icons/map-pin.svg" alt="">${room}</span>
        </p>
        ${detailsLink}
      </div>`;
  card.onclick = () => {
    const download = past ? '' : calendarLink(event, start, end, sample);
    openPanel(
      (sample ? 'Sample ' : '') + event.category,
      event.title,
      `
        <p>${day} ${month} ${year} · ${localTime(start)} – ${localTime(end)} IST</p>
        <p>${room}</p><p>${escapeText(event.description)}</p>${download}`,
    );
  };
  return { card, past };
}

function renderCalendar(published) {
  const sample = published.length === 0;
  const upcoming = [];
  const pastEvents = [];
  const list = sample ? sampleEvents : published;
  list.forEach((event, index) => {
    const { card, past } = eventCard(event, index, sample);
    if (past) pastEvents.push(card);
    else upcoming.push(card);
  });
  $('#cards').replaceChildren(...upcoming);
  $('#recaps').replaceChildren(...(pastEvents.length ? pastEvents.reverse() : recapCards));
  $('#past>p').hidden = pastEvents.length > 0;
  $('#empty-events').textContent = 'No upcoming events yet. Subscribe for the next announcement.';
  $('#empty-events').hidden = upcoming.length > 0;
  $('#events').dataset.label = sample ? 'Sample calendar · 2027 · IST' : 'Club calendar · IST';
  setExpanded($('#more').getAttribute('aria-expanded') === 'true');
  selectEventTab($('#events [aria-selected="true"]'));
}
async function loadCalendar() {
  try {
    const res = await fetch('/api/events');
    if (!res.ok) throw new Error();
    renderCalendar((await res.json()).events);
  } catch {
    $('#empty-events').hidden = false;
    $('#empty-events').textContent = 'Could not load events. Please reload the page.';
  }
}

function setExpanded(expanded) {
  const button = $('#more');
  button.setAttribute('aria-expanded', String(expanded));
  button.querySelector('span').textContent = expanded ? 'Show fewer' : 'View all events';
  Array.from($('#cards').children)
    .slice(previewSize)
    .forEach((card) => (card.hidden = !expanded));
}
$('#more').onclick = () => setExpanded($('#more').getAttribute('aria-expanded') !== 'true');

const recapCards = sampleRecaps.map(({ title, date, images, recap, reviews }) => {
  const card = document.createElement('button');
  card.className = 'card';
  card.innerHTML = `<div class="banner"><img src="${photos[images[0]]}" alt=""></div>
    <div class="body"><small>${date}</small><h3>${title}</h3>
    <p>“${reviews[0]}”</p><strong class="meta"><span><img class="icon" src="icons/images.svg" alt="">${images.length} photos</span><span><img class="icon" src="icons/message-square-text.svg" alt="">${reviews.length} reviews</span></strong>${detailsLink}</div>`;
  card.onclick = () => {
    openPanel(
      'Sample · ' + date,
      title,
      `<p>${recap}</p>
      <img id="slide" alt="">
      <div class="controls"><button aria-label="Previous photo"><img class="icon" src="icons/chevron-left.svg" alt=""></button>
      <div aria-live="polite" id="count"></div><button aria-label="Next photo"><img class="icon" src="icons/chevron-right.svg" alt=""></button></div>
      <h3>Student reviews (sample)</h3>
      ${reviews.map((review, i) => `<blockquote>“${review}”<small>Attendee ${i + 1}</small></blockquote>`).join('')}`,
    );
    let n = 0;
    function show(step) {
      n = (n + step + images.length) % images.length;
      $('#slide').src = photos[images[n]];
      $('#slide').alt = title + ' illustrative stock photo ' + (n + 1);
      $('#count').textContent = 'Stock photo ' + (n + 1) + ' of ' + images.length;
    }
    $('.controls button').onclick = () => show(-1);
    $('.controls button:last-child').onclick = () => show(1);
    show(0);
  };
  return card;
});

const eventTabs = [...document.querySelectorAll('#events [role="tab"]')];
function selectEventTab(selected) {
  const upcoming = selected.id === 'upcoming-tab';
  $('#more').hidden = !upcoming || $('#cards').children.length <= previewSize;
  $('#events .kicker').textContent = upcoming ? $('#events').dataset.label : 'Club memories';
  for (const tab of eventTabs) {
    const active = tab === selected;
    tab.setAttribute('aria-selected', String(active));
    tab.tabIndex = active ? 0 : -1;
    document.getElementById(tab.getAttribute('aria-controls')).hidden = !active;
  }
}
eventTabs.forEach((tab, index) => {
  tab.onclick = () => selectEventTab(tab);
  tab.onkeydown = (e) => {
    const target = { Home: 0, End: 1, ArrowLeft: 1 - index, ArrowRight: 1 - index }[e.key];
    if (target === undefined) return;
    e.preventDefault();
    selectEventTab(eventTabs[target]);
    eventTabs[target].focus();
  };
});

if (staticSite || location.protocol === 'file:') renderCalendar([]);
else {
  loadCalendar();
  window.addEventListener('focus', () => {
    if (!modal.open) loadCalendar();
  });
}
