// Roost client: home screen, live rooms (one permanent link, WebSocket sync) and local pass-and-play.
import { GAMES, GAME_LIST, createGame, canAct, status, newId } from '../shared/core.js';
import { logo } from '../shared/brand.js';
import { c4Controller } from './c4.js';
import { chessController } from './chess.js';
import { checkersController } from './checkers.js';
import { reversiController } from './reversi.js';
import { poolController } from './pool.js';
import { gomokuController } from './gomoku.js';
import { dotsController } from './dots.js';
import { unlock } from './audio.js';

/* global __STANDALONE__ */
const STANDALONE = typeof __STANDALONE__ !== 'undefined' && __STANDALONE__;
const CONTROLLERS = { c4: c4Controller, chess: chessController, checkers: checkersController, reversi: reversiController, pool: poolController, gomoku: gomokuController, dots: dotsController };
const FLIPS = new Set(['checkers', 'chess']);          // games where the second player sees their own pieces at the bottom

// ---------- identity (stored only in this browser) ----------
const store = {
  get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } },
};
const BIRDS = ['Robin', 'Wren', 'Finch', 'Sparrow', 'Heron', 'Falcon', 'Swift', 'Lark', 'Jay', 'Dove', 'Owl', 'Kite', 'Tern', 'Raven', 'Plover'];
const me = store.get('roost.id') || (() => { const id = newId(); store.set('roost.id', id); return id; })();
let myName = store.get('roost.name') || (() => { const n = `${BIRDS[Math.floor(Math.random() * BIRDS.length)]} ${Math.floor(10 + Math.random() * 90)}`; store.set('roost.name', n); return n; })();

// ---------- tiny router ----------
const app = document.getElementById('app');
let memPath = '/';
const here = () => (STANDALONE ? memPath : location.pathname);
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
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 2800);
}

const ICON = {
  link: '<svg viewBox="0 0 24 24"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/></svg>',
  back: '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>',
};

let current = null;                       // active screen, torn down on navigation
function render() {
  current?.destroy(); current = null;
  document.title = 'Roost';
  const path = here();
  let m;
  if (!STANDALONE && (m = /^\/r\/([A-Za-z0-9]{6})\/?$/.exec(path))) return roomScreen(m[1].toUpperCase());
  if (!STANDALONE && (m = /^\/new\/([^/]+)\/?$/.exec(path)) && GAMES[m[1]]) return createRoom(m[1]);
  if ((m = /^\/local\/([^/]+)\/?$/.exec(path)) && GAMES[m[1]]) return localScreen(m[1]);
  home();
}

// ---------- home ----------
function home() {
  document.title = 'Roost: play games with friends in any chat';
  app.innerHTML = `<div class="shell">
  <header class="top"><div class="brand">${logo(30, 'hdr')}<span>Roost</span></div></header>
  <section class="hero">
    <h1>Play games with friends in any chat.</h1>
    <p>Pick a game, send one link to Discord, Slack, iMessage, anywhere. Your friend taps it and you play live. No app, no account.</p>
  </section>
  <div class="how"><div><b>1. Pick a game</b>Start a room in one tap.</div><div><b>2. Send the link</b>Same link for the whole game.</div><div><b>3. Play live</b>Moves show up instantly.</div></div>
  <section class="cards">${GAME_LIST.map((g) => `
    <article class="card">
      <div class="art">${g.render({ ...createGame(g.id, ['x', 'y']) }, { portrait: false })}</div>
      <div><h3>${g.name}</h3><p>${g.tagline}</p></div>
      <div class="row">
        ${STANDALONE ? '' : `<a class="btn primary small" data-link href="/new/${g.id}" style="text-align:center">Play a friend</a>`}
        <a class="btn ${STANDALONE ? 'primary' : 'ghost'} small" data-link href="/local/${g.id}" style="text-align:center">Pass &amp; play</a>
      </div>
    </article>`).join('')}
  </section>
  <div class="foot">${STANDALONE ? 'Offline preview: pass &amp; play on one device.' : 'Free and open source. Games stay in a room for two weeks.'}</div>
  </div>`;
  // the art boards must not accept clicks or collide on svg ids across cards
  app.querySelectorAll('.art').forEach((el) => { el.style.pointerEvents = 'none'; });
}

