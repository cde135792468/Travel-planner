"""Two isolated devices, real browser SDK, no external requests."""
import base64
import json
import os
import time
from pathlib import Path
from urllib.parse import urlparse, parse_qs
from playwright.sync_api import sync_playwright

from tempfile import TemporaryDirectory
from build_staging import build

# Exercise the standalone staging client with HTTP interception only.
temporary=TemporaryDirectory()
staging=Path(temporary.name)/'site'
build('z'*20,'sb_publishable_'+'x'*24,staging)
app=(staging/'index.html').read_text() if os.getenv('TEST_STAGING_BUILD') else Path('index.html').read_text()
sdk = Path(os.environ['SDK_FILE']).read_text()
uid = '00000000-0000-4000-8000-000000000001'
user = dict(id=uid, email='a@example.test', aud='authenticated', role='authenticated')
def encode(data):
    return base64.urlsafe_b64encode(json.dumps(data).encode()).decode().rstrip('=')
token = '.'.join([encode(dict(alg='HS256')),encode(dict(sub=uid,session_id='fixture-session',exp=int(time.time())+3600)),encode('fixture')])
session = dict(user=user,access_token=token,token_type='bearer',expires_in=3600,refresh_token='fixture')
rows=[]
changes=[]
held_logout=[]
recoveries=[]
redirects=[]
exchanges=[]
verified=[]
throttle=False
delay_logout=False
errors=[]
origin='https://device.test/'

def route(r):
    if r.request.url.endswith('/map.js'):return r.fulfill(content_type='application/javascript',body=Path('map.js').read_text())
    req=r.request
    path=urlparse(req.url).path
    if req.url.split('?')[0]==origin:
        return r.fulfill(content_type='text/html',body=app)
    if req.url.startswith('https://cdn.jsdelivr.net/'):
        return r.fulfill(content_type='application/javascript',body=sdk)
    headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'GET,POST,PUT,OPTIONS',
             'Access-Control-Allow-Headers':req.headers.get('access-control-request-headers','*')}
    if req.method=='OPTIONS':
        return r.fulfill(status=204,headers=headers)
    if path=='/auth/v1/verify':
        data=req.post_data_json
        assert data['type']=='recovery'
        verified.append('hash' if data.get('token_hash') else 'otp')
        payload=session
    elif path=='/auth/v1/token':
        if 'grant_type=pkce' in req.url:
            assert req.post_data_json.get('code_verifier')
            exchanges.append('pkce')
        payload=session
    elif path in ['/auth/v1/signup','/auth/v1/recover']:
        assert 'redirect_to=https%3A%2F%2Fdevice.test%2F' in req.url
        if path.endswith('recover'):
            assert req.method=='POST'
            if throttle:
                return r.fulfill(status=429,headers=headers,json={'code':'over_email_send_rate_limit','message':'limited'})
            if req.post_data_json.get('code_challenge'):
                assert req.post_data_json['code_challenge_method']=='s256'
                redirects.append(parse_qs(urlparse(req.url).query)['redirect_to'][0])
            recoveries.append(req.post_data_json['email'])
        payload=user if path.endswith('signup') else {}
    elif path=='/auth/v1/user':
        if req.method=='PUT':
            assert len(req.post_data_json['password'])>=12
            changes.append('password')
        payload=user
    elif path=='/auth/v1/logout':
        if delay_logout:
            held_logout.append((r,headers))
            return
        return r.fulfill(status=204,headers=headers)
    elif path=='/rest/v1/workspace_sync':
        assert 'owner_id=eq.'+uid in req.url
        payload=rows[-1:]
    elif path=='/rest/v1/rpc/workspace_compare_swap':
        args=req.post_data_json
        assert args['p_owner']==uid
        payload=None
        if len(rows)==args['p_expected']:
            payload=len(rows)+1
            rows.append(dict(data=args['p_data'],revision=payload))
    else:
        errors.append(path)
        return r.abort()
    if path.startswith('/rest/'):
        assert req.headers['authorization']=='Bearer '+token
    r.fulfill(headers=headers,body=json.dumps(payload),content_type='application/json')

