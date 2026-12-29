import * as T from 'three'
import { unit, type Hex } from './rules.ts'

const rows = [
  '...aa....',
  '.aaaa.bbb',
  '.aaaa.bbb',
  'aaaaab...',
  '..n.nbbb.',
  '.nnnn.b..',
  '.nnna....',
  '..aaanaa.',
  '...aa....',
]
export const map = rows.flatMap((row,i) => [...row].map((c,j): Hex => ({
  q:j-4-Math.floor((i-4)/2), r:i-4,
  terrain:c === '.' ? 'water' : 'land',
  ownerId:c === 'a' || c === 'b' ? c : null,
})))
map[25].treasury = 50
map[24].object = map[41].object = 'pillbox'
for (const i of [3,20,47,58,66]) map[i].object = 'tree'
export const x = (h: Hex) => Math.sqrt(3)*(h.q+h.r/2)
export const z = (h: Hex) => 1.5*h.r
export const color = (h: Hex) => h.ownerId === 'a' ? '#47cbff' : '#ff7358'

function texture(water: boolean) {
  const tile = document.createElement('canvas')
  tile.width = tile.height = 512
  const ctx = tile.getContext('2d')!
  ctx.fillStyle = water ? '#245767' : '#e1d8b8'
  ctx.fillRect(0,0,512,512)
  for (let i=0; i<18000; i++) {
    ctx.fillStyle = i%2 ? '#0c252633' : '#fffad324'
    const size = Math.random()**5
    ctx.fillRect(Math.random()*512, Math.random()*512, 1+size*(water?12:6), water?1:1+4*size)
  }
  const tex = new T.CanvasTexture(tile)
  tex.colorSpace = T.SRGBColorSpace
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  if (water) tex.repeat.set(18,18)
  return tex
}

