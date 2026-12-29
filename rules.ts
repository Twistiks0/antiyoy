export type Purchase = 1 | 2 | 3 | 4 | 'factory' | 'pillbox' | 'bunker'
type ObjectOnMap = {strength:number, ready:boolean} | {since:number}
  | 'factory' | 'pillbox' | 'bunker' | 'tree'

export type Hex = {
  q: number
  r: number
  terrain: 'land' | 'water'
  ownerId: string | null
  object?: ObjectOnMap
  treasury?: number // Только у штаба, в том числе при нулевой казне
}

export const directions = [[1,0], [0,1], [-1,1], [-1,0], [0,-1], [1,-1]]
const order = (a:Hex,b:Hex) => a.q-b.q || a.r-b.r
function distance(a:Hex,b:Hex) {
  const q = a.q-b.q, r = a.r-b.r
  return Math.max(Math.abs(q),Math.abs(r),Math.abs(q+r))
}
function components(cells:Hex[], same:(a:Hex,b:Hex)=>boolean) {
  const remaining = new Set(cells)
  const result = []
  for (const start of remaining) {
    const group = [start]
    remaining.delete(start)
    for (const h of group) {
      for (const n of remaining) {
        if (same(h,n) && distance(h,n)===1) {
          group.push(n)
          remaining.delete(n)
        }
      }
    }
    result.push(group)
  }
  return result
}

export function provinces(map:Hex[]) {
  const land = map.filter(h => h.terrain==='land' && h.ownerId)
  return components(land,(a,b)=>a.ownerId===b.ownerId).filter(c=>c.length>=2).map(cells=>{
    const sum = (a:Hex) => cells.reduce((s,b)=>s+distance(a,b),0)
    const capital = cells.find(h=>h.treasury!==undefined) ?? [...cells].sort((a,b)=>
      Number(!!a.object)-Number(!!b.object) || sum(a)-sum(b) || order(a,b))[0]
    return {cells,capital}
  })
}
type Province = ReturnType<typeof provinces>[number]
export type Command = {player:string} & (
  {type:'end'} | {type:'buy', from:number, to:number, item:Purchase}
  | {type:'act', from:number, to:number}
)
export const version = 1
export function start(initial:Hex[]) {
  const map = structuredClone(initial)
  for (const p of provinces(map)) p.capital.treasury ??= 50
  return {map, initial:structuredClone(map), rules:version, log:[] as Command[],
    active:'a', round:1, winner:null as string|null}
}
export type Game = ReturnType<typeof start>

export function unit(h:Hex) {
  return typeof h.object==='object' && 'strength' in h.object ? h.object : undefined
}
function blocked(h:Hex) {
  return h.object==='tree' || (typeof h.object==='object' && 'since' in h.object)
}
const free = (h:Hex) => !h.object && h.treasury===undefined
export function economy(p:Province) {
  const land = p.cells.filter(h=>!blocked(h)).length
  const factories = p.cells.filter(h=>h.object==='factory').length
  const upkeep = p.cells.reduce((s,h)=>s+[0,2,6,18,54][unit(h)?.strength ?? 0],0)
  return {land,factories,upkeep,net:land+4*factories-upkeep}
}
export function price(p:Province,item:Purchase) {
  if (typeof item==='number') return 10*item
  if (item==='factory') return 12+2*economy(p).factories
  return item==='pillbox' ? 15 : 35
}
export function defense(map:Hex[],target:Hex) {
  let value = 0
  for (const h of map) {
    if (h.ownerId!==target.ownerId || distance(h,target)>1) continue
    value = Math.max(value,h.treasury!==undefined ? 1 : 0,
      h.object==='pillbox' ? 2 : h.object==='bunker' ? 3 : unit(h)?.strength ?? 0)
  }
  return value
}

