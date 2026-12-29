import { test } from 'node:test'
import assert from 'node:assert/strict'
import { provinces, type Hex } from './rules.ts'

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
