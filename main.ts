import { color, createScene, map as initial, x, z } from './scene.ts'
import { defense, directions, economy, play, price, provinces, reason, start, unit, version,
  type Command, type Game, type Hex, type Purchase } from './rules.ts'

const button = (id:string) => document.getElementById(id) as HTMLButtonElement
const show = (id:string,text:string) => document.getElementById(id)!.textContent = text
const player = (id:string|null) => id==='a' ? 'Синие' : id==='b' ? 'Красные' : 'Нейтральная земля'
const purchases:Purchase[] = [1,2,3,4,'factory','pillbox','bunker']
const titles = ['Пехота','Мотопехота','Лёгкий танк','Тяж. танк','Завод','ДОТ','Бункер']
let game = start(initial)
let map = game.map
let groups = provinces(map)
let selected:Hex|undefined
let buying:Purchase|undefined
let folded = false
let blast:Hex|undefined
let fired = 0

const chart = document.querySelector<HTMLCanvasElement>('#chart')!
const ctx = chart.getContext('2d')!
const {camera, renderer, scene, quality, update} = createScene(document.querySelector('#world')!)
const dialog = document.querySelector('dialog')!
let profile = 1
try {
  const saved = localStorage.getItem('graphics')
  if (saved === '0' || saved === '2') profile = Number(saved)
} catch { /* Хранилище недоступно */ }

let zoom = 1, cx = 0, cz = 0
let width = 0, height = 0, scale = 1
const paths = new Map<Hex,Path2D>()
const screenX = (h:Hex) => width/2+(x(h)-cx)*scale
const screenY = (h:Hex) => centerY()+(z(h)-cz)*scale*.8

const centerY = () => height/2-(height>540?60:0)
function draw() {
  paths.clear()
  const group = groups.find(p=>selected && p.cells.includes(selected))
  cx = Math.max(-7,Math.min(7,cx))
  cz = Math.max(-6,Math.min(6,cz))
  scale = Math.min(width/17.2, Math.max(120,height-(height>540?310:130))/11.8)*zoom
  const centerZ = cz+(height/2-centerY())/(scale*.8)
  camera.position.set(cx,24,centerZ+18)
  camera.lookAt(cx,0,centerZ)
  camera.right = width/(2*scale)
  camera.left = -camera.right
  camera.top = height/(2*scale)
  camera.bottom = -camera.top
  camera.updateProjectionMatrix()
  renderer.render(scene,camera)

  ctx.clearRect(0,0,width,height)
  ctx.lineJoin = ctx.lineCap = 'round'
  for (const h of map) {
    if (h.terrain === 'water') continue
    const path = new Path2D()
    const border = new Path2D()
    const active = group?.cells.includes(h)
    for (const [i,[q,r]] of directions.entries()) {
      const point = (angle:number) => [
        screenX(h)+scale*Math.cos(angle), screenY(h)+scale*.8*Math.sin(angle)
      ] as const
      const a = point((i-.5)*Math.PI/3)
      path.lineTo(...a)
      if (h.ownerId && !map.some(n => n.q===h.q+q && n.r===h.r+r && n.ownerId===h.ownerId)) {
        border.moveTo(...a)
        border.lineTo(...point((i+.5)*Math.PI/3))
      }
    }
    path.closePath()
    paths.set(h,path)
    ctx.strokeStyle = '#172d3044'
    ctx.lineWidth = 1
    ctx.stroke(path)
    if (!h.ownerId) continue
    ctx.fillStyle = color(h)+(active?'55':'32')
    ctx.fill(path)
    ctx.strokeStyle = active ? '#fff1ab' : color(h)
    ctx.lineWidth = active ? 4 : 2
    ctx.stroke(border)
  }
  for (const h of paths.keys()) {
    const px = screenX(h), py = screenY(h)
    const u = unit(h)
    const attack = h.ownerId!==game.active
    const target = selected && (buying || unit(selected)?.ready) && !reason(game,command(h),groups)
    const size = Math.min(14,scale*.54)
    const marker = (text:string,bg:string,ink:string,diamond=false) => {
      ctx.save()
      ctx.translate(px,py)
      ctx.fillStyle = bg
      ctx.strokeStyle = ink
      ctx.lineWidth = 2
      ctx.beginPath()
      if (diamond) {
        const d = size*1.23
        ctx.moveTo(0,-d)
        ctx.lineTo(d,0)
        ctx.lineTo(0,d)
        ctx.lineTo(-d,0)
        ctx.closePath()
      } else ctx.arc(0,0,size,0,Math.PI*2)
      ctx.fill()
      ctx.stroke()
      ctx.fillStyle = ink
      ctx.font = 'bold '+Math.max(10,size*1.15)+'px Arial'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(text,0,1)
      ctx.restore()
    }
    if (target && attack) marker(String(defense(map,h)),'#872d20','#fff3ba',true)
    else if (target) marker(buying?'＋':u?'+'+u.strength:h.object?'×':'','#103a35aa','#99ffdc')
    else if (u) marker(String(u.strength),h===selected?'#805718':'#0e242e',
      u.ready || attack ? color(h) : '#a9adae')
    else if (h.object && h.object!=='tree') {
      const symbol = h.object==='factory'?'З':h.object==='pillbox'?'Д':h.object==='bunker'?'Б':'×'
      marker(symbol,'#192422aa','#fff2d6')
    }
    if (h.treasury!==undefined && !target) {
      if (h.object) ctx.translate(0,-size*1.5)
      marker('★','#10242d',group?.capital===h?'#fff1ab':color(h))
      if (h.object) ctx.translate(0,size*1.5)
    }
  }
  if (blast) {
    const t = (performance.now()-fired)/600
    if (t>=1) blast = undefined
    else {
      ctx.save()
      ctx.globalAlpha = 1-t
      ctx.fillStyle = t<.24?'#fff2a1':'#403a33'
      for (let i=0;i<[2,5,9][profile];i++) {
        ctx.beginPath()
        ctx.arc(screenX(blast)+scale*t*Math.sin(i*4)*.7,
          screenY(blast)-scale*t*(1+i%3*.45),scale*(.22+t*.15),0,Math.PI*2)
        ctx.fill()
      }
      ctx.restore()
    }
  }
}

