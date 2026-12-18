'use strict'
const $ = (q) => document.querySelector(q)
const app = $('#app'),
  sheet = $('#sheet')
const esc = (v) =>
  String(v ?? '').replace(
    /[&<>"']/g,
    (c) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[
        c
      ],
  )
const icon = (name) =>
  `<svg class="i" aria-hidden="true"><use href="#glyph-${name}"/></svg>`
const act = (a, name, ic = '', cls = 'text') =>
  `<button type="button" data-do="${a}" class="${cls}">${ic ? icon(ic) : ''}${name}</button>`
const ico = (a, label, ic, cls = '') =>
  `<button type="button" class="icon ${cls}" data-do="${a}" aria-label="${esc(label)}" title="${esc(label)}">${icon(ic)}</button>`
const chip = (ic, style = '') =>
  `<span class="tileIcon ${style}">${icon(ic)}</span>`
const brand = (cls = '') =>
  act(
    'nav:0',
    '<img alt="" src="brand.svg"><span><b>旅途</b><small>Travel Planner</small></span>',
    '',
    'brand ' + cls,
  )
const money = (n) => 'NT$ ' + n.toLocaleString('zh-TW')
const iso = (d) =>
  [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0'),
  ].join('-')
const shift = (date, days) => {
  let d = new Date(date + 'T12:00:00')
  d.setDate(d.getDate() + days)
  return iso(d)
}
const today = iso(new Date())
const short = (d) => d.slice(5).replace('-', '/')
const dates = (t) =>
  t.date.replaceAll('-', '.') +
  ' — ' +
  short(shift(t.date, t.days - 1)).replace('/', '.') +
  '　·　' +
  t.days +
  ' 天'
const daysLeft = (t) =>
  Math.round((Date.parse(t.date) - Date.parse(today)) / 86400000)
const state = (t) =>
  daysLeft(t) > 0 ? '即將出發' : daysLeft(t) > -t.days ? '旅行中' : '旅行回憶'
const cat = ['交通', '住宿', '餐飲', '門票', '購物', '其他'],
  catIcons = [
    'train-front',
    'bed-double',
    'utensils',
    'ticket',
    'shopping-bag',
    'wallet',
  ]
const pages = ['首頁', '行程', '探索', '旅費', '我的'],
  icons = ['house', 'calendar-days', 'map', 'wallet', 'user-round']
let uid = 100
function trip(name, art, date, days, events = []) {
  return {
    id: uid++,
    name,
    art,
    date,
    days,
    events: events.map(([day, time, name, note, ic, x, y]) => ({
      id: uid++,
      day,
      time,
      name,
      note,
      ic,
      x,
      y,
      fav: false,
    })),
    budget: 30000,
    expenses: [],
    pack: ['護照與證件', '行動電源', '轉接插頭', '隨身藥品', '防曬用品'].map(
      (name) => ({ name, done: false }),
    ),
    booking: '',
  }
}
let trips = [
  trip('京都・奈良', 'kyoto', shift(today, 18), 5, [
    [
      1,
      '08:20',
      '京都車站',
      '寄放行李，搭乘市巴士前往東山。',
      'train-front',
      35,
      82,
    ],
    [
      1,
      '09:30',
      '清水寺',
      '沿著清水坂慢慢走，從舞台眺望市區。',
      'landmark',
      80,
      58,
    ],
    [
      1,
      '12:00',
      '二年坂午餐',
      '在町家裡享用湯豆腐與季節小菜。',
      'utensils',
      72,
      47,
    ],
    [
      1,
      '14:30',
      '祇園花見小路',
      '午後散步，停下來喝一杯抹茶。',
      'coffee',
      62,
      39,
    ],
    [1, '17:30', '鴨川河畔', '在四條大橋附近等夕陽。', 'camera', 49, 47],
    [
      2,
      '09:00',
      '嵐山竹林',
      '從野宮神社一路步行到大河內山莊。',
      'mountain',
      10,
      38,
    ],
    [
      2,
      '12:20',
      '渡月橋',
      '找一間河畔餐廳，欣賞桂川風景。',
      'utensils',
      15,
      55,
    ],
    [3, '10:00', '奈良公園', '從近鐵奈良站出發，散步看鹿。', 'camera', 82, 82],
    [4, '08:00', '伏見稻荷大社', '穿過千本鳥居。', 'landmark', 67, 76],
    [5, '11:30', '錦市場', '買些伴手禮，再前往車站。', 'shopping-bag', 40, 53],
  ]),
  trip('富士山・河口湖', 'fuji', shift(today, 68), 4, [
    [1, '08:00', '河口湖', '湖畔散步', 'mountain', 40, 40],
  ]),
  trip('瀨戶內海', 'coast', shift(today, -102), 6, [
    [1, '10:00', '直島', '海邊散步', 'waves', 50, 48],
  ]),
]
trips[0].expenses = [
  ['來回機票', 7600, 0],
  ['町家住宿', 5400, 1],
  ['關西交通票券', 1450, 0],
  ['抹茶與甜點', 380, 2],
].map(([name, cost, cat]) => ({ id: uid++, name, cost, cat }))
trips[0].booking = '桃園 TPE → 關西 KIX · 07:10\n京都東山町家 · 15:00 入住'
trips[0].pack[0].done = true
trips[0].events[1].fav = true
let cooldownUntil = 0,
  cooldownTimer
let current = trips[0].id,
  page = 0,
  day = 1,
  filter = 0,
  query = '',
  savedOnly = false,
  selected = 0,
  backups = [],
  auth = '',
  timer,
  preview = false
const tripNow = () => trips.find((t) => t.id === current)
const auto = matchMedia('(prefers-color-scheme: dark)')
let dark = auto.matches,
  manual = false
function theme() {
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'
  $('meta[name=theme-color]').content = dark ? '#172520' : '#F7F7F2'
}
auto.addEventListener('change', (e) => {
  if (!manual) {
    dark = e.matches
    theme()
    render()
  }
})
theme()
const mode = () =>
  ico('theme', dark ? '切換淺色' : '切換深色', dark ? 'sun' : 'moon')
function toast(msg) {
  clearTimeout(timer)
  $('#notice').textContent = msg
  timer = setTimeout(() => ($('#notice').textContent = ''), 3200)
}
const row = (a, ic, title, desc = '', tone = '') =>
  `<button type="button" class="line" data-do="${a}">${chip(ic, tone)}<span class="grow safe"><b>${esc(title)}</b><small>${esc(desc)}</small></span>${icon('chevron-right')}</button>`
function rail() {
  return `<aside>${brand()}<nav aria-label="主要導覽">${pages.map((p, i) => `<button data-do="nav:${i}" ${i === page ? 'aria-current="page"' : ''}>${icon(icons[i])}${p}</button>`).join('')}</nav>
 <div class="railEnd"><div class="stamp" aria-hidden="true">旅 途${icon('mountain')}JOURNAL</div><p class="quote">每一段旅程，都是故事。</p>
 ${act('nav:4', `<span class="avatar">${icon('user-round')}</span><div class="grow">訪客模式<small>V2.3 互動原型</small></div>`, '', 'row')}</div></aside>`
}
function head(title, over, action = '') {
  return `<header class="top"><div class="safe"><div class="eyebrow">${over}</div><h1>${title}</h1></div><div class="actions">${action}</div></header>`
}
const section = (title, body, more = '') =>
  `<section class="section"><div class="between"><h2>${title}</h2>${more}</div>${body}</section>`
function journey(t) {
  return act(
    'select:' + t.id,
    `<span class="postcard ${t.art}"></span><span class="grow safe"><span class="badge">${state(t)}</span><b style="display:block">${esc(t.name)}</b><small>${dates(t)}</small></span>${icon('chevron-right')}`,
    '',
    'card tripInfo',
  )
}
function home(t) {
  const n = daysLeft(t),
    count = n > 0 ? `距離出發 <strong>${n}</strong> 天` : state(t)
  const tag = { kyoto: '秋 日', coast: '海 岸', fuji: '山 色' }[t.art]
  const actions = [
    ['nav:1', 'calendar-days', '每日行程', t.events.length + ' 個行程', ''],
    [
      'pack',
      'backpack',
      '行李清單',
      t.pack.filter((x) => x.done).length + ' / ' + t.pack.length + ' 已備妥',
      'gold',
    ],
    [
      'booking',
      'plane',
      '交通住宿',
      t.booking ? '查看預訂筆記' : '新增預訂筆記',
      'blue',
    ],
    ['nav:3', 'wallet', '旅費管理', money(total(t)), 'clay'],
  ]
  return `<div class="mobile between" style="margin-bottom:22px">${brand('mobile')}<div class="row">${mode()}${ico('nav:4', '我的訪客帳戶', 'user-round')}</div></div>
 ${head('我的旅程', '<span class="desktop">Travel journal</span><span class="mobile">V2.3　訪客原型</span>', `<span class="desktop">${mode()}</span>` + act('create', '新增旅程', 'plus', 'primary'))}
 <section class="hero ${t.art}">
 <span class="seal">${tag}</span><span class="count">${icon('plane')}${count}</span>
 <div class="safe"><div class="eyebrow">Journey No. ${String(trips.indexOf(t) + 1).padStart(2, '0')}　/　${t.days} Days</div><h2>${esc(t.name)}</h2>
 <div class="row">${icon('calendar')}${dates(t)}</div></div>
 ${act('nav:1', '查看行程' + icon('arrow-right'), '', 'primary')}</section>
 ${section('旅程捷徑', `<div class="shortcuts">${actions.map(([a, i, label, sub, c]) => act(a, chip(i, c) + `<span>${label}<small>${sub}</small></span>`, '', 'card quick')).join('')}</div>`)}
 ${section(
   '其他旅程',
   `<div class="trips">${trips
     .filter((x) => x !== t)
     .slice(0, 2)
     .map(journey)
     .join('')}</div>`,
   act('all', '全部旅程' + icon('chevron-right')),
 )}
 <p class="note" style="margin-top:22px">互動原型 · 使用虛構資料，重新整理後重置。請勿輸入私人資料。</p>`
}
const tabs = (t, explore = false) =>
  `<div class="tabs" aria-label="選擇日期">${Array.from({ length: t.days + 1 }, (_, i) => (!i && !explore ? '' : `<button data-do="${explore ? 'filter' : 'day'}:${i}" aria-pressed="${(explore ? filter : day) === i}">${i ? `<small>DAY ${String(i).padStart(2, '0')}</small>${short(shift(t.date, i - 1))}` : '全部景點'}</button>`)).join('')}</div>`
const events = (t) =>
  [...t.events].sort((a, b) => a.day - b.day || a.time.localeCompare(b.time))
function timeline(t, d) {
  const items = events(t).filter((x) => x.day === d)
  return `<section class="card stack"><div class="between"><h2>第 ${d} 天 · ${short(shift(t.date, d - 1))}</h2><small>${items.length} 個行程</small></div>
 <div class="timeline">${items.map((x) => `<article class="event"><time>${x.time}</time>${chip(x.ic, x.ic === 'utensils' ? 'gold' : x.ic === 'train-front' ? 'blue' : '')}<div class="between" style="align-items:start"><div class="safe"><h3>${esc(x.name)}</h3><span class="note">${esc(x.note)}</span></div>${ico('event:' + x.id, '編輯 ' + x.name, 'pencil', 'plain')}</div></article>`).join('') || '<p class="note">今天還沒有行程。</p>'}</div>
 ${act('event', '新增行程', 'plus', 'secondary full')}</section>`
}
function itinerary(t) {
  return (
    head(
      esc(t.name),
      'Itinerary　/　每日行程',
      ico('trip', '編輯旅程', 'pencil') +
        ico('print', '列印全部行程', 'printer'),
    ) +
    tabs(t) +
    `<div class="split"><div class="stack">${(preview ? Array.from({ length: t.days }, (_, i) => i + 1) : [day]).map((d) => timeline(t, d)).join('')}</div>
 <div class="stack"><div class="card stack"><div class="postcard ${t.art}" style="height:136px;border-radius:14px"></div><h3>交通與住宿</h3><p class="note">${esc(t.booking || '尚未加入預訂資訊')}</p>${act('booking', '編輯預訂筆記', 'pencil', 'secondary noprint')}</div>
 <div class="card noprint">${row('seeDay', 'map', '探索當日景點', '查看示意地圖')}${row('pack', 'backpack', '行李清單', '準備出發', 'gold')}${row('all', 'luggage', '切換旅程')}</div></div></div>`
  )
}
const total = (t) => t.expenses.reduce((a, x) => a + x.cost, 0)
function expenses(t) {
  const sum = total(t),
    pct = Math.round((100 * sum) / t.budget)
  return (
    head('旅費管理', esc(t.name), act('expense', '記一筆', 'plus', 'primary')) +
    `<div class="split pair"><div class="stack"><section class="card budget">
 <div><small>已支出 · 新台幣</small><strong>${money(sum)}</strong><small>${sum > t.budget ? '超出預算' : '剩餘預算'}　${money(Math.abs(t.budget - sum))}</small></div><div class="ring" style="--pct:${Math.min(pct, 100)}%"><b>${pct > 999 ? '999+' : pct}%</b></div></section>
 <section class="card stack"><div class="between"><h2>支出分類</h2>${act('budget', '預算 ' + money(t.budget), 'pencil')}</div>
 ${
   cat
     .map((name, i) => {
       const n = t.expenses
         .filter((x) => x.cat === i)
         .reduce((a, x) => a + x.cost, 0)
       return n
         ? `<div><div class="between"><span>${name}</span><b>${money(n)}</b></div><meter aria-label="${name}" max="${sum}" value="${n}"></meter></div>`
         : ''
     })
     .join('') || '<p>尚無支出</p>'
 }</section></div>
 <section class="card"><h2 style="margin-bottom:16px">支出明細</h2>${
   t.expenses
     .slice()
     .reverse()
     .map(
       (x) =>
         `<button class="line" data-do="expense:${x.id}">${chip(catIcons[x.cat], ['blue', 'gold', 'clay'][x.cat % 3])}<span class="grow safe"><b>${esc(x.name)}</b><small>${cat[x.cat]}</small></span><b>${money(x.cost)}</b></button>`,
     )
     .join('') || '<p class="note">按「記一筆」記錄第一筆支出。</p>'
 }</section></div>`
  )
}
function explore(t) {
  return (
    head(
      '探索景點',
      esc(t.name),
      ico('favorites', '只看收藏', 'heart', savedOnly ? 'selected' : ''),
    ) +
    tabs(t, true) +
    `<div class="split"><section id="mapArea" class="stack"></section><section class="card stack"><div class="slot"><input type="search" aria-label="搜尋行程景點" id="search" value="${esc(query)}" placeholder="搜尋行程景點"></div><div id="places"></div></section></div>`
  )
}
function pins() {
  const t = tripNow(),
    all = events(t),
    list = all.filter(
      (x) =>
        (!filter || filter === x.day) &&
        (!savedOnly || x.fav) &&
        x.name.toLowerCase().includes(query.toLowerCase()),
    )
  const x = list.find((i) => i.id === selected) || list[0]
  const positioned = list.filter(
    (i) => i.x && t.art === 'kyoto' && t.id === 100,
  )
  $('#mapArea').innerHTML =
    `<div class="atlas" aria-label="京都與奈良示意地圖">${positioned.map((i) => `<button class="pin ${x === i ? 'chosen' : ''}" aria-label="${esc(i.name)}" data-do="pin:${i.id}" style="left:${i.x}%;top:${i.y}%;--pin:hsl(${(i.day * 137) % 360} 44% 32%)"><span>${all.indexOf(i) + 1}</span></button>`).join('')}<span class="badge">京都・奈良示意圖 · 未連接定位</span></div>
 ${x ? `<div class="card between"><div class="safe"><small>DAY ${x.day}　${x.time} ${positioned.includes(x) ? '' : ' · 未定位'}</small><h2>${esc(x.name)}</h2><p class="note">${esc(x.note)}</p></div>${ico('fav:' + x.id, x.fav ? '取消收藏' : '收藏景點', 'heart', x.fav ? 'selected' : '')}</div>` : ''}
 <p class="note">僅展示示範路線，實際地圖與 Google Maps 導航待整合。</p>`
  $('#places').innerHTML =
    `<div class="between"><h3>${savedOnly ? '收藏景點' : '行程景點'} · ${list.length}</h3>${act('favorites', savedOnly ? '顯示全部' : '只看收藏')}</div><div class="scroll">${list.map((i) => row('pin:' + i.id, i.fav ? 'heart' : i.ic, i.name, 'DAY ' + i.day + '　' + i.time, i === x ? 'gold' : '')).join('') || '<p class="note">沒有符合條件的景點。</p>'}</div>`
}
function account() {
  return (
    head('我的', 'My journal', mode()) +
    `<div class="split pair"><div class="stack">
 <section class="card stack"><div class="row">${chip('user-round')}<div><h2>訪客模式</h2><small>V2.3 · 虛構資料</small></div></div><p class="note">此原型不會連接會員或雲端資料。重新整理將清除本次操作。</p>${act('auth:login', '登入或註冊', 'user-round', 'primary')}</section>
 <section class="card">${row('theme', dark ? 'sun' : 'moon', '外觀', dark ? '深色 · 切換至淺色' : '淺色 · 切換至深色')}${row('auth:forgot', 'shield-check', '帳號安全', '重設密碼畫面 · 未串接')}${row('all', 'luggage', '我的旅程', trips.length + ' 趟旅程')}</section></div>
 <div class="stack"><section class="card stack"><div class="between"><h2>雲端同步</h2><span class="badge">${icon('cloud-off')}未連線</span></div><p class="note">最後同步：無紀錄。原型未啟用自動上傳與跨裝置同步。</p>${act('conflict', '預覽版本衝突處理', 'cloud', 'secondary')}</section>
 <section class="card stack"><h2>本機備份</h2><p class="note">僅於本次頁面暫存，重新整理前可匯出 JSON。</p>${act('snapshot', '建立暫存備份', 'plus', 'secondary')}${act('export', '匯出目前資料', 'download')}<div>${backups.map((b, i) => row('copy:' + i, 'rotate-ccw', b.data.map((x) => x.name).join('、'), b.time)).join('')}</div></section></div></div>`
  )
}
const field = (label, name, value = '', type = 'text', extra = '') =>
  `<label class="field">${label}<input required type="${type}" name="${name}" value="${esc(value)}" ${extra}></label>`
const note = (label, value = '') =>
  `<label class="field">${label}<textarea rows="3" name="note" maxlength="500">${esc(value)}</textarea></label>`
const pwd = (label) =>
  `<div class="field"><label for="pw">${label}</label><div class="slot"><input id="pw" type="password" required minlength="12" autocomplete="off" placeholder="至少 12 個字元">${ico('eye', '顯示密碼', 'eye', 'plain')}</div></div>`
function updateCooldown() {
  clearTimeout(cooldownTimer)
  const button = $('[data-do="cooldown"]')
  if (!button) return
  const seconds = Math.ceil((cooldownUntil - Date.now()) / 1000)
  button.disabled = seconds > 0
  button.textContent =
    seconds > 0
      ? '倒數示意 · ' + seconds + ' 秒後可重寄（未寄信）'
      : '預覽重寄倒數（不寄信）'
  if (seconds > 0) cooldownTimer = setTimeout(updateCooldown, 1000)
}
function authPage() {
  const names = {
    login: '歡迎回來',
    register: '建立帳號',
    forgot: '忘記密碼',
    reset: '設定新密碼',
  }
  return `<div class="auth"><div class="poster kyoto"><div class="eyebrow">Travel Planner　/　旅途</div><h1>每一段旅程，<br>都是故事。</h1></div><main id="main" class="authBox" tabindex="-1">
 <div class="between">${brand()}${mode()}</div><h1>${names[auth]}</h1>
 <p class="note">獨立原型 · 請用虛構帳密。尚未連線，不會登入、寄信或更改密碼。</p>
 <form id="auth" novalidate autocomplete="off">
 ${auth === 'reset' ? '' : field('電子郵件', 'email', '', 'email', 'placeholder="sample@example.com"')}
 ${auth === 'forgot' ? '' : pwd(auth === 'reset' ? '新密碼' : '密碼')}
 ${auth === 'login' ? ' <div class="between"><span></span>' + act('auth:forgot', '忘記密碼？') + '</div>' : ''}
 <p role="alert" class="error"></p><button class="primary">${{ login: '登入', register: '註冊', forgot: '寄送重設連結', reset: '更新密碼' }[auth]}（原型）</button></form>
 ${['register', 'forgot'].includes(auth) ? act('cooldown', '預覽重寄倒數（不寄信）') : ''}
 ${auth === 'forgot' ? act('auth:reset', '預覽新密碼畫面', 'lock-keyhole') : ''}
 ${auth === 'login' ? act('auth:register', '第一次使用？ 建立帳號') : act('auth:login', '返回登入', 'arrow-left')}
 ${act('nav:0', '返回訪客旅程', 'compass', 'secondary')}</main></div>`
}
function render(top = false) {
  const t = tripNow()
  app.innerHTML = auth
    ? authPage()
    : rail() +
      `<main id="main" tabindex="-1"><div class="content">${[home, itinerary, explore, expenses, account][page](t)}</div></main>`
  if (auth) updateCooldown()
  if (!auth && page === 2) pins()
  const active = $('.tabs [aria-pressed=true]')
  if (active)
    active.parentElement.scrollLeft = Math.max(
      0,
      active.offsetLeft - active.parentElement.offsetLeft - 120,
    )
  if (top) {
    clearTimeout(timer)
    $('#notice').textContent = ''
    window.scrollTo(0, 0)
    $('#main').focus({ preventScroll: true })
  }
}
function openSheet(title, body, form = '') {
  sheet.innerHTML =
    `<div class="between" style="margin-bottom:16px"><h2 id="sheetTitle">${title}</h2>${ico('close', '關閉', 'x', 'plain')}</div>` +
    (form
      ? `<form class="stack" id="edit" data-form="${form}">${body}<p class="error" role="alert"></p><button class="primary">儲存</button></form>`
      : `<div class="stack">${body}</div>`)
  sheet.setAttribute('aria-labelledby', 'sheetTitle')
  if (!sheet.open) sheet.showModal()
  sheet.scrollTop = 0
}
function backup() {
  backups.unshift({
    time: new Date().toLocaleString('zh-TW'),
    data: structuredClone(trips),
    current,
  })
}
function download(data) {
  const a = document.createElement('a')
  a.download = 'travel-v23-demo.json'
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }),
  )
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 5000)
}
function pack() {
  openSheet(
    '行李清單',
    tripNow()
      .pack.map(
        (p, i) =>
          `<label class="choice"><input type="checkbox" data-pack="${i}" ${p.done ? 'checked' : ''}><span>${esc(p.name)}</span></label>`,
      )
      .join('') +
      '<form id="packing" class="row"><input name="item" maxlength="36" aria-label="新物品" placeholder="加入物品" required><button class="secondary">新增</button></form>' +
      act('close', '完成', '', 'primary'),
  )
}
function nav(p) {
  sheet.close()
  auth = ''
  page = p
  filter = 0
  savedOnly = false
  query = ''
  selected = 0
  render(true)
}
function editTrip(t) {
  const edit = !!t
  openSheet(
    edit ? '編輯旅程' : '新增旅程',
    field(
      '旅程名稱',
      'name',
      t?.name || '',
      'text',
      'maxlength="32" placeholder="例如：京都散步"',
    ) +
      field('出發日', 'date', t?.date || today, 'date', 'max="9998-12-31"') +
      field('天數', 'days', t?.days || 3, 'number', 'min="1" max="30"') +
      `<label class="field">封面<select name="art">${['kyoto', 'fuji', 'coast'].map((x, i) => `<option value="${x}" ${t?.art === x ? 'selected' : ''}>${['秋日古都', '富士山景', '海岸日光'][i]}</option>`).join('')}</select></label>`,
    edit ? 'trip' : 'create',
  )
}
document.addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-do]')
  if (!btn) return
  const [a, v] = btn.dataset.do.split(':'),
    id = Number(v),
    t = tripNow()
  switch (a) {
    case 'nav':
      return nav(id)
    case 'theme':
      dark = !dark
      manual = true
      theme()
      render()
      return
    case 'auth':
      auth = v
      render(true)
      return
    case 'cooldown':
      cooldownUntil = Date.now() + 60000
      updateCooldown()
      return
    case 'eye': {
      const p = $('#pw'),
        hide = p.type === 'text'
      p.type = hide ? 'password' : 'text'
      btn.setAttribute('aria-label', hide ? '顯示密碼' : '隱藏密碼')
      btn.title = btn.getAttribute('aria-label')
      btn.innerHTML = icon(hide ? 'eye' : 'eye-off')
      return
    }
    case 'close':
      sheet.close()
      return
    case 'all':
      return openSheet(
        '全部旅程',
        trips.map(journey).join('') +
          act('create', '新增旅程', 'plus', 'secondary'),
      )
    case 'select':
      current = id
      day = 1
      nav(0)
      return
    case 'create':
      return editTrip()
    case 'trip':
      return editTrip(t)
    case 'booking':
      return openSheet(
        '交通與住宿',
        note('預訂筆記 · 請使用虛構資料', t.booking),
        'booking',
      )
    case 'pack':
      return pack()
    case 'day':
      day = id
      break
    case 'event': {
      const x = t.events.find((x) => x.id === id)
      return openSheet(
        x ? '編輯行程' : '新增行程',
        field('時間', 'time', x?.time || '10:00', 'time') +
          field('景點名稱', 'name', x?.name, 'text', 'maxlength="45"') +
          note('筆記', x?.note) +
          (x ? act('removeEvent:' + id, '刪除行程', 'trash-2', 'warn') : ''),
        a + ':' + (id || 0),
      )
    }
    case 'removeEvent':
      if (!confirm('刪除這個示範行程？')) return
      t.events = t.events.filter((x) => x.id !== id)
      sheet.close()
      break
    case 'print':
      window.print()
      return
    case 'seeDay':
      nav(2)
      filter = day
      break
    case 'filter':
      filter = id
      selected = 0
      break
    case 'favorites':
      savedOnly = !savedOnly
      break
    case 'pin':
      selected = id
      pins()
      if (matchMedia('(max-width:1140px)').matches)
        $('#mapArea').scrollIntoView({ block: 'nearest' })
      return
    case 'fav': {
      const x = t.events.find((x) => x.id === id)
      x.fav = !x.fav
      pins()
      return
    }
    case 'expense': {
      const x = t.expenses.find((x) => x.id === id)
      return openSheet(
        x ? '編輯支出' : '新增支出',
        field('項目', 'name', x?.name, 'text', 'maxlength="36"') +
          field(
            '金額（新台幣）',
            'cost',
            x?.cost,
            'number',
            'min="1" max="99999999"',
          ) +
          `<label class="field">類別<select name="cat">${cat.map((c, i) => `<option value="${i}" ${i === x?.cat ? 'selected' : ''}>${c}</option>`).join('')}</select></label>` +
          (x ? act('removeCost:' + id, '刪除支出', 'trash-2', 'warn') : ''),
        a + ':' + (id || 0),
      )
    }
    case 'removeCost':
      if (!confirm('刪除這筆示範支出？')) return
      t.expenses = t.expenses.filter((x) => x.id !== id)
      sheet.close()
      break
    case 'budget':
      return openSheet(
        '調整預算',
        field(
          '預算（新台幣）',
          'cost',
          t.budget,
          'number',
          'min="1" max="99999999"',
        ),
        'budget',
      )
    case 'snapshot':
      backup()
      toast('已建立本次頁面的暫存備份')
      break
    case 'export':
      return download(trips)
    case 'copy': {
      const b = backups[id]
      return openSheet(
        '預覽備份',
        '<p>' +
          b.time +
          '</p>' +
          b.data
            .map(
              (x) =>
                `<p class="safe">${esc(x.name)} · ${x.days} 天 · ${x.events.length} 個行程</p>`,
            )
            .join('') +
          act('download:' + id, '匯出備份', 'download', 'secondary') +
          act('restore:' + id, '備份現在資料並還原', 'rotate-ccw', 'primary'),
      )
    }
    case 'download':
      return download(backups[id].data)
    case 'restore': {
      const b = backups[id]
      backup()
      trips = structuredClone(b.data)
      current = b.current
      day = 1
      sheet.close()
      toast('已還原示範資料，原資料已暫存')
      break
    }
    case 'conflict':
      return openSheet(
        '版本衝突 · 示意畫面',
        '<p>若另一部裝置已有新版本，將暫停同步，保留本機修改。本原型沒有雲端版本。</p>' +
          act('export', '匯出本機示範資料', 'download', 'secondary') +
          '<button disabled class="secondary">載入雲端（未連線）</button>' +
          act('close', '保留本機並關閉', '', 'primary'),
      )
  }
  render()
})
document.addEventListener('input', (e) => {
  if (e.target.id === 'search') {
    query = e.target.value
    pins()
  }
  if (e.target.dataset.pack !== undefined) {
    tripNow().pack[+e.target.dataset.pack].done = e.target.checked
    render()
  }
})
document.addEventListener('submit', (e) => {
  e.preventDefault()
  const f = e.target,
    d = Object.fromEntries(new FormData(f)),
    t = tripNow(),
    error = (m) => (f.querySelector('.error').textContent = m)
  if (f.id === 'auth') {
    if (
      f.elements.email &&
      (!d.email.trim() || !f.elements.email.validity.valid)
    )
      return error('請輸入有效的電子郵件地址。')
    if ($('#pw') && $('#pw').value.length < 12)
      return error('密碼至少需要 12 個字元。')
    return error('原型僅檢查輸入格式，尚未連線或送出資料。')
  }
  if (f.id === 'packing') {
    if (d.item.trim()) t.pack.push({ name: d.item.trim(), done: false })
    pack()
    render()
    return
  }
  const [key, ref] = f.dataset.form.split(':'),
    id = +ref
  if (d.name !== undefined && !d.name.trim()) return error('名稱不可空白。')
  if (key === 'create' || key === 'trip') {
    if (key === 'create') {
      const x = trip(d.name.trim(), d.art, d.date, +d.days)
      trips.unshift(x)
      current = x.id
      day = 1
      nav(0)
      return
    }
    if (t.events.some((i) => i.day > +d.days))
      return error('後續日期仍有行程，請先調整行程。')
    Object.assign(t, {
      name: d.name.trim(),
      art: d.art,
      date: d.date,
      days: +d.days,
    })
    day = Math.min(day, t.days)
  }
  if (key === 'booking') t.booking = d.note
  if (key === 'event') {
    let x = t.events.find((x) => x.id === id)
    if (!x) {
      x = { id: uid++, day, ic: 'map-pin', fav: false }
      t.events.push(x)
    }
    if (x.name !== d.name.trim()) delete x.x
    Object.assign(x, { name: d.name.trim(), time: d.time, note: d.note })
  }
  if (key === 'budget') t.budget = +d.cost
  if (key === 'expense') {
    let x = t.expenses.find((x) => x.id === id)
    if (!x) {
      x = { id: uid++ }
      t.expenses.push(x)
    }
    Object.assign(x, { name: d.name.trim(), cost: +d.cost, cat: +d.cat })
  }
  sheet.close()
  render()
})

addEventListener('beforeprint', () => {
  if (!auth && page === 1) {
    preview = true
    render()
  }
})
addEventListener('afterprint', () => {
  if (preview) {
    preview = false
    render()
  }
})
render()
