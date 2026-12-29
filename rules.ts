export type Hex = {
  q: number
  r: number
  terrain: 'land' | 'water'
  ownerId: string | null
}

export const directions = [[1,0], [0,1], [-1,1], [-1,0], [0,-1], [1,-1]]

export function provinces(map: Hex[]) {
  const remaining = new Map(map.filter(h => h.terrain === 'land' && h.ownerId)
    .map(h => [`${h.q},${h.r}`, h]))
  const result = []
  for (const start of remaining.values()) {
    const cells = [start]
    remaining.delete(`${start.q},${start.r}`)
    for (const h of cells) {
      for (const [q,r] of directions) {
        const key = `${h.q+q},${h.r+r}`
        const next = remaining.get(key)
        if (next && next.ownerId === start.ownerId) {
          cells.push(next)
          remaining.delete(key)
        }
      }
    }
    if (cells.length < 2) continue
    const sum = (a: Hex) => cells.reduce((total,b) => {
      const q = a.q-b.q, r = a.r-b.r
      return total + Math.max(Math.abs(q), Math.abs(r), Math.abs(q+r))
    }, 0)
    const capital = [...cells].sort((a,b) => sum(a)-sum(b) || a.q-b.q || a.r-b.r)[0]
    result.push({cells, capital})
  }
  return result
}
