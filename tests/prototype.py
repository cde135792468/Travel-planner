"""V2.3 static prototype smoke, accessibility and viewport checks. No remote traffic."""
import os
from pathlib import Path
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from playwright.sync_api import sync_playwright

class Handler(SimpleHTTPRequestHandler):
    def __init__(self,*args,**kwargs):
        super().__init__(*args,directory='prototype',**kwargs)
    def log_message(self,*_): pass

server=ThreadingHTTPServer(('127.0.0.1',0),Handler)
Thread(target=server.serve_forever,daemon=True).start()
origin=f'http://127.0.0.1:{server.server_port}/'
shots=os.environ.get('SCREENSHOTS')
engine=os.environ.get('ENGINE','chromium')
with sync_playwright() as pw:
    b=getattr(pw,engine).launch(executable_path=os.environ.get('BROWSER_PATH'))
    for w,h in [(320,700),(390,844),(820,1100),(1440,1000)]:
        for mode in ['light','dark']:
            print(engine,w,mode,flush=True)
            errors=[]
            p=b.new_page(viewport=dict(width=w,height=h),has_touch=w<1000,is_mobile=w<1000,
                         color_scheme=mode,reduced_motion='reduce')
            p.set_default_timeout(5000)
            p.on('pageerror',lambda e:errors.append(str(e)))
            def route(r):
                if r.request.url.startswith(origin) and r.request.method=='GET':return r.continue_()
                errors.append('network '+r.request.method)
                r.abort()
            p.route('**/*',route)
            p.goto(origin)
            js=p.evaluate
            def click(a):p.locator(f'[data-do="{a}"]:visible').first.click()
            def nav(i):p.locator(f'nav [data-do="nav:{i}"]').click()
            def check(name):
                assert not errors,errors
                assert js('document.documentElement.scrollWidth<=innerWidth'),(w,name,js('document.documentElement.scrollWidth'))
                assert js("document.documentElement.dataset.theme")==mode
                assert js("""[...document.querySelectorAll('button')].every(n=>n.textContent.trim()||n.getAttribute('aria-label'))"""),name
                p.wait_for_function("""[...document.querySelectorAll('svg.i')].filter(n=>n.clientWidth).every(n=>n.getBBox().width>0)""")
                if shots and w!=320:
                    p.screenshot(path=str(Path(shots)/f'{w}-{mode}-{name}.png'),animations='disabled')
            check('home')
            # Check actual resolved theme tokens for regular text, secondary text, and CTAs.
            assert js('''() => {
              const css=getComputedStyle(document.documentElement)
              function luminance(name) {
                const raw=css.getPropertyValue('--'+name).trim().slice(1)
                const hex=raw.length===3?[...raw].map(ch=>ch+ch).join(''):raw
                if(!/^[a-f0-9]{6}$/i.test(hex))throw Error('Invalid theme token '+name)
                return hex.match(/../g).reduce((total,ch,i)=>{
                  const v=parseInt(ch,16)/255
                  return total+[.2126,.7152,.0722][i]*(v<=.04045?v/12.92:((v+.055)/1.055)**2.4)
                },0)
              }
              return [['ink','bg'],['sub','surface'],['sub','bg'],['main','on'],['main','tint']].every(pair=>{
                const [a,b]=pair.map(luminance)
                return (Math.max(a,b)+.05)/(Math.min(a,b)+.05)>=4.5
              })
            }''')
            assert (js("document.querySelector('nav').getBoundingClientRect().bottom")>=h-1)==(w<701)
            p.keyboard.press('Tab')
            assert js("document.activeElement.className")=='skip'
            nav(1);check('timeline')
            js("window.dispatchEvent(new Event('beforeprint'))")
            assert p.locator('.timeline').count()==5
            js("window.dispatchEvent(new Event('afterprint'))")
            click('day:2')
            assert '嵐山' in p.inner_text('.timeline')
            click('event')
            p.fill('#edit [name=name]','原型測試')
            p.click('#edit button.primary')
            assert '原型測試' in p.inner_text('.timeline')
            click('seeDay')
            assert '嵐山' in p.inner_text('#places')
            p.reload()
            nav(2);check('explore')
            p.fill('#search','清水寺')
            assert p.locator('.pin').count()==1
            p.locator('.pin').click()
            p.locator('#mapArea button.selected').click()
            p.locator('#places [data-do=favorites]').click()
            assert p.locator('.pin').count()==0
            nav(3);check('expenses')
            click('expense')
            p.fill('#edit [name=name]','麵包')
            p.fill('#edit [name=cost]','50')
            p.click('#edit button.primary')
            assert '14,880' in p.inner_text('.budget')
            nav(4);check('account')
            click('snapshot')
            click('conflict');p.keyboard.press('Escape')
            with p.expect_download() as dl: click('export')
            assert dl.value.suggested_filename.endswith('json')
            nav(0);click('pack')
            p.locator('[data-pack="1"]').check()
            click('close')
            click('create')
            p.fill('#edit [name=name]','海邊小旅行')
            p.click('#edit button.primary')
            assert '海邊小旅行' in p.inner_text('.hero')
            nav(4);click('copy:0');click('restore:0')
            nav(0)
            assert '京都' in p.inner_text('.hero')
            nav(4);click('auth:login');check('login')
            click('auth:register');check('register')
            p.click('#auth button.primary')
            assert '電子郵件' in p.inner_text('.error')
            p.fill('#auth input[name=email]','demo@example.test')
            p.fill('#pw','example-value')
            click('eye')
            assert p.locator('#pw').get_attribute('type')=='text'
            p.click('#auth button.primary')
            assert '未連線' in p.inner_text('.error')
            click('auth:login');click('auth:forgot');check('forgot')
            click('cooldown')
            assert p.is_disabled('[data-do=cooldown]') and '未寄信' in p.inner_text('[data-do=cooldown]')
            click('auth:reset');check('reset')
            click('nav:0');click('theme')
            assert js("document.documentElement.dataset.theme")!=mode
            assert not errors,errors
            p.close()
    b.close()
server.shutdown()
print('PASS',engine,'8 layouts, navigation, forms, guest data, offline map, account and backup checks')
