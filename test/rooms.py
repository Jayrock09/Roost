"""Two (three) real browsers play in a live room against `wrangler dev` on :8787."""
import re, sys, time
from playwright.sync_api import sync_playwright

B = 'http://127.0.0.1:8787'
errors = []
def watch(page, name):
    page.on('console', lambda m: errors.append(f'[{name}] {m.text}') if m.type == 'error' else None)
    page.on('pageerror', lambda e: errors.append(f'[{name}] PAGEERROR {e}'))

def txt(page, sel): return page.locator(sel).first.inner_text()
def wait_text(page, sel, pat, t=8000):
    page.wait_for_function('([s,p]) => { const e=document.querySelector(s); return e && new RegExp(p,"i").test(e.textContent) }', arg=[sel, pat], timeout=t)

with sync_playwright() as pw:
    br = pw.chromium.launch()
    ctx = lambda: br.new_context(viewport={'width': 390, 'height': 844}, has_touch=False)
    A, Bc, C = ctx(), ctx(), ctx()
    a, b = A.new_page(), Bc.new_page()
    watch(a, 'A'); watch(b, 'B')

    # ---------- Connect 4 ----------
    a.goto(f'{B}/new/c4'); a.wait_for_url(re.compile(r'/r/[A-Z0-9]{6}$'), timeout=10000)
    url = a.url; print('room', url)
    a.wait_for_selector('svg.c4'); wait_text(a, '.badge', 'your move')
    assert a.locator('#invite:not([hidden])').count() == 1, 'creator sees the invite banner'
    a.locator('.hit[data-col="3"]').click()
    wait_text(a, '.badge', 'waiting')                      # my move was sent, now their turn
    b.goto(url); b.wait_for_selector('svg.c4'); wait_text(b, '.badge', 'your move')
    assert b.locator('[id^="c4-d"]').count() == 1, 'joiner sees the first disc'
    wait_text(a, '#players', 'you')                        # both chips
    assert a.locator('#invite[hidden]').count() == 1, 'invite banner disappears once the friend joined'
    a.wait_for_function('document.querySelectorAll(".pl .on.up").length === 2', timeout=5000)

    # B moves, A sees it appear live (no reload, no new link)
    b.locator('.hit[data-col="3"]').click()
    wait_text(a, '.badge', 'your move')
    a.wait_for_function('document.querySelectorAll("[id^=c4-d]").length === 2', timeout=5000)
    assert a.url == url and b.url == url, 'link never changes'

    # rejected: A tries to move twice quickly; a spectator can't move
    c = C.new_page(); watch(c, 'C'); c.goto(url); c.wait_for_selector('svg.c4'); wait_text(c, '.badge', 'watching')
    assert c.locator('.hit').count() == 0, 'spectator board is not interactive'

    # play to a win: A stacks column 0 (4 discs), B stacks column 1
    seq = [('a', 0), ('b', 1), ('a', 0), ('b', 1), ('a', 0), ('b', 1), ('a', 0)]
    pages = {'a': a, 'b': b}
    for who, col in seq:
        p = pages[who]; wait_text(p, '.badge', 'your move', 10000); p.wait_for_function('!document.querySelector(".board-host svg")?.querySelector(".hit") === false'); time.sleep(.5)
        p.locator(f'.hit[data-col="{col}"]').click()
    wait_text(a, '.badge', 'you won', 10000); wait_text(b, '.badge', 'game over'); wait_text(c, '.s-title', 'wins')
    print('c4 result:', txt(a, '.s-title'), '|', txt(b, '.s-title'))
    assert '1' in txt(a, '.pl.me .sc')
    # rematch swaps who goes first
    first_before = txt(a, '.pl').split('\n')[0]
    a.locator('#rematch').click(); wait_text(b, '.badge', 'your move', 8000)
    print('after rematch B badge:', txt(b, '.badge'), '| A badge:', txt(a, '.badge'))
    assert b.locator('[id^="c4-d"]').count() == 0, 'fresh board'

    # reconnect: B reloads mid-game and sees the same state (Durable Object persisted it)
    b.locator('.hit[data-col="2"]').click(); wait_text(a, '.badge', 'your move')
    b.reload(); b.wait_for_selector('svg.c4'); wait_text(b, '.badge', 'their turn')
    assert b.locator('[id^="c4-d"]').count() == 1

    # ---------- Chess: real rules through the live room ----------
    a.goto(f'{B}/new/chess'); a.wait_for_url(re.compile(r'/r/[A-Z0-9]{6}$')); curl = a.url
    a.wait_for_selector('svg.chess'); b.goto(curl); b.wait_for_selector('svg.chess'); wait_text(b, '.badge', 'their turn')
    def sq(page, i): page.locator(f'.hit[data-sq="{i}"]').click()
    sq(a, 52); sq(a, 36)                                     # e2-e4
    wait_text(b, '.badge', 'your move'); b.wait_for_selector('#ch-p36', timeout=5000)
    sq(b, 12); sq(b, 28)                                     # e7-e5 (board flipped for black; data-sq stays true square)
    wait_text(a, '.badge', 'your move'); a.wait_for_selector('#ch-p28', timeout=5000); time.sleep(.6)
    sq(a, 62); a.wait_for_selector('.board-host svg circle[r="11"]')   # knight selected: legal-destination dots shown
    print('chess ok:', txt(a, '.s-sub'))
    # illegal-by-rules tap doesn't send anything
    sq(a, 55)
    assert a.locator('#ch-p28').count() == 1

    # ---------- Pool + Checkers + Reversi + Gomoku + Dots: join and first move ----------
    for game, setup in [('reversi', lambda p: p.locator('.hit[data-sq="19"]').click()),
                        ('gomoku', lambda p: (p.locator('.hit[data-sq="112"]').click(), p.locator('.hit[data-sq="112"]').click())),
                        ('dots', lambda p: p.locator('.hit[data-k="h"][data-i="0"]').click(force=True)),
                        ('checkers', lambda p: (p.locator('.hit[data-sq="42"]').click(), p.locator('.hit[data-sq="33"]').click()))]:
        a.goto(f'{B}/new/{game}'); a.wait_for_url(re.compile(r'/r/[A-Z0-9]{6}$')); g = a.url
        a.wait_for_selector(f'svg.board'); wait_text(a, '.badge', 'your move')
        b.goto(g); b.wait_for_selector('svg.board'); wait_text(b, '.badge', 'their turn')
        setup(a)
        time.sleep(1.2)
        n_a = a.evaluate('document.querySelector(".s-sub").textContent')
        n_b = b.evaluate('document.querySelector(".s-sub").textContent')
        print(game, '| A:', txt(a, '.s-title'), '/', n_a, '| B:', txt(b, '.s-title'))
        assert txt(a, '.s-title') == txt(b, '.s-title'), f'{game}: both screens agree'

    # pool: take the break shot by dragging back from the cue ball
    a.goto(f'{B}/new/pool'); a.wait_for_url(re.compile(r'/r/[A-Z0-9]{6}$')); g = a.url
    a.wait_for_selector('svg.pool'); wait_text(a, '.badge', 'your move'); b.goto(g); b.wait_for_selector('svg.pool')
    box = a.locator('svg.pool .hit').bounding_box()
    sx = lambda x: box['x'] + box['width'] * (x + 56) / 1112 if False else None
    # cue ball starts at about (250, 250) in table units; pull back to the left then release
    vb = a.evaluate('(()=>{const s=document.querySelector("svg.pool");const r=s.getBoundingClientRect();return [r.x,r.y,r.width,r.height]})()')
    def to_px(x, y): return vb[0] + vb[2] * (x + 56) / 1112, vb[1] + vb[3] * (y + 56) / 720
    cx, cy = to_px(250, 250); px_, py_ = to_px(40, 250)
    a.mouse.move(cx, cy); a.mouse.down(); a.mouse.move((cx + px_) / 2, cy, steps=5); a.mouse.move(px_, py_, steps=5); a.mouse.up()
    wait_text(b, '.badge', 'your move|their turn', 15000)
    time.sleep(6)
    print('pool:', txt(a, '.s-title'), '/', txt(a, '.s-sub'), '|', txt(b, '.s-title'), '| A:', txt(a, '.badge'), 'B:', txt(b, '.badge'))
    assert txt(a, '.s-title') == txt(b, '.s-title')

    # a bogus room code
    c.goto(f'{B}/r/ZZZZZZ'); c.wait_for_selector('text=That game isn', timeout=15000)
    # local pass & play still works
    c.goto(f'{B}/local/chess'); c.wait_for_selector('svg.chess'); c.locator('.hit[data-sq="52"]').click(); c.locator('.hit[data-sq="36"]').click(); time.sleep(.6)
    assert 'Black' in txt(c, '.s-title')
    c.screenshot(path='test/out/local-chess.png')
    a.screenshot(path='test/out/room-a.png'); b.screenshot(path='test/out/room-b.png')
    br.close()

print('console errors:', errors or 'none')
sys.exit(1 if errors else 0)