function command(h:Hex):Command {
  const args = {player:game.active,from:map.indexOf(selected!),to:map.indexOf(h)}
  return buying ? {...args,type:'buy',item:buying} : {...args,type:'act'}
}

function refresh() {
  const group = groups.find(p=>selected && p.cells.includes(selected))
  const own = group && selected?.ownerId===game.active && !game.winner
  show('round','РАУНД '+game.round)
  show('player',player(game.active))
  document.getElementById('player')!.style.color = color(groups.find(p=>p.capital.ownerId===game.active)!.capital)
  show('fold',group ? player(group.capital.ownerId)+' · '+group.capital.treasury+' мон. '+(folded?'▴':'▾')
    : selected ? player(selected.ownerId) : 'Выбери землю')
  button('fold').disabled = !group
  button('cancel').disabled = !selected
  button('end').disabled = !!game.winner
  document.querySelector('article')!.hidden = folded || !group
  const shop = document.querySelector('#shop')!
  shop.replaceChildren()
  let hint = ''
  if (group && selected) {
    const {land,factories,upkeep,net} = economy(group)
    show('info',group.cells.length+' кл. · Земля +'+land+' · Заводы +'+4*factories+
      ' · Войска −'+upkeep+' · Итого '+(net>=0?'+':'')+net)
    const u = unit(selected)
    if (u) hint = titles[u.strength-1]+' · Сила '+u.strength+' · Действий '+Number(u.ready)
    if (own) purchases.forEach((item,i)=>{
      const b = document.createElement('button')
      b.textContent = titles[i]+' · '+price(group,item)
      const allowed = group.cells.some(h=>!reason(game,{type:'buy',player:game.active,
        from:map.indexOf(selected!),to:map.indexOf(h),item},groups))
      if (!allowed) b.className = 'unavailable'
      if (item===buying) b.className = 'chosen'
      b.onclick = ()=>{
        if (!allowed) {
          show('hint',price(group,item)>group.capital.treasury!?'Недостаточно монет':
            item==='factory'?'Нет места рядом со штабом или заводом':'Нет свободной клетки')
          return
        }
        buying = buying===item ? undefined : item
        refresh()
      }
      shop.append(b)
    })
    if (buying) hint = 'Выбери место на подсвеченной клетке'
    else if (!own) hint = 'Защита клетки · '+defense(map,selected)
  } else if (selected) hint = selected.ownerId?'Одиночная клетка без казны':'Выбери свою провинцию'
  show('hint',hint)
  draw()
}

