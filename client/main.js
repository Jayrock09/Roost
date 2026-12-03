// Roost client: home screen, game screen, link sharing. One bundle serves every game link.
import { GAMES, GAME_LIST, createGame, encodeState, decodeState, canMove, mySide, claim, newId, status } from '../shared/core.js';
import { logo } from '../shared/brand.js';
import { c4Controller } from './c4.js';
import { checkersController } from './checkers.js';
import { poolController } from './pool.js';
import { sfx, unlock } from './audio.js';
import { uploadPreview } from './preview-upload.js';

/* global __STANDALONE__ */
const STANDALONE = typeof __STANDALONE__ !== 'undefined' && __STANDALONE__;
const CONTROLLERS = { c4: c4Controller, checkers: checkersController, pool: poolController };

// ---------- identity (who am I in this chat?) ----------
const store = {
  get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } },
};
const me = store.get('roost.id') || (() => { const id = newId(); store.set('roost.id', id); return id; })();

// ---------- tiny router (history API on the server build, in-memory when standalone) ----------
const app = document.getElementById('app');
let memPath = '/';
const here = () => (STANDALONE ? memPath : location.pathname + location.search);
function go(path, replace = false) {
  if (STANDALONE) { memPath = path; render(); return; }
  history[replace ? 'replaceState' : 'pushState'](null, '', path);
  render();
}
window.addEventListener('popstate', render);
document.addEventListener('click', (e) => {
  const a = e.target.closest?.('a[data-link]');
  if (a) { e.preventDefault(); go(a.getAttribute('href')); }
});

let toastTimer;
function toast(msg) {
  let t = document.querySelector('.toast');
  if (!t) { t = document.createElement('div'); t.className = 'toast'; document.body.appendChild(t); }
  t.textContent = msg; t.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 2600);
}

const ICON = {
  link: '<svg viewBox="0 0 24 24"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/></svg>',
  back: '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>',
};

let current = null;                       // active game screen, so we can tear it down on navigation
function render() {
  current?.destroy(); current = null;
  const [path, query = ''] = here().split('?');
  const params = new URLSearchParams(query);
  let m;
  if ((m = /^\/g\/([^/]+)\/([^/]+)\/?$/.exec(path))) return gameScreen(m[1], m[2], params.has('hot'));
  if ((m = /^\/new\/([^/]+)\/?$/.exec(path)) && GAMES[m[1]]) {
    const st = createGame(m[1], me);
    return go(`/g/${m[1]}/${encodeState(st)}${params.has('hot') ? '?hot=1' : ''}`, true);
  }
  home();
}

// ---------- home ----------
function home() {
  document.title = 'Roost: mini games that live in a link';
  app.innerHTML = `<div class="shell">
  <header class="top"><div class="brand">${logo(30, 'hdr')}<span>Roost</span></div></header>
  <section class="hero">
    <h1>Mini games that live in a link.</h1>
    <p>Make a move, send the link. It unfurls into the live board in Discord, Slack, iMessage and more. Your friend taps it to play their turn.</p>
  </section>
  <div class="how"><div><b>1. Play your move</b>Pick a game and make your turn.</div><div><b>2. Send the link</b>Paste it into any chat.</div><div><b>3. They tap to reply</b>The board in the preview is the real position.</div></div>
  <section class="cards">${GAME_LIST.map((g) => `
    <article class="card">
      <div class="art">${g.render(createGame(g.id, 'x'), { portrait: false })}</div>
      <div><h3>${g.name}</h3><p>${g.tagline}</p></div>
      <div class="row">
        ${STANDALONE ? '' : `<a class="btn primary small" data-link href="/new/${g.id}" style="text-align:center">Play a friend</a>`}
        <a class="btn ${STANDALONE ? 'primary' : 'ghost'} small" data-link href="/new/${g.id}?hot=1" style="text-align:center">Pass &amp; play</a>
      </div>
    </article>`).join('')}
  </section>
  <div class="foot">${STANDALONE ? 'Offline preview: pass &amp; play on one device.' : 'No accounts, no downloads. The game is in the link.'}</div>
  </div>`;
}