export function createScene(canvas: HTMLCanvasElement) {
  const renderer = new T.WebGLRenderer({canvas, antialias:true})
  const scene = new T.Scene()
  const camera = new T.OrthographicCamera(-1,1,1,-1,.1,100)
  const light = new T.DirectionalLight(0xffefd0, 2.4)
  light.position.set(-9,12,-6)
  light.castShadow = true
  Object.assign(light.shadow.camera, {left:-11,right:11,top:11,bottom:-11,far:40})
  light.shadow.camera.updateProjectionMatrix()
  light.shadow.normalBias = .025
  scene.add(light,new T.HemisphereLight(0xedf6ff,0xd1ae8d,1.7))
  const sea = new T.Mesh(new T.PlaneGeometry(200,200),new T.MeshBasicMaterial({map:texture(true)}))
  sea.rotation.x = -Math.PI/2
  sea.position.y = -.38
  scene.add(sea)
  const rock = new T.CylinderGeometry(.98,.99,.4,6)
  const shallows = new T.CylinderGeometry(1.09,1.1,.02,6)
  const turf = new T.CylinderGeometry(.975,.975,.06,6)
  const soil = new T.MeshLambertMaterial({map:texture(false)})
  const plain = new T.MeshLambertMaterial()
  const box = new T.BoxGeometry()
  const pine = new T.ConeGeometry(1,1,7)
  const roof = new T.CylinderGeometry(1,1,1,3)
  roof.rotateX(Math.PI/2)
  const levels = [new T.Group(),new T.Group(),new T.Group()]
  scene.add(...levels)
  function update(map:Hex[]) {
    for (const g of levels) {
      for (const child of g.children) (child as T.Mesh<T.BufferGeometry,T.Material>).material.dispose()
      g.clear()
    }
    let seed = 41
    const random = () => (seed = seed*16807%2147483647)/2147483647

    for (const h of map) {
      if (h.terrain === 'water') continue
      function add(shape:T.BufferGeometry, tint:string, dx:number,y:number,dz:number,
        w=1,height=1,d=1,level=0) {
        const material = (shape === turf ? soil : plain).clone()
        material.color.set(tint)
        const mesh = new T.Mesh(shape,material)
        mesh.position.set(x(h)+dx,y,z(h)+dz)
        mesh.scale.set(w,height,d)
        mesh.castShadow = shape !== turf
        mesh.receiveShadow = true
        levels[level].add(mesh)
        return mesh
      }
      add(shallows,'#398889',0,-.37,0)
      add(rock,'#ae906b',0,-.23,0)
      add(turf,random()>.5?'#b4bd82':'#c6c48c',0,-.03,0)
      if (h.treasury!==undefined && !h.object) {
        add(box,'#6d6653',0,.055,0,1.05,.11,.84)
        add(box,'#eee0bc',0,.29,0,.8,.42,.6)
        add(roof,'#743e2d',0,.53,0,.54,.73,.24)
        add(box,'#362f29',0,.24,.31,.16,.28,.03)
        add(box,'#383835',-.36,.68,0,.035,1.32,.035)
        add(box,color(h),-.1,1.18,0,.53,.31,.04)
        for (const dx of [-.26,.26]) add(box,'#253139',dx,.32,.31,.12,.14,.03,1)
        add(box,'#94826c',.23,.67,-.1,.1,.38,.12,2)
      } else if (h.object==='factory') {
        add(box,'#a55b39',0,.28,0,1,.56,.68)
        for (const dx of [-.3,.28]) {
          add(box,'#544642',dx,.63,-.16,.19,1.26,.19)
          add(box,'#e1c495',dx,1.1,-.16,.2,.14,.2,1)
          add(box,'#282d30',dx,.26,.35,.32,.28,.03)
        }
      } else if (h.object==='pillbox' || h.object==='bunker') {
        const size = h.object==='bunker' ? 1.3 : .94
        add(box,'#585952',0,.23,0,size,.46,.74)
        add(box,'#afa996',0,.49,0,size+.08,.16,.84)
        add(box,'#222322',0,.3,.38,size*.65,.12,.04)
        if (size>1) add(box,'#292f34',0,.3,.58,.1,.1,.52)
      } else if (unit(h)) {
        const power = unit(h)!.strength
        if (power===1) {
          for (const dx of [-.19,.19]) {
            add(box,'#424d34',dx,.31,0,.24,.62,.22)
            add(box,'#c6a381',dx,.69,0,.19,.19,.19)
            add(box,'#35392e',dx,.8,0,.26,.12,.25)
            add(box,'#48271a',dx+.13,.45,.12,.045,.85,.05,1)
          }
        } else {
          const w = .52+power*.11
          for (const dz of [-.31,.31]) add(box,'#282623',0,.14,dz,w,.28,.18)
          add(box,'#525e42',0,.34,0,w,.28,.66)
          add(box,power===2?'#aca383':'#394632',-.1,.58,0,.5,.28,.52)
          if (power>2) add(box,'#34352e',.44,.62,0,.76,power===4 ? .14 : .08,.1)
          add(box,color(h),0,.35,.34,.22,.11,.03,1)
        }
      } else if (h.object && typeof h.object==='object') {
        for (const dx of [-.35,0,.35]) add(box,'#42362e',dx,.14,dx*.4,.26,.32,.42).rotation.z = dx*2
      } else if (h.object==='tree') {
        const angle = random()*6.28
        for (let i=0;i<6;i++) {
          const radius = .22+random()*.42
          const dx = radius*Math.cos(angle+i*2.4), dz = radius*Math.sin(angle+i*2.4)
          const height = .28+random()*.38
          const level = i<2 ? 0 : i<4 ? 1 : 2
          add(pine,i%3 ? '#345539':'#577044',dx,height*.51,dz,.16,height,.16,level)
          if (i<3) add(pine,'#426645',dx,height*.85,dz,.115,height*.66,.115,2)
        }
      }
    }
  }

  function quality(index:number) {
    levels.forEach((g,i) => g.visible = i<=index)
    renderer.shadowMap.enabled = index>0
    light.shadow.map?.dispose()
    light.shadow.map = null
    light.shadow.mapSize.setScalar(index===2 ? 2048 : 1024)
  }
  return {camera, renderer, scene, quality, update}
}
