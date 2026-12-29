import * as T from 'three'
import { provinces, type Hex } from './rules.ts'

const rows = [
  '...aa....',
  '.aaaa..b.',
  '.aaaa.bbb',
  'aaa..bbb.',
  '..n..bbbb',
  '.nnn..bb.',
  '.nnna....',
  '..aaa.aa.',
  '...aa....',
]
export const map = rows.flatMap((row,i) => [...row].map((c,j): Hex => ({
  q:j-4-Math.floor((i-4)/2), r:i-4,
  terrain:c === '.' ? 'water' : 'land',
  ownerId:c === 'a' || c === 'b' ? c : null,
})))
export const groups = provinces(map)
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
    if (groups.some(p => p.capital === h)) {
      add(box,'#6d6653',0,.055,0,1.05,.11,.84)
      add(box,'#eee0bc',0,.29,0,.8,.42,.6)
      add(roof,'#743e2d',0,.53,0,.54,.73,.24)
      add(box,'#362f29',0,.24,.31,.16,.28,.03)
      add(box,'#383835',-.36,.68,0,.035,1.32,.035)
      add(box,color(h),-.1,1.18,0,.53,.31,.04)
      for (const dx of [-.26,.26]) add(box,'#253139',dx,.32,.31,.12,.14,.03,1)
      add(box,'#94826c',.23,.67,-.1,.1,.38,.12,2)
    } else {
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

  function quality(index:number) {
    levels.forEach((g,i) => g.visible = i<=index)
    renderer.shadowMap.enabled = index>0
    light.shadow.map?.dispose()
    light.shadow.map = null
    light.shadow.mapSize.setScalar(index===2 ? 2048 : 1024)
  }
  return {camera, renderer, scene, quality}
}