// ---------- game screen ----------
function gameScreen(gameId, code, hot) {
  let base = decodeState(code);
  if (!base || base.g !== gameId) {
    app.innerHTML = `<div class="shell"><header class="top"><a data-link href="/" class="icon-btn" aria-label="Home">${ICON.back}</a></header>
      <div class="err"><h2>That game link looks broken</h2><p>It may have been cut off when it was pasted. Ask your friend to send it again, or start a new game.</p><a class="btn primary" data-link href="/" style="display:inline-block;margin-top:14px">Start a new game</a></div></div>`;
    return;
  }
  const game = GAMES[gameId];
  let pending = null;                               // my unsent move
  let previewReady = Promise.resolve(false);        // preview card upload for the pending move
  let animating = false;

  document.title = `${game.name} · Roost`;
  app.innerHTML = `<div class="shell">
    <header class="top">
      <a data-link href="/" class="icon-btn" aria-label="Home">${ICON.back}</a>
      <div class="brand">${logo(26, 'g')}<span>${game.name}</span></div>
      <div class="grow"></div>
      <button class="icon-btn" id="copy" aria-label="Copy link">${ICON.link}</button>
    </header>
    <section class="statusbar"><span class="dot"></span><div class="txt"><div class="s-title"></div><div class="s-sub"></div></div><span class="badge"></span></section>
    <main class="stage"><div id="board" class="board-host ${gameId === 'pool' ? 'wide pool' : ''}"></div></main>
    <footer class="actions" id="actions"></footer>
  </div>`;
  const $ = (s) => app.querySelector(s);
  const host = $('#board');

  const ctrl = CONTROLLERS[gameId]({
    host, hint: toast,
    onMove(next) {
      if (hot) { base = next; pending = null; syncUrl(base); refresh(); return; }
      pending = claim(next, base.t, me);
      previewReady = uploadPreview(pending);           // start now so Send can share instantly
      refresh();
    },
  });

  const shown = () => pending || base;
  const iCanPlay = () => !pending && (hot ? base.w === undefined : canMove(base, me));
  const urlFor = (st) => `${STANDALONE ? 'https://your-roost.example' : location.origin}/g/${gameId}/${encodeState(st)}`;
  function syncUrl(st) {
    if (STANDALONE) return;
    history.replaceState(null, '', `/g/${gameId}/${encodeState(st)}${hot ? '?hot=1' : ''}`);
  }

  function refresh() {
    const st = shown();
    const play = iCanPlay();
    const side = hot ? st.t : mySide(base, me);
    ctrl.set(st, { interactive: play, flip: gameId === 'checkers' && side === 1 });
    const s = status(st);
    app.querySelector('.shell').style.setProperty('--side', s.side != null ? game.sides[s.side].color : '#7c9cff');
    $('.s-title').textContent = s.text;
    $('.s-sub').textContent = s.sub || '';
    const badge = $('.badge');
    badge.className = 'badge';
    if (st.w !== undefined) { badge.textContent = st.w === 2 ? 'Draw' : (!hot && st.i[st.w] === me) ? 'You won' : 'Game over'; if (st.w !== 2) badge.classList.add('win'); }
    else if (pending) badge.textContent = 'Ready to send';
    else if (play) { badge.textContent = hot ? 'Pass & play' : 'Your move'; badge.classList.add('you'); }
    else badge.textContent = 'Waiting';
    renderActions(st, play);
  }

  function renderActions(st, play) {
    const a = $('#actions');
    if (pending) {
      a.innerHTML = `<div class="row"><button class="btn ghost" id="undo">Undo</button><button class="btn primary" id="send">Send move</button></div><div class="hint">Your move isn't sent until you tap Send.</div>`;
      $('#undo').onclick = () => { pending = null; refresh(); };
      $('#send').onclick = send;
    } else if (st.w !== undefined) {
      a.innerHTML = `<div class="row"><a class="btn primary" data-link href="/new/${gameId}${hot ? '?hot=1' : ''}" style="text-align:center">Rematch</a>${hot ? '' : '<button class="btn ghost" id="again">Copy result link</button>'}</div>`;
      const b = $('#again'); if (b) b.onclick = () => copyLink(st);
    } else if (play) {
      a.innerHTML = `<div class="hint">${hintFor()}</div>`;
    } else {
      a.innerHTML = `<div class="hint">Waiting on the other player. Send them this link if you haven't:</div><div class="row"><button class="btn small" id="again">Copy link</button></div>`;
      $('#again').onclick = () => copyLink(st);
    }
  }

  const hintFor = () => ({
    c4: 'Tap a column to drop your disc.',
    checkers: 'Tap a piece, then tap where it should go.',
    pool: base.d?.bih ? 'Ball in hand: drag the cue ball to place it, then drag back from it to aim and shoot.' : 'Drag back from the cue ball to aim and set power, then let go.',
  })[gameId];

  async function copyLink(st) {
    const url = urlFor(st);
    try { await navigator.clipboard.writeText(url); toast(STANDALONE ? 'Link copied (demo link, needs the server to unfurl)' : 'Link copied. Paste it in the chat.'); }
    catch { window.prompt('Copy this link', url); }
  }

  async function send() {
    const st = pending, url = urlFor(st);
    const s = status(st);
    let sent = false;
    await Promise.race([previewReady, new Promise((r) => setTimeout(r, 2500))]);
    if (navigator.share && !STANDALONE) {
      try { await navigator.share({ title: `${game.name}: ${s.text}`, url }); sent = true; }
      catch (e) { if (e && e.name === 'AbortError') return; }
    }
    if (!sent) {
      try { await navigator.clipboard.writeText(url); toast('Move saved. Link copied: paste it in the chat.'); sent = true; }
      catch { window.prompt('Copy this link and send it to your friend', url); sent = true; }
    }
    if (sent) { base = st; pending = null; syncUrl(base); refresh(); }
  }

  $('#copy').onclick = () => copyLink(shown());
  app.addEventListener('pointerdown', unlock, { once: true });
  refresh();
  current = { destroy: () => ctrl.destroy() };
}

render();
