import { test } from 'node:test'
import assert from 'node:assert/strict'
import { start, play, unit, defense, economy, price, provinces, type Hex, type Game } from './rules.ts'

const land = (q: number, r: number, ownerId = 'a'): Hex => ({q,r,ownerId,terrain:'land'})

test('вода отделяет одиночную клетку от пары, штаб выбирается по координатам', () => {
  const pair = [land(1,0), land(0,0)]
  const map: Hex[] = [...pair, {...land(2,0), terrain:'water'}, land(3,0)]
  assert.deepEqual(provinces(map), [{cells:pair, capital:pair[1]}])
})

test('шесть соседей, отдельный владелец, нейтральная земля и центральный штаб', () => {
  const center = land(0,0)
  const map = [land(0,1), land(1,0), land(1,-1), land(-1,1), land(-1,0), land(0,-1),
    center, land(2,0,'b'), land(3,0,'b'), {...land(0,2), ownerId:null}, land(0,3)]
  const groups = provinces(map)
  assert.deepEqual(groups.map(p => p.cells.length), [7,2])
  assert.equal(groups[0].capital, center)
  assert.equal(provinces([land(0,0), land(1,1)]).length, 0)
})


const row = (n:number,r:number,id='a')=>Array.from({length:n},(_,q)=>land(q,r,id))
const act = (g:Game,from:number,to:number)=>play(g,{type:'act',player:g.active,from,to})
const end = (g:Game)=>play(g,{type:'end',player:g.active})
const soldier = (strength:number)=>({strength,ready:true})

test('разрыв через штаб, округление и повторное соединение',()=>{
  for (const money of [50,17]) {
    const g = start([...row(11,0,'b'),land(6,1),land(7,1)])
    const [p] = provinces(g.map)
    delete p.capital.treasury
    g.map[6].treasury = money
    g.map[11].object = soldier(2)
    g.map[0].object = soldier(3)
    const funds = ()=>provinces(g.map).filter(p=>p.capital.ownerId==='b').map(p=>p.capital.treasury)
    assert.equal(act(g,11,6),'')
    assert.deepEqual(funds(),money===50?[30,20]:[10,7])
    assert.equal(end(g),'')
    assert.deepEqual(funds(),money===50?[30,20]:[10,7])
    assert.equal(act(g,0,6),'')
    assert.deepEqual(funds(),[money])
  }
})

test('при соединении остаётся один штаб с суммой казны',()=>{
  const g = start([land(0,0),land(1,0),{...land(2,0),ownerId:null},land(3,0),land(4,0),...row(2,3,'b')])
  g.map[0].treasury = 12
  g.map[3].treasury = 19
  g.map[1].object = soldier(1)
  assert.equal(act(g,1,2),'')
  assert.equal(g.map[0].treasury,31)
  assert.equal(g.map[3].treasury,undefined)
})

test('расчёт только после второго хода, локальное банкротство и рост',()=>{
  const g = start([...row(8,0),...row(8,2),...row(2,4,'b')])
  const [a,b] = provinces(g.map)
  for (const p of [a,b]) {
    p.capital.treasury = p===a?5:6
    p.cells[0].object = soldier(3)
    p.cells[1].object = 'factory'
    assert.equal(economy(p).net,-6)
  }
  end(g)
  assert.equal(g.active,'b')
  assert.equal(a.capital.treasury,5)
  end(g)
  assert.equal(g.round,2)
  assert.deepEqual(g.map[0].object,{since:1})
  assert.equal(unit(g.map[8])?.strength,3)
  assert.deepEqual([a.capital.treasury,b.capital.treasury],[0,0])
  for (let i=0;i<4;i++) end(g)
  assert.deepEqual(g.map[0].object,{since:1})
  end(g)
  end(g)
  assert.equal(g.map[0].object,'tree')
})

test('объединение тратит оба действия, превышение лимита ничего не меняет',()=>{
  for (const strength of [2,3]) {
    const g = start(row(4,0))
    g.map[0].object = soldier(strength)
    g.map[2].object = soldier(2)
    const before = structuredClone(g)
    const error = act(g,0,2)
    if (strength===3) {
      assert.ok(error)
      assert.deepEqual(g,before)
    } else {
      assert.equal(error,'')
      assert.equal(g.map[0].object,undefined)
      assert.deepEqual(g.map[2].object,{strength:4,ready:false})
    }
  }
})

test('равенство сил, победа над одиночками и запрет дальнейших команд',()=>{
  for (const strength of [1,2,3,4]) {
    const g = start([...row(2,0),...row(3,1,'b')])
    g.map[1].object = soldier(strength)
    g.map[3].object = soldier(strength)
    assert.equal(!act(g,1,3),strength===4)
    assert.equal(g.winner,strength===4?'a':null)
    if (g.winner) assert.ok(end(g))
  }
})

test('два ДОТа, покупка и одно действие на захват',()=>{
  for (const item of [1,3] as const) {
    const g = start([...row(3,0),...row(5,1,'b')])
    const target = item===3?4:3
    if (item===3) {
      g.map[3].object = g.map[5].object = 'pillbox'
      assert.equal(defense(g.map,g.map[target]),2)
    }
    assert.equal(play(g,{type:'buy',player:'a',from:1,to:0,item}),'')
    assert.equal(act(g,0,target),'')
    const before = structuredClone(g)
    assert.ok(act(g,target,2))
    assert.deepEqual(g,before)
  }
})

test('завод, расчистка, укрепление и распространение одной группы деревьев',()=>{
  const g = start([...row(9,0),...row(2,2,'b')])
  g.map[0].object = g.map[1].object = g.map[8].object = 'tree'
  const [p] = provinces(g.map)
  const buy = (to:number,item:'factory'|'pillbox'|1)=>play(g,{type:'buy',player:'a',from:4,to,item})
  assert.ok(buy(6,'factory'))
  assert.equal(buy(5,'factory'),'')
  assert.equal(price(p,'factory'),14)
  assert.equal(buy(3,1),'')
  assert.equal(act(g,3,8),'')
  assert.equal(buy(3,'pillbox'),'')
  assert.equal(p.capital.treasury,13)
  assert.equal(economy(p).land,7)
  for (let i=0;i<4;i++) end(g)
  assert.equal(g.map[2].object,'tree')
  assert.equal(g.map.filter(h=>h.object==='tree').length,3)
})
