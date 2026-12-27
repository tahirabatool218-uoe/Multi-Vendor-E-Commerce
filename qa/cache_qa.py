"""Browser checks for image delivery and caching.

Needs: a MongoDB replica set on 127.0.0.1:27017, both apps built, and
  backend:  PORT=5000 MONGO_URI=.../cache_test JWT_SECRET=x node --import ./tests/mock-cloudinary-preload.mjs dist/server.js
  frontend: npx vite preview --port 4173
Image hosts are answered locally, so this checks which URLs the app requests,
not how Cloudinary or Unsplash respond. The database cache_test is dropped.
"""
import json, re, struct, subprocess, urllib.request, zlib
from playwright.sync_api import sync_playwright

W, API = 'http://localhost:4173', 'http://localhost:5000/api'
results = []

def check(name, ok, detail=''):
    results.append(ok)
    print(('PASS ' if ok else 'FAIL ') + name + (f'  [{detail}]' if detail else ''), flush=True)

def mongo(js):
    subprocess.run(['node', '-e', 'const m=require("mongoose");m.connect("mongodb://127.0.0.1:27017/cache_test?replicaSet=rs0")'
                    f'.then(async()=>{{const db=m.connection.db;{js};process.exit()}})'], cwd='backend', check=True)

def call(method, path, body=None, token=None):
    headers = {'Content-Type': 'application/json'}
    if token: headers['Authorization'] = 'Bearer ' + token
    req = urllib.request.Request(API + path, json.dumps(body).encode() if body else None, headers, method=method)
    return json.load(urllib.request.urlopen(req))

def png():
    chunk = lambda t, d: struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d))
    return b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', 8, 8, 8, 2, 0, 0, 0)) + \
        chunk(b'IDAT', zlib.compress((b'\x00' + b'\x3a\x7d\x66' * 8) * 8)) + chunk(b'IEND', b'')

mongo('await db.dropDatabase()')
mongo('await db.collection("categories").insertOne({name:"Home",key:"home"})')
call('POST', '/auth/register', {'name': 'admin', 'email': 'admin@qa.com', 'password': 'Secret123!'})
mongo('await db.collection("users").updateOne({email:"admin@qa.com"},{$set:{role:"admin"}})')
token = call('POST', '/auth/login', {'email': 'admin@qa.com', 'password': 'Secret123!'})['token']
ids = []
for i in range(12):
    image = (f'https://res.cloudinary.com/demo/image/upload/v1/p{i}.png' if i % 2 == 0
             else f'https://images.unsplash.com/photo-{i}?auto=format&fit=crop&w=900&q=85')
    ids.append(call('POST', '/products', {'name': f'Item {i:02}', 'description': 'd', 'price': 100 + i,
                                          'category': 'Home', 'stock': 9, 'image': image}, token)['product']['_id'])

