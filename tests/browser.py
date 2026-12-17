from pathlib import Path
import os
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    engine = getattr(pw, os.getenv('ENGINE','chromium'))
    browser = engine.launch(executable_path=os.getenv('BROWSER_PATH'))
    p = browser.new_page(viewport={'width':375,'height':812},is_mobile=True,has_touch=True)
    errors=[]
    p.on('pageerror',lambda e: errors.append(e.stack))
    p.on('dialog',lambda d:d.accept())
    p.set_default_timeout(3500)
    url='https://mock.test/'
    def route(r):
        if r.request.url==url:
            return r.fulfill(content_type='text/html',body=Path('index.html').read_text())
        if 'cdn.jsdelivr.net' in r.request.url and mock:
            return r.fulfill(content_type='application/javascript',body=Path('tests/mock.js').read_text())
        if 'supabase.co' in r.request.url:errors.append('unexpected production request')
        r.abort()
    p.route('**/*',route)
    click,fill,js=p.click,p.fill,p.evaluate
    def fits():
        assert js('document.documentElement.scrollWidth<=innerWidth'),js('document.documentElement.scrollWidth')
    def create(name):
        fill('#homeName',name)
        click('#homeCreate')
    def login(id):
        fill('#cloudEmail',id+'@example.test')
        fill('#cloudPassword','test-password-123')
        click('#cloudLogin')
        p.wait_for_selector('#homeScreen')
    def logout():
        click('#goMember')
        click('#cloudLogout')
        p.wait_for_selector('#entry')
    try:
        mock=False
        p.goto(url)
        click('#guestEnter')
        create('guest')
        fits()
        mock=True
        p.reload()
        fits()
        fill('#cloudEmail','a@example.test')
        fill('#cloudPassword','test-password-123')
        click('#cloudRegister')
        assert js('redirect')==url and '驗證信' in p.inner_text('#entryStatus')
        p.get_by_text('忘記密碼').click()
        assert js('link')==url
        js("authEvent('PASSWORD_RECOVERY','a')")
        fill('#memberPanel input[type=password]','123456789012')
        p.get_by_text('更新密碼').click()
        assert js('updated')==12
        logout()
        login('a')
        assert 'guest' not in p.inner_text('#tripGrid')
        create('A')
        click('.dayTabs button:nth-child(3)')
        assert js('selectedDay')==2
        click('header button')
        assert js("document.body.classList.contains('dark')")
        for i,k in [(3,'expenses'),(4,'bookings'),(5,'packing')]:
            click(f'#nav button:nth-child({i})')
            fill('#view form [name=n]',k)
            if i==3:fill('#view form [name=a]','50')
            click('#view form button')
            assert js(f's.{k}.at(-1).name')==k
            fits()
        click('#goHome')
        click('#makeBackup')
        create('extra')
        click('#goHome')
        click('summary')
        with p.expect_download() as download:
            p.get_by_text('匯出',exact=True).click()
        assert download.value.suggested_filename.endswith('.json')
        p.get_by_text('還原',exact=True).click()
        assert js('trips.length')==2 and p.locator('details').count()==2
        click('#goMember')
        fits()
        click('#autoSync')
        assert js('writes')==1
        p.context.set_offline(True)
        click('#goHome')
        create('offline')
        click('#goMember')
        click('#syncNow')
        assert '離線' in p.inner_text('#syncStatus')
        js('lose=true')
        p.context.set_offline(False)
        p.wait_for_function('writes===2')
        click('#syncNow')
        assert js('writes')==2 and '已同步' in p.inner_text('#syncStatus')
        logout()
        login('b')
        assert js('trips.length')==1 and not p.locator('details').count()
        logout()
        login('a')
        assert js("s.name==='offline'")
        create('race')
        click('#goMember')
        js('race=true')
        click('#syncNow')
        assert '衝突' in p.inner_text('#syncStatus') and js('writes')==2
        click('#keepLocal')
        assert js('s.name')=='race'
        js('''() => {
          window.originalSet=Storage.prototype.setItem
          Storage.prototype.setItem=function(k,v){
            if(k.startsWith('travelBeforeRestore:'))throw new Error('quota')
            return originalSet.call(this,k,v)
          }
        }''')
        click('#syncRestore')
        assert '取消' in p.inner_text('#syncStatus') and js('s.name')=='race'
        js('() => { Storage.prototype.setItem=originalSet }')
        click('#syncRestore')
        assert js("trips[0].name==='遠端' && trips.length===3")
        click('#syncRestore')
        assert js('trips.length')==3
        # Simulate a hung request with a short deadline.
        js('''() => {
          const delay=window.setTimeout
          window.setTimeout=(fn,ms,...args)=>delay(fn,ms===12000?50:ms,...args)
          hold=true
        }''')
        click('#syncRestore')
        p.wait_for_function("document.querySelector('#syncStatus').textContent.includes('逾時')")
        assert js('trips.length')==3
        js('hold=false')
        click('#syncRestore')
        assert '已同步' in p.inner_text('#syncStatus')
        js('hold=true')
        click('#syncRestore')
        js("authEvent('SIGNED_IN','b');release()")
        assert js('trips.length')==1
        logout()
        click('#guestEnter')
        assert js("s.name==='guest'")
        for w in [320,390,768,1280]:
            p.set_viewport_size({'width':w,'height':844})
            fits()
        url='https://preview.vercel.app/'
        mock=False
        p.goto(url)
        assert not p.is_visible('#cloudPassword')
        from urllib.parse import parse_qs,urlparse
        def demo(member='A'):
            p.get_by_text('測試會員 '+member).click()
            click('#goMember')
        def synced():
            p.locator('#syncStatus').filter(has_text='已同步').wait_for()
        def remote(member='a',remove=False):
            return js("""([member,remove])=>new Promise((resolve,reject)=>{
                const req=indexedDB.open('travel-preview-v22')
                req.onerror=()=>reject(req.error)
                req.onsuccess=()=>{
                  const db=req.result
                  const tx=db.transaction('workspaces','readwrite')
                  const store=tx.objectStore('workspaces')
                  const key='demo-'+member
                  const read=store.get(key)
                  if(remove)store.delete(key)
                  tx.oncomplete=()=>{db.close();resolve(read.result)}
                  tx.onabort=()=>reject(tx.error)
                }
            })""",[member,remove])
        def focus():
            return parse_qs(urlparse(p.get_attribute('iframe','src')).query)['q'][0]
        p.emulate_media(color_scheme='dark')
        p.wait_for_function("document.body.classList.contains('dark')")
        assert js("getComputedStyle(document.documentElement).colorScheme")=='dark'
        p.emulate_media(color_scheme='light')
        p.wait_for_function("!document.body.classList.contains('dark')")
        p.emulate_media(color_scheme='dark')
        p.wait_for_function("document.body.classList.contains('dark')")
        demo()
        click('#goHome')
        create('假期 A')
        click('#nav button:nth-child(2)')
        assert focus()=='假期 A'
        js("""() => {
            s.items=[{day:1,name:'東京塔',time:'11:00'},{day:2,name:'大阪城',time:'10:00'}]
            render()
        }""")
        assert focus()=='東京塔'
        assert js("getComputedStyle(document.querySelector('#view a')).color")=='rgb(167, 234, 207)'
        click('#nav button:first-child')
        click('.dayTabs button:nth-child(3)')
        click('#nav button:nth-child(2)')
        assert focus()=='大阪城'
        click('header button')
        click('#goMember')
        click('#autoSync')
        synced()
        a=remote()
        assert a['revision']==1
        p.reload()
        demo()
        synced()
        assert not js("document.body.classList.contains('dark')")
        assert remote()==a and js('s.name')=='假期 A'
        logout()
        demo('B')
        assert js('trips.length')==1
        click('#autoSync')
        synced()
        b=remote('b')
        assert b!=a and remote()==a
        logout()
        demo()
        synced()
        p.context.set_offline(True)
        click('#goHome')
        create('未上傳')
        click('#goMember')
        click('#syncNow')
        assert '離線' in p.inner_text('#syncStatus') and remote()==a
        p.context.set_offline(False)
        synced()
        assert remote()['revision']==2 and remote('b')==b
        remote(remove=True)
        p.reload()
        demo()
        p.wait_for_selector('#rebuild')
        assert remote() is None and js('s.name')=='未上傳'
        assert js("JSON.parse(localStorage['travelSyncRevision:demo-a']).base")==2
        click('#keepLocal')
        assert remote() is None
        click('#autoSync')
        p.wait_for_selector('#rebuild')
        click('#rebuild')
        synced()
        assert remote()['data']['trips'][-1]['name']=='未上傳' and remote('b')==b
        click('#goHome')
        assert p.locator('#copies details').count()==1
        p.reload()
        demo()
        synced()
        assert remote()['revision']==1
        print('PASS preview persistence, login, A/B, reconnect, loss, rebuild, theme and map')
        assert not errors,errors
        print('PASS guest/auth/recovery, editor, backups, offline CAS, conflicts, switch and layout')
    finally:
        if errors:print(errors)
        browser.close()
