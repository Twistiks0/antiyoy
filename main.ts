import { color, createScene, groups, map, x, z } from './scene.ts'
import { directions, type Hex } from './rules.ts'

const chart = document.querySelector<HTMLCanvasElement>('#chart')!
const ctx = chart.getContext('2d')!
const {camera, renderer, scene, quality} = createScene(document.querySelector('#world')!)
const dialog = document.querySelector('dialog')!
const names = ['Северный берег','Восточный мыс','Южный берег','Малый остров']
let selected = 0
let profile = 1
try {
  const saved = localStorage.getItem('graphics')
  if (saved === '0' || saved === '2') profile = Number(saved)
} catch { /* Хранилище недоступно */ }

let zoom = 1, cx = 0, cz = 0
let width = 0, height = 0, scale = 1
const paths = new Map<Hex,Path2D>()
const screenX = (h:Hex) => width/2+(x(h)-cx)*scale
const screenY = (h:Hex) => height/2+(z(h)-cz)*scale*.8

function draw() {
  cx = Math.max(-7,Math.min(7,cx))
  cz = Math.max(-6,Math.min(6,cz))
  scale = Math.min(width/17.2, Math.max(120,height-155)/11.8)*zoom
  camera.position.set(cx,24,cz+18)
  camera.lookAt(cx,0,cz)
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
    const active = groups[selected]?.cells.includes(h)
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
  groups.forEach(({capital:h},i) => {
    const active = selected === i
    const radius = active ? 14 : 11
    const px = screenX(h), py = screenY(h)-scale*.76
    ctx.beginPath()
    ctx.arc(px,py,radius,0,2*Math.PI)
    ctx.fillStyle = '#10242d'
    ctx.fill()
    ctx.strokeStyle = active ? '#fff1ab' : color(h)
    ctx.lineWidth = 2.5
    ctx.stroke()
    ctx.fillStyle = ctx.strokeStyle
    ctx.font = radius*1.35+'px Arial'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('★',px,py+1)
  })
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

function select(index:number) {
  selected = index
  const group = groups[index]
  document.querySelector('#name')!.textContent = names[index] ?? 'Выбери провинцию'
  document.querySelector('#info')!.textContent = group ? 'КЛЕТОК  '+group.cells.length+'  /  ★ ШТАБ' : 'КАРТА'
  document.querySelector<SVGElement>('footer svg')!.style.color = group ? color(group.capital) : '#aaa'
  document.querySelector<HTMLButtonElement>('#cancel')!.disabled = !group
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
  cz += (from.y-height/2-(to.y-height/2)*oldZoom/zoom)/(.8*scale)
  draw()
}

let tap:Point | undefined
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
    const marker = groups.findIndex(({capital:h}) =>
      distance(e,{x:screenX(h),y:screenY(h)-scale*.76})<=14)
    select(marker>=0 ? marker : groups.findIndex(p => p.cells.some(h =>
      ctx.isPointInPath(paths.get(h)!,e.x*devicePixelRatio,e.y*devicePixelRatio))))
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
document.querySelector('#menu')!.addEventListener('click',()=>dialog.showModal())
document.querySelector('#back')!.addEventListener('click',()=>dialog.close())
document.querySelector('#cancel')!.addEventListener('click',()=>select(-1))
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
select(0)