with sync_playwright() as p:
    browser = p.chromium.launch()

    def open_page(width, height, dpr=1, broken=None):
        context = browser.new_context(viewport={'width': width, 'height': height}, device_scale_factor=dpr)
        page = context.new_page()
        page.images, page.errors = [], []
        def serve(route):
            url = route.request.url
            page.images.append(url)
            if broken and re.search(broken, url): route.fulfill(status=400, body='')
            else: route.fulfill(status=200, content_type='image/png', body=png())
        page.route(re.compile(r'https://(res\.cloudinary\.com|images\.unsplash\.com)/.*'), serve)
        page.on('pageerror', lambda e: page.errors.append(str(e)))
        return page

    def settle(page): page.wait_for_load_state('networkidle'); page.wait_for_timeout(300)
    def attr(page, selector, name): return page.locator(selector).evaluate_all(f'els => els.map(e => e.getAttribute("{name}"))')
    def width_of(url): m = re.search(r'[,?&]w[_=](\d+)', url); return int(m.group(1)) if m else 0

    # Responsive sizes and lazy loading
    widths = {}
    for label, size, dpr in [('phone', (390, 750), 1), ('desktop', (1280, 800), 1), ('desktop-2x', (1280, 800), 2)]:
        page = open_page(*size, dpr)
        page.goto(W + '/products'); page.locator('.product-card img').first.wait_for(); settle(page)
        loaded = page.locator('.product-card img').first.evaluate('e => e.currentSrc')
        widths[label] = width_of(loaded)
        if label == 'phone':
            loading = attr(page, '.product-card img', 'loading')
            check('first four cards eager, the rest lazy', loading[:4] == ['eager'] * 4 and set(loading[4:]) == {'lazy'})
            check('no unsized original is requested', all(width_of(u) and width_of(u) <= 480 for u in page.images),
                  f'{len(page.images)} of 12 images requested before scrolling')
            page.mouse.wheel(0, 6000); page.wait_for_timeout(800)
            check('all images load after scrolling', len(set(page.images)) == 12, str(len(set(page.images))))
            check('Cloudinary URLs carry f_auto,q_auto', all('/f_auto,q_auto,c_limit,w_' in u for u in page.images if 'cloudinary' in u))
    check('requested width grows with screen and pixel density',
          widths['phone'] <= widths['desktop'] < widths['desktop-2x'], str(widths))

    page = open_page(1280, 800)
    page.add_init_script("window.cls=0;new PerformanceObserver(l=>{for(const e of l.getEntries()) if(!e.hadRecentInput) window.cls+=e.value}).observe({type:'layout-shift',buffered:true})")
    page.goto(W + '/'); page.locator('.showcase img').first.wait_for(); settle(page)
    check('hero: first tile high priority, all eager',
          attr(page, '.showcase img', 'fetchpriority') == ['high', 'auto', 'auto'] and attr(page, '.showcase img', 'loading') == ['eager'] * 3)
    check('home cards below the hero are lazy', set(attr(page, '.product-card img', 'loading')) == {'lazy'})
    check('every photo has width and height', None not in attr(page, 'main img', 'width') + attr(page, 'main img', 'height'))
    print(f'INFO home page cumulative layout shift: {page.evaluate("window.cls"):.3f}')

    page.goto(W + f'/products/{ids[0]}'); page.locator('.details__media img').wait_for(); settle(page)
    check('detail photo is high priority with q_auto:best',
          attr(page, '.details__media img', 'fetchpriority') == ['high'] and 'q_auto:best' in attr(page, '.details__media img', 'src')[0])

    broken = open_page(1280, 800, broken=r'w_\d+/v1/p0\.png')
    broken.goto(W + f'/products/{ids[0]}'); broken.locator('.details__media img').wait_for(); settle(broken)
    check('failed sized rendition falls back to the stored URL',
          attr(broken, '.details__media img', 'src') == ['https://res.cloudinary.com/demo/image/upload/v1/p0.png'])

    # TanStack Query: one request shared across client-side navigation
    page = open_page(1280, 800)
    calls = []
    page.on('request', lambda r: r.url.startswith(API) and calls.append((r.method, r.url[len(API):], 'authorization' in r.headers)))
    page.goto(W + '/login'); page.fill('#login-email', 'admin@qa.com'); page.fill('#login-password', 'Secret123!')
    page.click('main button[type=submit]'); page.wait_for_url(lambda u: 'login' not in u); settle(page)
    def go(path): page.evaluate(f'history.pushState(null,"","{path}");dispatchEvent(new PopStateEvent("popstate"))'); settle(page)
    calls.clear(); page.reload(); settle(page)
    go('/products'); go('/'); go('/products')
    listed = [c for c in calls if c[1] == '/products']
    check('product list fetched once across four views', len(listed) == 1, str(len(listed)))
    check('public reads carry no token, even when logged in', not any(c[2] for c in listed))

    # Admin edit with a new photo, then the storefront in the same session
    page.on('dialog', lambda d: d.accept())
    go('/admin/products')
    row = page.locator('tr', has_text='Item 11')
    row.get_by_role('button', name='Edit').click()
    page.locator('input[type=file]').set_input_files({'name': 'new.png', 'mimeType': 'image/png', 'buffer': png()})
    page.locator('form [name=price]').fill('4321')
    page.locator('form button[type=submit]').last.click()
    page.locator('tr', has_text='4,321').wait_for()
    go('/products')
    card = page.locator('.product-card', has_text='Item 11')
    check('new price shows on the storefront without a reload', '4,321' in card.inner_text())
    check('new photo URL shows on the storefront', '/test/image/upload/' in card.locator('img').get_attribute('src'))

    go(f'/products/{ids[10]}'); page.locator('.details__name').wait_for()
    call('DELETE', f'/products/{ids[10]}', token=token)
    go('/'); go(f'/products/{ids[10]}')
    check('a product deleted elsewhere is not shown from cache', page.get_by_text('Product not found').count() == 1)
    check('no page errors', not page.errors, '; '.join(page.errors)[:200])

    # Browser HTTP cache (no request interception here: it would disable the cache)
    context = browser.new_context(); page = context.new_page()
    cdp = context.new_cdp_session(page); cdp.send('Network.enable')
    urls, seen = {}, []
    cdp.on('Network.requestWillBeSent', lambda e: urls.__setitem__(e['requestId'], e['request']['url']))
    cdp.on('Network.responseReceivedExtraInfo', lambda e: seen.append((e['requestId'], e['statusCode'])))
    for _ in range(2):
        seen.clear(); page.goto(W + '/products'); page.locator('.product-card').first.wait_for(); page.wait_for_timeout(1500)
        statuses = [s for i, s in seen if urls.get(i) == API + '/products']
        print('INFO /products status on the wire:', statuses)
    check('repeat visit revalidates the catalog with 304', statuses == [304], str(statuses))
    browser.close()

print(f'{sum(results)}/{len(results)} checks passed')
raise SystemExit(0 if all(results) else 1)
