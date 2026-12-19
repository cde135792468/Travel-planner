// Coordinates for common stops, including the built-in itinerary. Other names
// use Photon only when the user opens the map. Never submit the trip payload.
const itineraryMap = (() => {
  const places = new Map(Object.entries({
    '京都車站':[34.9858,135.7588], '京都站':[34.9858,135.7588], '京都駅':[34.9858,135.7588],
    '京都':[35.0116,135.7681], '大阪':[34.6937,135.5023], '大阪車站':[34.7025,135.4959],
    '大阪站':[34.7025,135.4959], '大阪駅':[34.7025,135.4959],
    '清水寺':[34.9949,135.785], '伏見稻荷大社':[34.9671,135.7727],
    '伏見稲荷大社':[34.9671,135.7727], '金閣寺':[35.0394,135.7292],
    '嵐山':[35.0094,135.6773], '祇園':[35.0037,135.775],
    '大阪城':[34.6873,135.5262], '大阪城公園':[34.6867,135.5298],
    '道頓堀':[34.6687,135.5013], '心齋橋':[34.6732,135.5019],
    '日本環球影城':[34.6654,135.4323], '東京塔':[35.6586,139.7454],
    '駁二藝術特區':[22.6199,120.2814], '鹽埕美食':[22.6236,120.2843],
    '西子灣':[22.625,120.264], '蓮池潭':[22.683,120.296],
    '高雄市立美術館':[22.6568,120.2861], '瑞豐夜市':[22.666,120.3002],
    '衛武營國家藝術文化中心':[22.6205,120.3395], '旗津':[22.612,120.269],
    '愛河':[22.625,120.288]
  }))
  const valid = v => Array.isArray(v) && v.length===2 && v.every(Number.isFinite)
    && Math.abs(v[0])<=85 && Math.abs(v[1])<=180
  const color = day => 'hsl('+Math.round((day*137.508+34)%360)+' 70% 35%)'
  let dispose, library, nextLookup=0
  function close(){dispose?.();dispose=null}
  function leaflet(){
    if(!library){
      const base='https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/'
      library=Promise.all(['css','js'].map(type=>new Promise((resolve,reject)=>{
        const css=type==='css'
        const node=document.createElement(css?'link':'script')
        node.crossOrigin='anonymous'
        node.integrity='sha256-'+(css?'p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=':'20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=')
        node.onload=resolve
        node.onerror=()=>reject(Error('Leaflet'))
        if(css){node.rel='stylesheet';node.href=base+'leaflet.css'}
        else node.src=base+'leaflet.js'
        document.head.append(node)
      }))).catch(e=>{library=null;throw e})
    }
    return library
  }
  async function locate(name,signal){
    // Limit requests to one at a time, with at least 1.1s between starts.
    const start=Math.max(Date.now(),nextLookup)
    nextLookup=start+1100
    await new Promise(resolve=>setTimeout(resolve,start-Date.now()))
    if(signal.aborted)return
    const controller=new AbortController()
    const cancel=()=>controller.abort()
    signal.addEventListener('abort',cancel,{once:true})
    const timer=setTimeout(cancel,7000)
    try{
      const r=await fetch('/api/places?q='+encodeURIComponent(name),{signal:controller.signal})
      if(!r.ok)throw Error('Photon')
      const {features}=await r.json()
      const result=features.find(f=>f.properties?.name===name)||features[0]
      const pos=result?.geometry?.coordinates?.slice().reverse()
      if(valid(pos))return pos
    }finally{
      clearTimeout(timer)
      signal.removeEventListener('abort',cancel)
    }
  }
  async function mount(root,trip,persist){
    close()
    const controller=new AbortController()
    let map, observer, layer, leaders, pins=[], day=0, editing=null, tileFailed=false
    dispose=()=>{controller.abort();observer?.disconnect();map?.remove()}
    const alive=()=>!controller.signal.aborted && root.isConnected
    const stops=trip.items.map((item,index)=>({item,index,name:String(item.name||'').trim()}))
      .sort((a,b)=>a.item.day-b.item.day||a.index-b.index)
    const cache=new Map(), dayCounts=new Map()
    for(const stop of stops){
      stop.n=(dayCounts.get(stop.item.day)||0)+1
      dayCounts.set(stop.item.day,stop.n)
      const pin=stop.item.mapPin
      stop.pos=pin?.name===stop.name && valid(pin.point)?pin.point:places.get(stop.name)
      stop.pending=!!stop.name&&!stop.pos
    }
    root.innerHTML=`<h3>我的行程地圖</h3><p>彩色編號標記是你的行程；底圖上的其他地名不是行程。編號每天重新計算。</p><div class="mapDays" aria-label="地圖日期"></div>
      <p role="status"></p><div class="atlas" aria-label="行程景點地圖"></div>
      <small class="tileNotice"></small><div class="stopList"></div>
      <small>地圖 © OpenStreetMap 貢獻者 · 地名查詢由 Photon 提供。未收錄的景點名稱會送出查詢，定位僅供參考。可在行程名稱補上城市，或點選「修正位置」。</small>`
    const find=q=>root.querySelector(q)
    const visible=()=>stops.filter(t=>!day||t.item.day===day)
    const describe=t=>'第 '+t.item.day+' 天 · '+t.item.time+' · '+t.name
    function link(t){
      const a=document.createElement('a')
      a.textContent='Google Maps 導航 ↗'
      a.target='_blank';a.rel='noopener noreferrer'
      a.href='https://www.google.com/maps/dir/?api=1&destination='+encodeURIComponent(t.pos?t.pos.join(','):t.name)
      return a
    }
    function detail(t){
      const box=document.createElement('div')
      box.textContent='我的行程 · '+t.n+'. '+describe(t)
      box.append(document.createElement('br'),link(t))
      return box
    }
    // Offset colliding markers in screen pixels. Keep the original coordinates
    // for navigation and draw a leader from the true position to the label.
    function separate(){
      leaders.clearLayers()
      const used=[], size=map.getSize()
      for(const [pin,pos] of pins){
        const anchor=map.latLngToContainerPoint(pos)
        let target=anchor
        if(map.getBounds().contains(pos)){
          for(let k=1;k<=120;k++){
            if(target.x>=17&&target.y>=17&&target.x<=size.x-17&&target.y<=size.y-17&&
              used.every(p=>p.distanceTo(target)>34))break
            const angle=k*2.4,r=36*Math.ceil(k/8)
            target=anchor.add([Math.cos(angle)*r,Math.sin(angle)*r])
          }
          used.push(target)
        }
        const end=map.containerPointToLatLng(target)
        if(target!==anchor)L.polyline([pos,end],{interactive:false,color:'#33463d',weight:2}).addTo(leaders)
        pin.setLatLng(target===anchor?pos:end)
      }
    }
    function draw(fit=true){
      if(!alive())return
      const shown=visible(), points=shown.filter(t=>t.pos)
      const pending=shown.filter(t=>t.pending).length
      find('[role=status]').textContent=editing?'請點選「'+editing.name+'」的正確位置，再按一次修正可取消。':
        !shown.length?'尚無景點，請先新增每日行程。':
        '已定位 '+points.length+' / '+shown.length+(pending?' · 查詢中…':points.length<shown.length?' · 部分景點未定位，請手動設定':'')
      const list=find('.stopList')
      list.replaceChildren()
      pins=[]
      layer?.clearLayers()
      if(map&&points.length&&fit)map.fitBounds(points.map(t=>t.pos),{padding:[40,44],maxZoom:15,animate:false})
      for(const t of shown){
        const row=document.createElement('div'), btn=document.createElement('button')
        row.className='stopRow'
        btn.textContent=t.n+'. '+describe(t)+(t.pos?'':t.pending?'（查詢中）':'（未定位）')
        btn.style.borderLeft='6px solid '+color(t.item.day)
        btn.disabled=!map||!t.pos
        row.append(btn,link(t))
        if(map){
          const edit=document.createElement('button')
          edit.textContent=editing===t?'取消修正':'修正位置'
          edit.onclick=()=>{editing=editing===t?null:t;draw(false);find('.atlas').scrollIntoView({block:'center'})}
          row.append(edit)
        }
        list.append(row)
        if(!map||!t.pos)continue
        const icon=L.divIcon({className:'tripPin',iconSize:[32,32],iconAnchor:[16,16],
          html:'<span style="background:'+color(t.item.day)+';border:2px solid white;box-shadow:0 1px 5px #0008;font-size:11px">'+Number(t.item.day)+'-'+t.n+'</span>'})
        const pin=L.marker(t.pos,{icon,title:describe(t)}).addTo(layer).bindPopup(detail(t))
        pins.push([pin,t.pos])
        pin.getElement().setAttribute('aria-label',describe(t))
        btn.onclick=()=>{map.setView(t.pos,Math.max(map.getZoom(),15),{animate:false});pin.openPopup();find('.atlas').scrollIntoView({block:'center'})}
      }
      if(map)separate()
    }
    for(let i=0;i<=trip.days;i++){
      const b=document.createElement('button')
      b.textContent=i?'第 '+i+' 天':'全部景點'
      if(i)b.style.borderBottom='4px solid '+color(i)
      b.setAttribute('aria-pressed',String(i===day))
      b.onclick=()=>{
        day=i;editing=null
        for(const x of find('.mapDays').children)x.setAttribute('aria-pressed',String(x===b))
        draw()
      }
      find('.mapDays').append(b)
    }
    draw()
    try{await leaflet()}catch{
      if(alive())find('.atlas').textContent='地圖載入失敗，請使用下方 Google Maps 連結或重新開啟地圖。'
      return
    }
    if(!alive())return
    map=L.map(find('.atlas'),{scrollWheelZoom:false,zoomAnimation:false}).setView([25,125],3)
    layer=L.layerGroup().addTo(map)
    leaders=L.layerGroup().addTo(map)
    map.on("moveend",separate)
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{
      maxZoom:19,attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
    }).on('tileerror',()=>{
      if(!tileFailed&&alive())find('.tileNotice').textContent='部分底圖無法載入，仍可使用下方導航連結。'
      tileFailed=true
    }).addTo(map)
    map.on('click',e=>{
      if(!editing||!alive())return
      editing.pos=[e.latlng.lat,e.latlng.lng]
      editing.item.mapPin={name:editing.name,point:editing.pos}
      editing.pending=false
      editing=null
      persist();draw()
    })
    observer=new ResizeObserver(()=>{if(alive()&&root.offsetWidth){map.invalidateSize();draw(!editing)}})
    observer.observe(find('.atlas'))
    draw()
    for(const t of stops){
      if(!alive())return
      if(!t.pending)continue
      if(!cache.has(t.name)){
        try{cache.set(t.name,await locate(t.name,controller.signal))}catch{cache.set(t.name,null)}
      }
      if(!alive())return
      if(!t.pending)continue
      t.pending=false
      t.pos=cache.get(t.name)
      draw(!editing)
    }
  }
  return {mount,close}
})()