function select(h?:Hex) {
  selected = h
  buying = undefined
  refresh()
}

function execute(c:Command) {
  const target = c.type==='end' ? undefined : map[c.to]
  const capture = target && target.ownerId!==game.active
  const error = play(game,c)
  if (error) return show('hint',error)
  groups = provinces(map)
  update(map)
  select(target)
  if (capture) {
    blast = target
    fired = performance.now()
    const frame = ()=>{
      draw()
      if (blast===target) requestAnimationFrame(frame)
    }
    requestAnimationFrame(frame)
  }
  if (game.winner) menu()
  if (c.type==='end') save('auto')
}

function tapCell(h?:Hex) {
  if (game.winner) return
  if (h && selected && (buying || (selected.ownerId===game.active && unit(selected)?.ready && h!==selected))) {
    execute(command(h))
  } else select(h)
}

function resize() {
  width = chart.clientWidth
  height = chart.clientHeight
  chart.width = width*devicePixelRatio
  chart.height = height*devicePixelRatio
  ctx.setTransform(devicePixelRatio,0,0,devicePixelRatio,0,0)
  renderer.setPixelRatio(devicePixelRatio*[.55,.8,1][profile])
  renderer.setSize(width,height,false)
  draw()
}

const controls = Array.from(document.querySelectorAll('label'), label => {
  const select = document.createElement('select')
  for (const name of ['Низкое','Среднее','Высокое']) select.add(new Option(name))
  select.selectedIndex = profile
  label.append(select)
  select.onchange = () => {
    profile = select.selectedIndex
    for (const control of controls) control.selectedIndex = profile
    try { localStorage.setItem('graphics',String(profile)) } catch { /* Только на эту сессию */ }
    quality(profile)
    resize()
  }
  return select
})

type Point = {x:number,y:number}
const pointers = new Map<number,Point>()
const distance = (a:Point,b:Point) => Math.hypot(a.x-b.x,a.y-b.y)
function gesture() {
  const [a,b=a] = pointers.values()
  return {x:(a.x+b.x)/2, y:(a.y+b.y)/2, span:distance(a,b)}
}
function move(from:Point,to:Point,factor:number) {
  const oldZoom = zoom
  zoom = Math.min(5,Math.max(.7,zoom*factor))
  cx += (from.x-width/2-(to.x-width/2)*oldZoom/zoom)/scale
  cz += (from.y-centerY()-(to.y-centerY())*oldZoom/zoom)/(.8*scale)
  draw()
}