function borders(game:Game,old:(Province & {owner:string|null})[]) {
  const funds = old.map(p=>({ ...p, money:p.capital.treasury! }))
  for (const p of old) delete p.capital.treasury
  const groups = provinces(game.map)
  const owners = new Set<string|null>()
  for (const p of groups) {
    const owner = p.capital.ownerId
    owners.add(owner)
    const kept = funds.filter(f=>f.owner===owner && p.cells.includes(f.capital))
      .sort((a,b)=>b.cells.length-a.cells.length || order(a.capital,b.capital))[0]
    if (kept) p.capital = kept.capital
    p.capital.treasury = 0
  }
  for (const f of funds) {
    const parts = groups.filter(p=>p.capital.ownerId===f.owner && p.cells.some(h=>f.cells.includes(h)))
    const total = parts.reduce((s,p)=>s+p.cells.length,0)
    const remainder = (p:Province) => f.money*p.cells.length%total
    const first = (p:Province) => [...p.cells].sort(order)[0]
    parts.sort((a,b)=>remainder(b)-remainder(a) || order(first(a),first(b)))
    let left = f.money
    for (const p of parts) {
      const share = Math.floor(f.money*p.cells.length/total)
      p.capital.treasury! += share
      left -= share
    }
    for (const p of parts.slice(0,left)) p.capital.treasury!++
  }
  if (owners.size===1) game.winner = game.active
}

function endTurn(game:Game,groups:Province[]) {
  game.active = game.active==='a' ? 'b' : 'a'
  if (game.active==='a') {
    for (const p of groups) {
      const balance = p.capital.treasury!+economy(p).net
      p.capital.treasury = Math.max(0,balance)
      if (balance<0) for (const h of p.cells) {
        if (unit(h)) h.object = {since:game.round}
      }
    }
    if (game.round%2===0) {
      const trees = components(game.map.filter(h=>h.object==='tree'),()=>true)
      const spaces = game.map.filter(h=>h.terrain==='land' && free(h)).sort(order)
      for (const group of trees) {
        const next = spaces.find(h=>group.some(t=>distance(h,t)===1))
        if (next) next.object = 'tree'
      }
      for (const h of game.map) {
        if (typeof h.object==='object' && 'since' in h.object && game.round-h.object.since>=2)
          h.object = 'tree'
      }
    }
    game.round++
  }
  for (const h of game.map) {
    const u = unit(h)
    if (u && h.ownerId===game.active) u.ready = true
  }
}

// Подсветка и исполнение используют одну проверку.
export function reason(game:Game,c:Command,groups=provinces(game.map)) {
  if (game.winner) return 'Партия завершена'
  if (c.player!==game.active) return 'Сейчас чужой ход'
  if (c.type==='end') return ''
  const from = game.map[c.from], to = game.map[c.to]
  const p = groups.find(p=>p.cells.includes(from))
  if (!p || from.ownerId!==c.player) return 'Выбери свою провинцию'
  if (to?.terrain!=='land') return 'Нужна суша'
  if (c.type==='buy') {
    if (price(p,c.item)>p.capital.treasury!) return 'Недостаточно монет'
    if (!p.cells.includes(to) || !free(to)) return 'Нужна свободная клетка этой провинции'
    if (c.item==='factory' && !p.cells.some(h=>distance(h,to)===1 &&
      (h===p.capital || h.object==='factory'))) return 'Нужна клетка рядом со штабом или заводом'
    return ''
  }
  const u = unit(from)
  if (!u?.ready || from===to) return 'Выбери готовый отряд'
  if (to.ownerId!==c.player) {
    if (!p.cells.some(h=>distance(h,to)===1)) return 'Цель за пределами границы'
    const d = defense(game.map,to)
    return u.strength===4 || u.strength>d ? '' : 'Защита цели — '+d
  }
  if (!p.cells.includes(to)) return 'Другая провинция'
  const other = unit(to)
  if (other) {
    if (!other.ready) return 'Второй отряд уже ходил'
    return u.strength+other.strength>4 ? 'Сумма сил больше 4' : ''
  }
  return free(to) || blocked(to) ? '' : 'Здесь постройка'
}

export function play(game:Game,c:Command) {
  const groups = provinces(game.map)
  const error = reason(game,c,groups)
  if (error) return error
  if (c.type==='end') endTurn(game,groups)
  else {
    const from = game.map[c.from], to = game.map[c.to]
    if (c.type==='buy') {
      const p = groups.find(p=>p.cells.includes(from))!
      p.capital.treasury! -= price(p,c.item)
      to.object = typeof c.item==='number' ? {strength:c.item,ready:true} : c.item
    } else {
      const capture = to.ownerId!==c.player
      const strength = unit(from)!.strength + (capture ? 0 : unit(to)?.strength ?? 0)
      delete from.object
      to.object = {strength,ready:false}
      if (capture) {
        // Запомнить владельцев до передачи клетки, в том числе при потере штаба.
        const old = groups.map(p=>({...p,owner:p.capital.ownerId}))
        to.ownerId = c.player
        borders(game,old)
      }
    }
  }
  game.log.push({...c})
  return ''
}