// ---------- create a room, then go to its permanent link ----------
async function createRoom(gameId) {
  const game = GAMES[gameId];
  app.innerHTML = `<div class="shell"><header class="top"><a data-link href="/" class="icon-btn" aria-label="Home">${ICON.back}</a></header>
    <div class="err"><h2>Setting up your ${game.name} game…</h2><p class="pulse">One moment</p></div></div>`;
  let dead = false;
  current = { destroy() { dead = true; } };
  try {
    const res = await fetch('/api/rooms', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ game: gameId }) });
    if (dead) return;
    if (!res.ok) throw new Error(String(res.status));
    const { code } = await res.json();
    go(`/r/${code}`, true);
  } catch (e) {
    if (dead) return;
    const busy = String(e.message) === '503';
    app.innerHTML = `<div class="shell"><header class="top"><a data-link href="/" class="icon-btn" aria-label="Home">${ICON.back}</a></header>
      <div class="err"><h2>${busy ? 'Roost is at its free daily limit' : "Couldn't start the game"}</h2>
      <p>${busy ? 'The free hosting quota resets every day (around 7pm US Eastern). Pass &amp; play still works right now.' : 'Check your connection and try again.'}</p>
      <a class="btn primary" data-link href="/local/${gameId}" style="display:inline-block;margin-top:14px">Pass &amp; play instead</a></div></div>`;
  }
}

// ---------- shared game layout ----------
const HINTS = {
  c4: () => 'Tap a column to drop your disc.',
  chess: () => 'Tap a piece, then tap where it should go.',
  checkers: () => 'Tap a piece, then tap where it should go.',
  reversi: () => 'Tap a highlighted square to flip discs.',
  gomoku: () => 'Tap a spot to preview, tap it again to place. Get five in a row.',
  dots: () => 'Tap a line between two dots. Close a box to go again.',
  pool: (st) => (st.d?.bih ? 'Ball in hand: drag the cue ball to place it, then drag back from it to aim and shoot.' : 'Drag back from the cue ball to aim and set power, then let go.'),
};

function layout(game, { online }) {
  app.innerHTML = `<div class="shell">
    <header class="top">
      <a data-link href="/" class="icon-btn" aria-label="Home">${ICON.back}</a>
      <div class="brand">${logo(26, 'g')}<span>${game.name}</span></div>
      <div class="grow"></div>
      ${online ? `<button class="icon-btn" id="copy" aria-label="Copy invite link">${ICON.link}</button>` : ''}
    </header>
    ${online ? '<section class="players" id="players"></section><section class="invite" id="invite" hidden></section>' : ''}
    <section class="statusbar"><span class="dot"></span><div class="txt"><div class="s-title"></div><div class="s-sub"></div></div><span class="badge"></span></section>
    <main class="stage"><div id="board" class="board-host ${game.id === 'pool' ? 'wide pool' : ''}"></div></main>
    <footer class="actions" id="actions"></footer>
  </div>`;
  return { $: (s) => app.querySelector(s), host: app.querySelector('#board') };
}

function paintStatus($, game, st, badge) {
  const s = status(st);
  app.querySelector('.shell').style.setProperty('--side', s.side != null ? game.sides[s.side].color : '#7c9cff');
  $('.s-title').textContent = s.text;
  $('.s-sub').textContent = s.sub || '';
  const b = $('.badge');
  b.className = 'badge' + (badge.cls ? ' ' + badge.cls : '');
  b.textContent = badge.text;
}

// ---------- local pass & play ----------
function localScreen(gameId) {
  const game = GAMES[gameId];
  document.title = `${game.name} · Roost`;
  const { $, host } = layout(game, { online: false });
  let st = createGame(gameId, ['p1', 'p2']);
  const want = () => ({ interactive: st.w === undefined, flip: FLIPS.has(gameId) && st.t === 1 });
  const ctrl = CONTROLLERS[gameId]({
    host, hint: toast,
    onMove(next) { st = next; ctrl.set(st, want()); refresh(); },
  });
  function refresh() {
    paintStatus($, game, st, st.w !== undefined
      ? { text: st.w === 2 ? 'Draw' : 'Game over', cls: st.w === 2 ? '' : 'win' }
      : { text: 'Pass & play', cls: 'you' });
    $('#actions').innerHTML = st.w !== undefined
      ? `<div class="row"><button class="btn primary" id="again">Play again</button></div>`
      : `<div class="hint">${HINTS[gameId](st)}</div>`;
    const b = $('#again'); if (b) b.onclick = () => { st = createGame(gameId, ['p1', 'p2']); ctrl.set(st, want()); refresh(); };
  }
  app.addEventListener('pointerdown', unlock, { once: true });
  ctrl.set(st, want());
  refresh();
  current = { destroy: () => ctrl.destroy() };
}