with sync_playwright() as pw:
    browser=getattr(pw,os.getenv('ENGINE','chromium')).launch(executable_path=os.getenv('BROWSER_PATH'))
    peer=pw.webkit.launch(executable_path=os.environ['PEER_WEBKIT']) if os.getenv('PEER_WEBKIT') else browser
    def device(engine=browser):
        p=engine.new_page()
        p.set_default_timeout(5000)
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.on('dialog',lambda d:d.accept())
        p.route('**/*',route)
        p.goto(origin)
        p.fill('#cloudEmail',user['email'])
        p.fill('#cloudPassword','fixture-password')
        p.click('#cloudLogin')
        p.click('#goMember')
        return p
    def wait(p,msg):
        p.locator('#syncStatus').filter(has_text=msg).wait_for()
    def edit(p,name):
        p.click('#goHome')
        p.fill('#homeName',name)
        p.click('#homeCreate')
        p.click('#goMember')
        p.click('#syncNow')
    try:
        a=device()
        a.click('#autoSync')
        wait(a,'已同步')
        edit(a,'裝置甲')
        wait(a,'已同步')
        b=device(peer)
        wait(b,'已同步')
        assert b.evaluate('s.name')=='裝置甲' and len(rows)==2
        b.click('#goHome')
        edit(a,'前景更新')
        wait(a,'已同步')
        b.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
        b.locator('#tripGrid').get_by_text('前景更新').wait_for()
        assert b.evaluate('trips.length')==3 and len(rows)==3
        b.context.set_offline(True)
        edit(a,'重連更新')
        wait(a,'已同步')
        b.context.set_offline(False)
        b.locator('#tripGrid').get_by_text('重連更新').wait_for()
        edit(a,'重新整理更新')
        wait(a,'已同步')
        b.reload()
        b.locator('#tripGrid').get_by_text('重新整理更新').wait_for()
        assert b.evaluate('trips.length')==5 and len(rows)==5
        b.click('#goMember')
        b.click('#autoSync')
        wait(b,'已同步')
        b.context.set_offline(True)
        edit(b,'裝置乙')
        wait(b,'離線')
        edit(a,'甲的新修改')
        wait(a,'已同步')
        b.context.set_offline(False)
        wait(b,'衝突')
        b.reload()
        b.click('#goMember')
        wait(b,'衝突')
        assert b.evaluate('s.name')=='裝置乙' and len(rows)==6
        b.click('#syncRestore')
        wait(b,'已同步')
        assert b.evaluate('s.name')=='甲的新修改'
        b.reload()
        b.click('#goMember')
        wait(b,'已同步')
        assert len(rows)==6
        # A re-created cloud row can reuse a revision with different trips.
        # Never push back a clean local copy merely because the versions match.
        rows[-1]['data']['trips'][-1]['name']='重建的雲端'
        b.evaluate("window.dispatchEvent(new Event('pageshow'))")
        wait(b,'衝突')
        assert len(rows)==6 and b.evaluate('s.name')=='甲的新修改'
        rows[-1]['data']['trips'][-1]['name']='甲的新修改'
        print('PASS first login, foreground, reconnect, reload, offline conflict, restore and no echo writes')
        b.click('#cloudLogout')
        b.wait_for_selector('#entry')
        b.fill('#cloudEmail',user['email'])
        b.fill('#cloudPassword','fixture-password')
        b.click('#cloudRegister')
        b.locator('#entryStatus').filter(has_text='驗證信').wait_for()
        def callback(kind):
            b.goto(origin+'?callback='+kind+'#access_token='+token+'&refresh_token=fixture&expires_in=3600&token_type=bearer&type='+kind)
        callback('signup')
        b.click('#goMember')
        # Deliberately hold the POST after the SDK has removed its local session.
        delay_logout=True
        with b.expect_request(lambda q: q.method=='POST' and urlparse(q.url).path=='/auth/v1/logout'):
            b.click('#cloudLogout')
        b.fill('#cloudEmail',user['email'])
        reset=b.get_by_role('button',name='忘記密碼')
        assert reset.is_disabled() and b.is_disabled('#cloudLogin') and b.is_disabled('#cloudRegister')
        assert b.inner_text('#entryStatus')=='正在完成登出…'
        assert len(held_logout)==1 and not recoveries
        pending,headers=held_logout.pop()
        delay_logout=False
        pending.fulfill(status=204,headers=headers)
        b.locator('#entryStatus').filter(has_text='已登出').wait_for()
        assert reset.is_enabled()
        with b.expect_response(lambda r: r.request.method=='POST' and urlparse(r.url).path=='/auth/v1/recover') as sent:
            reset.click()
        assert sent.value.ok and recoveries==[user['email']]
        b.locator('#entryStatus').filter(has_text='重設密碼信').wait_for()
        callback('recovery')
        b.fill('#memberPanel input[type=password]','new-fixture-password')
        b.get_by_text('更新密碼').click()
        b.wait_for_selector('#homeScreen')
        assert changes==['password']
        def fresh(suffix=''):
            p=browser.new_page()
            p.set_default_timeout(5000)
            p.on('pageerror',lambda e:errors.append(type(e).__name__))
            p.route('**/*',route)
            p.goto(origin+suffix)
            return p
        c=fresh()
        c.fill('#cloudEmail',user['email'])
        c.get_by_text('忘記密碼').click()
        c.locator('#entryStatus').filter(has_text='重設密碼信').wait_for()
        assert redirects and c.get_by_text('重新寄送',exact=False).is_disabled()
        c.reload()
        assert c.get_by_text('重新寄送',exact=False).is_disabled()
        target=redirects[-1]+('&' if '?' in redirects[-1] else '?')+'code=fixture'
        missing=fresh(target[len(origin):])
        missing.locator('#entryStatus').filter(has_text='原瀏覽器').wait_for()
        assert not exchanges
        c.goto(target)
        c.get_by_text('更新密碼').wait_for()
        assert c.url==origin and exchanges==['pkce']
        c.goto(origin+'?error=access_denied&error_code=otp_expired')
        c.get_by_text('更新密碼').wait_for()
        assert c.url==origin and exchanges==['pkce']
        c.fill('#memberPanel input[type=password]','second-fixture-password')
        c.get_by_text('更新密碼').click()
        c.wait_for_selector('#homeScreen')
        assert changes==['password','password']
        c.reload()
        c.wait_for_selector('#homeScreen')
        assert exchanges==['pkce']
        for sep in ['?','#']:
            failed=fresh(sep+'error=access_denied&error_code=otp_expired')
            failed.locator('#entryStatus').filter(has_text='已使用或失效').wait_for()
            assert failed.url==origin and not failed.get_by_text('更新密碼').is_visible()
            failed.close()
        h=fresh('#type=recovery&token_hash=fixture')
        h.get_by_text('確認重設密碼',exact=True).wait_for()
        assert not verified and h.url==origin
        h.get_by_text('確認重設密碼',exact=True).click()
        h.get_by_text('更新密碼').wait_for()
        assert verified==['hash']
        throttle=True
        d=fresh()
        d.fill('#cloudEmail',user['email'])
        d.get_by_text('忘記密碼').click()
        d.locator('#entryStatus').filter(has_text='寄信次數').wait_for()
        assert d.get_by_text('重新寄送',exact=False).is_disabled()
        d.get_by_placeholder('信中若有重設驗證碼',exact=False).fill('123456')
        d.get_by_text('驗證重設碼').click()
        d.get_by_text('更新密碼').wait_for()
        assert verified==['hash','otp']
        assert not errors,errors
        print('PASS PKCE single exchange, missing verifier, expired links, hash confirmation, throttle and OTP')
        print('PASS real SDK login, authenticated CAS, two devices, reload, logout, signup, email and recovery callbacks')
    finally:
        browser.close()
