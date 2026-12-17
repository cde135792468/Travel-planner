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
        p.get_by_text('測試會員 A').click()
        click('#goMember')
        click('#autoSync')
        assert '已同步' in p.inner_text('#syncStatus')
        logout()
        p.get_by_text('測試會員 B').click()
        assert js('trips.length')==1
        assert not errors,errors
        print('PASS guest/auth/recovery, editor, backups, offline CAS, conflicts, switch and layout')
    finally:
        if errors:print(errors)
        browser.close()