// ---------- live room ----------
function roomScreen(code) {
  const url = `${location.origin}/r/${code}`;
  let room = null, ws = null, conn = 'connecting', gameId = null, game = null, ctrl = null, ui = null;
  let board = null;                                   // what the board currently shows { st, dkey, interactive, flip }
  let tries = 0, everConnected = false, dead = false, pingTimer, reconnectTimer;
  const baseTitle = 'Roost';

  app.innerHTML = `<div class="shell"><header class="top"><a data-link href="/" class="icon-btn" aria-label="Home">${ICON.back}</a></header>
    <div class="err"><h2>Joining game…</h2><p class="pulse">Connecting</p></div></div>`;

  // ----- connection -----
  function connect() {
    if (dead) return;
    conn = 'connecting';
    ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws/${code}`);
    ws.onopen = () => {
      conn = 'open'; tries = 0; everConnected = true;
      ws.send(JSON.stringify({ t: 'join', id: me, name: myName }));
      clearInterval(pingTimer);
      pingTimer = setInterval(() => { if (ws.readyState === 1) ws.send('ping'); }, 25000);
    };
    ws.onmessage = (ev) => {
      if (ev.data === 'pong') return;
      let m; try { m = JSON.parse(ev.data); } catch { return; }
      if (m.t === 'room') onRoom(m.room);
      else if (m.t === 'err') toast(m.msg);
    };
    ws.onclose = () => {
      clearInterval(pingTimer);
      if (dead) return;
      conn = 'closed';
      tries++;
      if (!everConnected && tries >= 3) return notFound();
      if (room) chrome(room);
      reconnectTimer = setTimeout(connect, Math.min(8000, 400 * 2 ** Math.min(tries, 5)));
    };
  }
  const send = (obj) => { if (ws && ws.readyState === 1) { ws.send(JSON.stringify(obj)); return true; } return false; };
  function onVisible() {
    if (document.visibilityState !== 'visible') return;
    document.title = game ? `${game.name} · Roost` : baseTitle;
    if (ws && ws.readyState > 1) { clearTimeout(reconnectTimer); connect(); }
  }
  document.addEventListener('visibilitychange', onVisible);

  function notFound() {
    dead = true;
    app.innerHTML = `<div class="shell"><header class="top"><a data-link href="/" class="icon-btn" aria-label="Home">${ICON.back}</a></header>
      <div class="err"><h2>That game isn't here</h2><p>The link may have been cut off when it was pasted, or the game expired after two weeks. Ask your friend for a fresh link, or start a new game.</p>
      <a class="btn primary" data-link href="/" style="display:inline-block;margin-top:14px">Start a new game</a></div></div>`;
  }

  // ----- first room message builds the screen -----
  function build(r) {
    gameId = r.game; game = GAMES[gameId];
    document.title = `${game.name} · Roost`;
    ui = layout(game, { online: true });
    ctrl = CONTROLLERS[gameId]({
      host: ui.host, hint: toast,
      onMove(next, prev, mv) {
        const seat = room?.you;
        if (!send({ t: 'move', mv, n: prev.n })) {
          toast('You are offline. Reconnecting…');
          const w = wanted(room); ctrl.set(room.st, w); board = { st: room.st, dkey: JSON.stringify(room.st.d), ...w };
          return;
        }
        const w = { interactive: conn === 'open' && canAct(next, seat), flip: FLIPS.has(gameId) && seat === 1 };
        board = { st: next, dkey: JSON.stringify(next.d), ...w };
        ctrl.set(next, w);
        chrome({ ...room, st: next });
      },
    });
    ui.$('#copy').onclick = () => share();
    app.addEventListener('pointerdown', unlock, { once: true });
    current = { destroy };
  }

  const wanted = (r) => ({ interactive: conn === 'open' && canAct(r.st, r.you), flip: FLIPS.has(gameId) && r.you === 1 });

  function onRoom(r) {
    if (!ctrl) build(r);
    const prev = room;
    room = r;
    const st = r.st, w = wanted(r), dkey = JSON.stringify(st.d);
    const same = board && board.st.n === st.n && board.st.w === st.w && board.st.t === st.t && board.dkey === dkey && board.interactive === w.interactive && board.flip === w.flip;
    if (!same) {
      const arrived = prev && board && r.last && board.st.n === r.last.n && st.n === r.last.n + 1 && r.last.seat !== r.you;
      if (arrived) ctrl.replay(board.st, r.last.mv, st, w); else ctrl.set(st, w);
      board = { st, dkey, ...w };
      if (arrived && w.interactive && document.hidden) document.title = `● Your move · ${game.name}`;
    }
    chrome(r);
  }

  // ----- chrome around the board -----
  function chrome(r) {
    if (!ui) return;
    const { $ } = ui, st = r.st, seat = r.you;
    const players = r.players || [];
    // player chips
    const chip = (i) => {
      const p = players[i];
      if (!p) return `<div class="pl empty"><span class="pd" style="--c:${game.sides[i].color}"></span><div class="pn"><span class="nm">Open seat</span></div></div>`;
      const turn = st.w === undefined && st.t === i;
      return `<div class="pl${turn ? ' turn' : ''}${i === seat ? ' me' : ''}" data-seat="${i}"><span class="pd" style="--c:${game.sides[i].color}"></span>
        <div class="pn"><span class="nm">${esc(p.name)}</span>${i === seat ? '<small>you</small>' : ''}</div><span class="sc">${p.score}</span><i class="on${p.online ? ' up' : ''}" title="${p.online ? 'online' : 'away'}"></i></div>`;
    };
    $('#players').innerHTML = chip(0) + chip(1);
    const mine = $('.pl.me'); if (mine) mine.onclick = rename;

    const myTurn = conn === 'open' && canAct(st, seat);
    let badge;
    if (conn !== 'open') badge = { text: conn === 'connecting' ? 'Connecting' : 'Reconnecting', cls: '' };
    else if (st.w !== undefined) badge = st.w === 2 ? { text: 'Draw', cls: '' } : st.w === seat ? { text: 'You won', cls: 'win' } : { text: 'Game over', cls: seat == null ? 'win' : '' };
    else if (seat == null) badge = { text: 'Watching', cls: '' };
    else if (myTurn) badge = { text: 'Your move', cls: 'you' };
    else badge = { text: players.length < 2 ? 'Waiting' : 'Their turn', cls: '' };
    paintStatus($, game, st, badge);

    // invite banner while the second seat is open
    const inv = $('#invite');
    if (players.length < 2 && seat === 0) {
      inv.hidden = false;
      inv.innerHTML = `<div><b>Invite a friend</b><span>Send them this link. It stays the same all game.</span></div><button class="btn small primary" id="inv">Share link</button>`;
      $('#inv').onclick = share;
    } else inv.hidden = true;

    // actions
    const a = $('#actions');
    if (st.w !== undefined) {
      a.innerHTML = seat == null ? `<div class="hint">This game has finished.</div>` : `<div class="row"><button class="btn primary" id="rematch">Rematch</button><button class="btn ghost" id="sharebtn">Share link</button></div><div class="hint">Rematch swaps who goes first.</div>`;
      const rb = $('#rematch'); if (rb) rb.onclick = () => send({ t: 'rematch' });
    } else if (seat == null) {
      a.innerHTML = `<div class="hint">You're watching this game live.</div>`;
    } else if (myTurn) {
      a.innerHTML = `<div class="hint">${HINTS[gameId](st)}</div>${players.length === 2 ? '<div class="row"><button class="btn ghost small" id="resign">Resign</button></div>' : ''}`;
    } else {
      a.innerHTML = `<div class="hint">${players.length < 2 ? 'Waiting for your friend to join. You can make the first move.' : 'Waiting for their move. This page updates by itself.'}</div>${players.length === 2 ? '<div class="row"><button class="btn ghost small" id="resign">Resign</button></div>' : ''}`;
    }
    const sb = $('#sharebtn'); if (sb) sb.onclick = share;
    const rs = $('#resign'); if (rs) rs.onclick = () => { if (confirm('Resign this game?')) send({ t: 'resign' }); };
  }

  function rename() {
    const n = prompt('Your name', myName);
    if (n == null) return;
    const clean = n.replace(/[<>&"]/g, '').trim().slice(0, 20);
    if (!clean) return;
    myName = clean; store.set('roost.name', clean);
    send({ t: 'rename', name: clean });
  }

  async function share() {
    const text = `Play ${game.name} with me on Roost`;
    if (navigator.share) {
      try { await navigator.share({ title: `${game.name} on Roost`, text, url }); return; }
      catch (e) { if (e && e.name === 'AbortError') return; }
    }
    try { await navigator.clipboard.writeText(url); toast('Link copied. Paste it in your chat.'); }
    catch { window.prompt('Copy this link and send it to your friend', url); }
  }

  function destroy() {
    dead = true;
    clearInterval(pingTimer); clearTimeout(reconnectTimer);
    document.removeEventListener('visibilitychange', onVisible);
    try { ws?.close(); } catch { /* ignore */ }
    ctrl?.destroy();
  }

  current = { destroy };
  connect();
}

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

render();