let tap:Point | undefined
// Приказ уже обработан на pointerup. Не передавать клик в открывшееся меню победы.
chart.addEventListener('touchend',e=>e.preventDefault(),{passive:false})
chart.onpointerdown = e => {
  if (e.button !== 0) return
  chart.setPointerCapture(e.pointerId)
  pointers.set(e.pointerId,e)
  tap = pointers.size === 1 ? e : undefined
}
chart.onpointermove = e => {
  if (!pointers.has(e.pointerId) || (tap && distance(tap,e)<6)) return
  tap = undefined
  const from = gesture()
  pointers.set(e.pointerId,e)
  const to = gesture()
  move(from,to,from.span ? to.span/from.span : 1)
}
chart.onpointerup = e => {
  if (pointers.delete(e.pointerId) && tap && distance(tap,e)<6) {
    tapCell(map.find(h=>h.terrain==='land' &&
      ctx.isPointInPath(paths.get(h)!,e.x*devicePixelRatio,e.y*devicePixelRatio)))
  }
  tap = undefined
}
chart.onlostpointercapture = chart.onpointercancel = e => {
  if (pointers.delete(e.pointerId)) tap = undefined
}
chart.onwheel = e => {
  e.preventDefault()
  tap = undefined
  move(e,e,Math.exp(-e.deltaY*.0015))
}
type Slot = 'auto'|'manual'
const slots:Record<Slot,Game|undefined> = {auto:undefined,manual:undefined}
const database = new Promise<IDBDatabase>((resolve,reject)=>{
  const request = indexedDB.open('northern-strait',1)
  request.onupgradeneeded = ()=>request.result.createObjectStore('games')
  request.onsuccess = ()=>resolve(request.result)
  request.onerror = ()=>reject(request.error)
})
function slotLabel(slot:Slot,data?:Game) {
  slots[slot] = data
  button(slot).disabled = !data
  show(slot,(slot==='auto'?'Авто':'Вручную')+' · '+(data?'Раунд '+data.round+' · '+player(data.active):'Пусто'))
}
async function loadSlots() {
  try {
    const db = await database
    for (const slot of ['auto','manual'] as const) {
      const request = db.transaction('games').objectStore('games').get(slot)
      request.onsuccess = ()=>slotLabel(slot,request.result)
      request.onerror = ()=>show('message','Ошибка чтения сохранения')
    }
  } catch { show('message','Хранилище недоступно') }
}
async function save(slot:Slot) {
  const snapshot = structuredClone(game)
  try {
    const db = await database
    await new Promise<void>((resolve,reject)=>{
      const tx = db.transaction('games','readwrite')
      tx.oncomplete = ()=>resolve()
      tx.onabort = ()=>reject(tx.error)
      tx.objectStore('games').put(snapshot,slot)
    })
    slotLabel(slot,snapshot)
    if (slot==='manual') show('message','Партия сохранена')
  } catch {
    show(dialog.open?'message':'hint','Не удалось записать сохранение')
  }
}
function openGame(state:Game) {
  game = state
  map = game.map
  groups = provinces(map)
  blast = undefined
  folded = false
  cx = cz = 0
  zoom = 1
  update(map)
  dialog.close()
  select(groups.find(p=>p.capital.ownerId===game.active)?.capital)
}
function menu() {
  document.querySelector('h1')!.textContent = game.winner?'Победили '+player(game.winner):'Локальная партия'
  show('goal',game.winner?'У противника не осталось провинций.':
    'Два игрока на одном устройстве. Синие ходят первыми. Раздели владения соперника до одиночных клеток.')
  button('save').hidden = !!game.winner
  show('message','')
  dialog.showModal()
  loadSlots()
}
for (const slot of ['auto','manual'] as const) {
  slotLabel(slot)
  button(slot).onclick = ()=>{
    const data = slots[slot]
    if (!data) return
    if (data.rules!==version) return show('message','Несовместимая версия правил')
    openGame(structuredClone(data))
  }
}
button('new').onclick = ()=>openGame(start(initial))
button('save').onclick = ()=>save('manual')
button('menu').onclick = menu
button('back').onclick = ()=>dialog.close()
button('cancel').onclick = ()=>select()
button('end').onclick = ()=>execute({type:'end',player:game.active})
button('fold').onclick = ()=>{ folded = !folded; refresh() }
document.querySelector('#reset')!.addEventListener('click',()=>{ cx=cz=0; zoom=1; draw() })
for (const [id,factor] of [['plus',1.25],['minus',.8]] as const) {
  document.getElementById(id)!.onclick = () => {
    const center = {x:width/2,y:height/2}
    move(center,center,factor)
  }
}
window.onresize = resize
quality(profile)
resize()
openGame(game)
menu()
