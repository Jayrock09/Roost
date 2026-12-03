import asyncio, json, sys
from playwright.async_api import async_playwright

BASE = 'http://localhost:3000'
errors = []

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, has_touch=False,
                                  permissions=['clipboard-read', 'clipboard-write'])
        page = await ctx.new_page()
        page.on('console', lambda m: errors.append(('console', m.text)) if m.type in ('error', 'warning') else None)
        page.on('pageerror', lambda e: errors.append(('pageerror', str(e))))

        # ---------- home ----------
        await page.goto(BASE + '/')
        await page.wait_for_selector('.card')
        await page.screenshot(path='test/out/ui-home.png', full_page=True)

        # ---------- connect 4: play a move, undo, replay, send ----------
        await page.goto(BASE + '/new/c4')
        await page.wait_for_selector('svg.c4')
        assert '/g/c4/' in page.url, page.url
        box = await page.locator('svg.c4').bounding_box()
        # column 3 center
        x = box['x'] + box['width'] * (24 + 88 * 3.5) / 664
        await page.mouse.move(x, box['y'] + 40)
        await page.screenshot(path='test/out/ui-c4-hover.png')
        await page.mouse.click(x, box['y'] + 200)
        await page.wait_for_selector('#send', timeout=4000)
        await page.screenshot(path='test/out/ui-c4-pending.png')
        await page.click('#undo')
        await page.wait_for_selector('.badge.you')
        await page.mouse.click(x, box['y'] + 200)
        await page.wait_for_selector('#send')
        await page.click('#send')
        await page.wait_for_selector('#again')            # now "waiting" state
        copied = await page.evaluate('navigator.clipboard.readText()')
        print('c4 clipboard link:', copied[:60], '...', len(copied), 'chars')
        assert '/g/c4/' in copied
        waiting = page.url
        await page.screenshot(path='test/out/ui-c4-waiting.png')

        # ---------- opponent opens the link in a fresh browser identity ----------
        ctx2 = await b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, permissions=['clipboard-read', 'clipboard-write'])
        p2 = await ctx2.new_page()
        p2.on('pageerror', lambda e: errors.append(('pageerror2', str(e))))
        await p2.goto(copied)
        await p2.wait_for_selector('.badge.you', timeout=4000)   # opponent can move
        title = await p2.inner_text('.s-title'); print('opponent sees:', title)
        assert 'Yellow' in title
        box2 = await p2.locator('svg.c4').bounding_box()
        await p2.mouse.click(box2['x'] + box2['width'] * (24 + 88 * 3.5) / 664, box2['y'] + 200)
        await p2.wait_for_selector('#send')
        await p2.screenshot(path='test/out/ui-c4-opponent.png')

        # ---------- checkers ----------
        await page.goto(BASE + '/new/checkers')
        await page.wait_for_selector('svg.checkers')
        sq = lambda r, c, bx: (bx['x'] + bx['width'] * (40 + 70 * c + 35) / 640, bx['y'] + bx['height'] * (40 + 70 * r + 35) / 640)
        bx = await page.locator('svg.checkers').bounding_box()
        await page.mouse.click(*sq(5, 0, bx)); await page.wait_for_timeout(100)
        await page.screenshot(path='test/out/ui-checkers-select.png')
        await page.mouse.click(*sq(4, 1, bx))
        await page.wait_for_selector('#send', timeout=4000)
        await page.screenshot(path='test/out/ui-checkers-pending.png')

        # ---------- pool (portrait phone) ----------
        await page.goto(BASE + '/new/pool')
        await page.wait_for_selector('svg.pool')
        await page.wait_for_timeout(200)
        await page.screenshot(path='test/out/ui-pool-portrait.png')
        cue = await page.locator('#pl-b0').bounding_box()
        cx, cy = cue['x'] + cue['width'] / 2, cue['y'] + cue['height'] / 2
        # in portrait the table is rotated: the rack is "below" the cue ball on screen? find the apex ball
        apex = await page.locator('#pl-b1').bounding_box()
        ax, ay = apex['x'] + apex['width'] / 2, apex['y'] + apex['height'] / 2
        # pull back away from the rack
        dx, dy = cx - ax, cy - ay; l = (dx * dx + dy * dy) ** 0.5
        px, py = cx + dx / l * 110, cy + dy / l * 110
        await page.mouse.move(cx, cy); await page.mouse.down()
        await page.mouse.move((cx + px) / 2, (cy + py) / 2, steps=4); await page.mouse.move(px, py, steps=4)
        await page.screenshot(path='test/out/ui-pool-aim.png')
        await page.mouse.up()
        await page.wait_for_selector('#send', timeout=15000)
        await page.screenshot(path='test/out/ui-pool-after-break.png')
        print('pool status after break:', await page.inner_text('.s-title'), '/', await page.inner_text('.s-sub'))

        # ---------- pool (desktop landscape) ----------
        ctx3 = await b.new_context(viewport={'width': 1100, 'height': 760})
        p3 = await ctx3.new_page()
        p3.on('pageerror', lambda e: errors.append(('pageerror3', str(e))))
        await p3.goto(BASE + '/new/pool')
        await p3.wait_for_selector('svg.pool')
        await p3.screenshot(path='test/out/ui-pool-desktop.png')

        # ---------- broken link ----------
        await page.goto(BASE + '/g/c4/garbage')
        await page.wait_for_selector('.err')
        await b.close()

asyncio.run(main())
print('errors:', json.dumps(errors, indent=1) if errors else 'none')
