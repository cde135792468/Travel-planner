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
        if r.request.url.endswith('/map.js'):return r.fulfill(content_type='application/javascript',body=Path('map.js').read_text())
        if '/leaflet@' in r.request.url:
            file=Path(os.environ['LEAFLET_DIR'])/r.request.url.split('/')[-1]
            return r.fulfill(headers={'Access-Control-Allow-Origin':'*'},content_type='text/css' if file.suffix=='.css' else 'application/javascript',body=file.read_bytes())
        if 'tile.openstreetmap.org' in r.request.url:
            return r.fulfill(content_type='image/svg+xml',body='<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"/>')
        if '/api/places?' in r.request.url:
            return r.fulfill(json={'features':[]},headers={'Access-Control-Allow-Origin':'*'})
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
        assert '尚無景點' in p.inner_text('#routeMap')
        js("""() => {
            s.items=[{day:2,name:'大阪城',time:'10:00'},{day:1,name:'清水寺',time:'11:00'},
                     {day:1,name:'京都車站',time:'12:00'}]
            render()
        }""")
        p.wait_for_function("document.querySelectorAll('.tripPin').length===3")
        pins=p.locator('.tripPin')
        assert pins.all_text_contents()==['1-1','1-2','2-1']
        assert '彩色編號標記是你的行程' in p.inner_text('#routeMap')
        assert '清水寺' in pins.first.get_attribute('title')
        assert js("""() => {
            const bounds=document.querySelector('.atlas').getBoundingClientRect()
            const nodes=[...document.querySelectorAll('.tripPin span')]
            const colors=nodes.map(n=>getComputedStyle(n).backgroundColor)
            return colors[0]===colors[1] && colors[0]!==colors[2] && nodes.every(n=>{
                const b=n.getBoundingClientRect()
                return b.top>=bounds.top && b.bottom<=bounds.bottom && b.left>=bounds.left && b.right<=bounds.right
            })
        }""")
        assert js("getComputedStyle(document.querySelector('.stopRow a')).color")=='rgb(167, 234, 207)'
        pins.last.click()
        assert '大阪城' in p.inner_text('.leaflet-popup-content')
        assert 'destination=34.6873%2C135.5262' in p.get_attribute('.leaflet-popup-content a','href')
        click('.mapDays button:nth-child(2)')
        assert pins.all_text_contents()==['1-1','1-2']
        click('.mapDays button:nth-child(3)')
        assert pins.all_text_contents()==['2-1']
        click('.mapDays button:first-child')
        assert pins.count()==3
        fits()
        js("""() => {s.items.push({day:2,name:'找不到的景點',time:'16:00'});render()}""")
        p.locator('.stopRow').last.filter(has_text='未定位').wait_for()
        p.locator('.stopRow').last.get_by_text('修正位置').click()
        p.locator('.atlas').click(position={'x':110,'y':165})
        assert pins.count()==4 and js('s.items.at(-1).mapPin.point.length===2')
        js("() => {s.items.push({...s.items[0]});render()}")
        p.wait_for_function("document.querySelectorAll('.tripPin').length===5")
        assert js('''() => {
          const [a,b]=[...document.querySelectorAll('.tripPin')].filter(n=>n.title.includes('大阪城')).map(n=>n.getBoundingClientRect())
          return Math.hypot(a.x-b.x,a.y-b.y)>32
        }''')
        print('PASS Leaflet, all/day filters, Kyoto/Osaka bounds, popup, navigation and manual pin')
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
