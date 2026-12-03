import asyncio, hashlib
from playwright.async_api import async_playwright
BASE = 'http://localhost:8787'
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(viewport={'width': 390, 'height': 844}, permissions=['clipboard-read', 'clipboard-write'])
        page = await ctx.new_page()
        errs = []
        page.on('pageerror', lambda e: errs.append(str(e)))
        page.on('response', lambda r: print('  ', r.request.method, r.status, r.url[:70]) if '/api/preview' in r.url else None)
        await page.goto(BASE + '/new/c4')
        await page.wait_for_selector('svg.c4')
        box = await page.locator('svg.c4').bounding_box()
        await page.mouse.click(box['x'] + box['width'] * (24 + 88 * 3.5) / 664, box['y'] + 200)
        await page.wait_for_selector('#send')
        await page.wait_for_timeout(1500)                    # let the background upload finish
        await page.click('#send'); await page.wait_for_selector('#again')
        link = await page.evaluate('navigator.clipboard.readText()')
        print('shared link:', link[:70], '...')
        img = link.replace('/g/', '/img/') + '.jpg'
        r = await page.request.get(img)
        body = await r.body()
        home = await (await page.request.get(BASE + '/og-home.png')).body()
        print('preview image:', r.status, r.headers.get('content-type'), len(body), 'bytes; same as generic fallback:', body == home)
        open('test/out/worker-preview.jpg', 'wb').write(body)
        # second upload attempt for the same position must not overwrite (write-once)
        r2 = await page.request.put(BASE + '/api/preview/' + link.split('/g/')[1], data=home, headers={'content-type': 'image/jpeg'})
        print('re-upload ->', r2.status, await r2.text())
        # junk must be rejected
        r3 = await page.request.put(BASE + '/api/preview/c4/garbage', data=b'x'*500, headers={'content-type': 'image/jpeg'})
        print('bad link upload ->', r3.status)
        r4 = await page.request.put(BASE + '/api/preview/' + link.split('/g/')[1].replace('c4/','c4/'), data=b'<svg/>'*100, headers={'content-type': 'image/jpeg'})
        print('non-png upload (position already stored) ->', r4.status)
        print('page errors:', errs or 'none')
        await b.close()
asyncio.run(main())
