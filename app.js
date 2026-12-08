// Matinee: a free streaming app for public-domain classics. All state lives in localStorage.
const ALL = CATALOG.flatMap(r => r.items);
const byId = Object.fromEntries(ALL.map(m => [m.id, m]));
const store = {
  get: (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set: (k, v) => localStorage.setItem(k, JSON.stringify(v)),
};
const list = () => store.get('mylist', []);
const progress = () => store.get('progress', {});   // id -> { part, t, frac, at }
const started = p => !!p && (p.t > 5 || p.part > 0) && p.frac < 0.97;   // watched a bit, not finished
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
let view = 'home';

function tile(m) {
  const p = progress()[m.id];
  const bar = started(p) ? `<div class="bar" style="width:${Math.round(p.frac * 100)}%"></div>` : '';
  return `<button class="tile" data-id="${m.id}"><div class="art"><img loading="lazy" src="posters/${m.id}.jpg" alt=""><div class="ov"><b>${esc(m.title)}</b><i>${m.year || ""}</i></div>${bar}</div></button>`;
}
const row = (name, items) => items.length ? `<section class="row"><h2>${esc(name)}</h2><div class="strip">${items.map(tile).join('')}</div></section>` : '';

function continueItems() {
  const p = progress();
  return Object.keys(p).filter(id => byId[id] && started(p[id]))
    .sort((a, b) => p[b].at - p[a].at).map(id => byId[id]);
}

function hero(m) {
  const p = progress()[m.id];
  $('#hero').style.backgroundImage = `url("hero/${m.id}.jpg")`;
  $('#hero').innerHTML = `<div><h1>${esc(m.title)}</h1><div class="meta">${m.year || ''} · Free · Public domain</div>
    <p>${esc(m.desc || '')}</p><div class="btns"><button class="play" data-play="${m.id}">▶ ${started(p) ? 'Resume' : 'Play'}</button>
    <button class="ghost" data-info="${m.id}">More info</button></div></div>`;
}

function render() {
  const q = $('#q').value.trim().toLowerCase();
  $('#hero').hidden = !!q || view !== 'home';
  if (q) {
    const hits = ALL.filter(m => (m.title + ' ' + m.year + ' ' + m.desc).toLowerCase().includes(q));
    $('#rows').innerHTML = row(`Results for "${q}"`, hits) || `<p class="empty">No movies match "${esc(q)}".</p>`;
  } else if (view === 'list') {
    $('#rows').innerHTML = row('My List', list().map(id => byId[id]).filter(Boolean)) ||
      '<p class="empty">Your list is empty. Tap a movie, then "+ My List".</p>';
  } else {
    const cont = continueItems();
    hero(cont[0] || ALL[Math.floor(Date.now() / 864e5) % ALL.length]);   // a new featured movie each day
    $('#rows').innerHTML = row('Continue watching', cont) + row('My List', list().map(id => byId[id]).filter(Boolean)) +
      CATALOG.map(r => row(r.name, r.items)).join('');
  }
}

function openDetail(id) {
  const m = byId[id], inList = list().includes(id), p = progress()[id];
  $('#detail .sheet-art').style.backgroundImage = `url("hero/${m.id}.jpg")`;
  $('#detail .sheet-body').innerHTML = `<h2>${esc(m.title)}</h2>
    <div class="meta">${m.year || ''}${m.runtime ? ' · ' + esc(m.runtime) : ''} · ${CATALOG.find(r => r.items.includes(m)).name}</div>
    <div class="btns"><button class="play" data-play="${id}">▶ ${started(p) ? 'Resume' : 'Play'}</button>
    <button class="ghost" data-mylist="${id}">${inList ? '✓ In My List' : '+ My List'}</button></div>
    <p>${esc(m.desc || 'A public-domain classic.')}</p>
    <div class="lic">Public domain · <a href="https://archive.org/details/${m.id}" target="_blank" rel="noopener">Source: Internet Archive</a></div>`;
  $('#detail').hidden = false;
}

const video = $('#video');
let playing = null;
function play(id) {
  const m = byId[id], p = progress()[id];
  playing = { m, part: p && p.frac < 0.97 ? p.part || 0 : 0 };
  $('#detail').hidden = true;
  $('#player .ptitle').textContent = m.title;
  $('#player').hidden = false;
  load(p && p.frac < 0.97 ? p.t : 0);
}
function load(t) {
  video.src = playing.m.srcs[playing.part];
  video.onloadedmetadata = () => { if (t > 5 && t < video.duration - 10) video.currentTime = t; video.play().catch(() => {}); };
}
function save() {
  if (!playing || !video.duration) return;
  const parts = playing.m.srcs.length;
  const all = progress();
  all[playing.m.id] = { part: playing.part, t: video.currentTime, frac: (playing.part + video.currentTime / video.duration) / parts, at: Date.now() };
  store.set('progress', all);
}
video.addEventListener('timeupdate', () => { if (Math.floor(video.currentTime) % 5 === 0) save(); });
video.addEventListener('pause', save);
video.addEventListener('ended', () => {
  if (playing.part + 1 < playing.m.srcs.length) { playing.part++; load(0); } else save();
});
function closePlayer() {
  save(); video.pause(); video.removeAttribute('src'); video.load();
  $('#player').hidden = true; playing = null; render();
}

document.addEventListener('click', e => {
  const t = e.target.closest('[data-id],[data-play],[data-info],[data-mylist],.tab,.x,.back');
  if (!t) { if (e.target.id === 'detail') $('#detail').hidden = true; return; }
  if (t.dataset.play) play(t.dataset.play);
  else if (t.dataset.info || t.dataset.id) openDetail(t.dataset.info || t.dataset.id);
  else if (t.dataset.mylist) {
    const id = t.dataset.mylist, l = list();
    store.set('mylist', l.includes(id) ? l.filter(x => x !== id) : [id, ...l]);
    openDetail(id); render();
  } else if (t.classList.contains('tab')) {
    view = t.dataset.view; $('#q').value = '';
    document.querySelectorAll('.tab').forEach(b => b.classList.toggle('on', b === t));
    render(); scrollTo(0, 0);
  } else if (t.classList.contains('x')) $('#detail').hidden = true;
  else if (t.classList.contains('back')) closePlayer();
});
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  if (!$('#player').hidden) closePlayer(); else $('#detail').hidden = true;
});
$('#q').addEventListener('input', render);
render();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
