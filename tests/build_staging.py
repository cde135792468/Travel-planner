"""Produce a standalone Vercel preview directory after staging is approved.
Only Supabase public sb_publishable keys may appear in the static client.
"""
import os
from pathlib import Path
import re
import shutil
import sys


def build(ref, public_key, output):
    html = Path('index.html').read_text()
    if not re.fullmatch('[a-z]{20}', ref) or ref in html:
        raise ValueError('Require a distinct test project ref')
    if not re.fullmatch('sb_publishable_[A-Za-z0-9_-]{16,100}', public_key) or public_key in html:
        raise ValueError('Require a distinct publishable test key')
    start = html.index('  // BEGIN SUPABASE CLIENT')
    end = html.index('  // END SUPABASE CLIENT', start)
    client = """  // BEGIN SUPABASE CLIENT
  fields.before('真實雲端測試環境 · 請只使用專用測試帳號與虛構資料')
  if(!window.supabase){status('雲端元件載入失敗');return}
  const db=window.supabase.createClient('https://%s.supabase.co','%s',authOptions)

""" % (ref,public_key)
    html = html[:start]+client+html[end:]
    if re.findall(r'https://([a-z]+)\.supabase\.co',html)!=[ref] or 'previewClient' in html:
        raise ValueError('Unexpected endpoint or mock client in build')
    output.mkdir(exist_ok=False)
    (output/'index.html').write_text(html)
    shutil.copy('map.js',output/'map.js')
    shutil.copytree('api',output/'api')


if __name__=='__main__':
    build(os.environ['STAGING_PROJECT_REF'],os.environ['STAGING_PUBLISHABLE_KEY'],Path(sys.argv[1]))
