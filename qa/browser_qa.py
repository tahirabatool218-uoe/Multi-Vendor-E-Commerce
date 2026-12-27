import os, subprocess, traceback
from playwright.sync_api import sync_playwright
W='http://localhost:4173'; os.makedirs('/tmp/shots',exist_ok=True)
errors=[]; failed=[]
class L(list):
    def append(self,x): print(x,flush=True)
log=L()
def step(name, fn):
    try: fn(); log.append('PASS '+name)
    except Exception as e: failed.append(name); log.append('FAIL '+name+': '+str(e).split('\n')[0][:200])
def mongo(js):
    subprocess.run(['node','-e',f'const m=require("mongoose");m.connect("mongodb://127.0.0.1:27017/qa_test").then(async()=>{{const db=m.connection.db;{js};process.exit()}})'],cwd='backend',check=True)
mongo('await db.dropDatabase()')
mongo('await db.collection("categories").insertOne({name:"Home",key:"home"})')
with sync_playwright() as p:
    br=p.chromium.launch()
    def page():
        c=br.new_context(viewport={'width':1280,'height':800}); g=c.new_page(); g.set_default_timeout(5000)
        g.on('pageerror',lambda e:errors.append(f'JS {e}'))
        g.on('response',lambda r:r.status>=400 and errors.append(f'{r.status} {r.request.method} {r.url.split("/api")[-1]} {r.text()[:90]} {(r.request.post_data or "")[:200] if "products" in r.url else ""}'))
        return g
    s,a,b=page(),page(),page()
    def register(g,n):
        g.goto(W+'/register')
        for k,v in [('name',n),('email',n+'@qa.com'),('password','Secret123!'),('confirm-password','Secret123!')]: g.fill('#register-'+k,v)
        g.click('main button[type=submit]'); g.wait_for_url(lambda u:'register' not in u)
        if 'login' in g.url: login(g,n)
    def login(g,n):
        g.evaluate('localStorage.clear()'); g.goto(W+'/login'); g.fill('#login-email',n+'@qa.com'); g.fill('#login-password','Secret123!'); g.click('main button[type=submit]'); g.wait_for_url(lambda u:'login' not in u)
    def see(g,t): g.get_by_text(t).first.wait_for()
    def shot(g,n): g.wait_for_timeout(400); g.screenshot(path=f'/tmp/shots/{n}.png')
    def btn(g,t): g.get_by_role('button',name=t,exact=True).first.click()
    def tab(g,t): g.locator('nav.sc-nav').get_by_role('link',name=t,exact=True).click()
    def status(g,t): g.locator('.pill--'+t).first.wait_for()  # seller status badge
    def apply():
        register(s,'seller'); s.goto(W+'/seller'); s.get_by_label('Store name').fill('QA Store'); btn(s,'Apply to sell'); see(s,'waiting for admin')
    step('seller registers and applies',apply)
    def approve():
        register(a,'admin'); mongo('await db.collection("users").updateOne({email:"admin@qa.com"},{$set:{role:"admin"}})'); login(a,'admin')
        a.goto(W+'/admin/sellers'); btn(a,'Approve'); btn(a,'Confirm'); status(a,'approved')
    step('admin logs in and approves',approve)
    def store():
        login(s,'seller'); s.goto(W+'/seller'); tab(s,'Store settings'); s.get_by_label('Description').fill('Handmade goods'); s.get_by_label('Contact phone').fill('0300 1234567'); btn(s,'Save store'); see(s,'Store saved')
    step('seller edits store profile',store)
    def logo():
        open('/tmp/logo.png','wb').write(bytes.fromhex('89504e470d0a1a0a0000000d4948445200000001000000010806000000'+'1f15c4890000000d49444154789c6360000002000154a24f5d0000000049454e44ae426082'))
        s.locator('input[type=file]').set_input_files('/tmp/logo.png'); s.wait_for_timeout(2500); shot(s,'logo_upload')
        log.append('NOTE logo upload toast: '+' | '.join(s.locator('[class*=toast]').all_inner_texts())[:200])
    step('logo upload attempt (no Cloudinary keys)',logo)
    def product():
        tab(s,'Products'); btn(s,'Add product')
        for k,v in [('name','QA Lamp'),('description','A lamp'),('price','1000'),('stock','5')]: s.locator(f'form [name={k}]').fill(v)
        s.locator('select[name=category]').select_option('Home'); s.locator('dialog button[type=submit], [role=dialog] button[type=submit], form button[type=submit]').last.click(); see(s,'QA Lamp')
        btn(s,'Edit'); s.locator('form [name=description]').fill('A nicer lamp'); s.locator('form button[type=submit]').last.click(); s.wait_for_timeout(800)
        d=s.get_by_label('Discount % for QA Lamp'); d.fill('20'); d.blur(); see(s,'20% off'); see(s,'Discount saved'); shot(s,'seller_products')
    step('seller creates, edits, discounts product',product)
    def buy():
        register(b,'buyer'); b.goto(W+'/products?search=lamp'); see(b,'QA Lamp'); see(b,'20% off'); b.get_by_text('QA Lamp').first.click(); see(b,'Handmade goods'); shot(b,'product')
        btn(b,'Add to cart'); b.wait_for_timeout(800); b.goto(W+'/cart'); see(b,'800'); see(b,'Sold by QA Store'); shot(b,'cart')
        b.goto(W+'/checkout')
        for k,v in [('fullName','QA Buyer'),('phone','0300 7654321'),('address','1 Test Road'),('city','Lahore'),('postalCode','54000')]: b.locator(f'[name={k}]').fill(v)
        shot(b,'checkout'); btn(b,'Place order'); b.wait_for_url('**/orders/**'); shot(b,'order')
    step('buyer registers, searches, carts, checks out',buy)
    def fulfil():
        s.goto(W+'/seller'); tab(s,'Orders'); s.locator('tbody a').first.click(); see(s,'QA Buyer'); btn(s,'Mark Processing'); see(s,'Mark Shipped'); shot(s,'seller_order')
        s.goto(W+'/seller'); tab(s,'Analytics'); see(s,'Delivered revenue'); shot(s,'analytics')
    step('seller order details, fulfilment, analytics',fulfil)
    def cancel():
        b.goto(W+'/cart'); b.goto(W+'/products'); b.get_by_text('QA Lamp').first.click(); btn(b,'Add to cart'); b.wait_for_timeout(800); b.goto(W+'/checkout'); b.wait_for_timeout(800)
        if not b.locator('[name=fullName]').count()==0:
            for k,v in [('fullName','QA Buyer'),('phone','0300 7654321'),('address','1 Test Road'),('city','Lahore'),('postalCode','54000')]: b.locator(f'[name={k}]').fill(v)
        btn(b,'Place order'); b.wait_for_url('**/orders/**'); btn(b,'Cancel order'); b.locator('dialog[open]').get_by_role('button',name='Cancel order').click(); see(b,'Cancelled'); b.goto(W+'/orders'); see(b,'Cancelled')
    step('buyer cancels and sees history',cancel)
    def admin():
        a.goto(W+'/admin/sellers'); a.get_by_label('Search sellers').fill('QA'); a.get_by_label('Status').select_option('approved'); btn(a,'Details'); see(a,'QA Lamp'); shot(a,'admin_drawer'); a.keyboard.press('Escape')
        btn(a,'Suspend')
        with a.expect_response(lambda r: r.request.method=='GET' and '/admin/sellers?' in r.url): btn(a,'Confirm')
        a.get_by_label('Status').select_option(''); status(a,'suspended')
        b.goto(W+'/products'); b.wait_for_timeout(1000); assert not b.get_by_text('QA Lamp').count(),'suspended product visible'
        btn(a,'Reactivate'); btn(a,'Confirm'); status(a,'approved')
    step('admin search, drawer, suspend, reactivate',admin)
    def reject():
        x=page(); register(x,'second'); x.goto(W+'/seller'); x.get_by_label('Store name').fill('Second'); btn(x,'Apply to sell'); see(x,'waiting for admin')
        a.reload(); btn(a,'Reject'); btn(a,'Confirm'); status(a,'rejected')
    step('admin rejects an application',reject)
    for g,who,paths in [(b,'buyer',['/','/products','/cart','/orders','/account']),(s,'seller',['/seller','#Products','#Orders','#Analytics','#Store settings']),(a,'admin',['/admin/dashboard','/admin/sellers','/admin/products','/admin/orders'])]:
        for w,h in [(1280,800),(768,1024),(375,740)]:
            for theme in ['light','dark']:
                g.set_viewport_size({'width':w,'height':h}); g.evaluate(f'localStorage.setItem("theme","{theme}")')
                for path in paths:
                    try:
                        if path[0]=='#': tab(g,path[1:])
                        else: g.goto(W+path)
                        g.wait_for_timeout(250)
                        over=g.evaluate('document.documentElement.scrollWidth-innerWidth')
                        if over>1: log.append(f'OVERFLOW {who} {path} {w} {theme} {over}px')
                        if w==375 and theme=='dark': shot(g,f'm_{who}_{path.strip("/#").replace("/","_") or "home"}')
                    except Exception as e: failed.append('layout'); log.append(f'FAIL layout {who} {path} {w}: {str(e)[:80]}')
    br.close()
print('ERRORS', sorted(set(errors)))
print('FAILED STEPS', len(failed)); raise SystemExit(1 if failed else 0)
