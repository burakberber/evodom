export const signals = ['delivery', 'button', 'image']

export function simulate(mode) {
  const patterns = {
    delivery: [8, 2, 1],
    button: [1, 7, 3],
    image: [2, 1, 9],
    hold: [3, 3, 2]
  }
  return Array.from({length: 10}, (_, i) => {
    const visit = { purchased: false }
    signals.forEach((key, j) => {
      visit[key] = (i * 3 + j * 7) % 10 < patterns[mode][j]
    })
    return visit
  })
}

function membership(value, low, high) {
  return Math.max(0, Math.min(1, (value - low) / (high - low)))
}

export function decide(visits) {
  const exits = visits.filter(visit => visit.purchased === false)
  const frequentExit = membership(exits.length / (visits.length || 1), .4, .9)
  const rules = signals.map(key => {
    const count = exits.filter(visit => visit[key] === true).length
    const frequentSignal = membership(count / (exits.length || 1), .3, .9)
    return {key, count, strength: Math.min(frequentExit, frequentSignal)}
  })
  const [best, next] = [...rules].sort((a,b) => b.strength - a.strength)
  const ready = exits.length >= 10 && best.strength >= .6 && best.strength - next.strength >= .15
  return {rules, exits: exits.length, action: ready ? best.key : 'hold'}
}

export function discover(root) {
  function unique(selector, pattern) {
    const matches = [...root.querySelectorAll(selector)].filter(element =>
      pattern.test(element.getAttribute('aria-label') || element.textContent))
    return matches.length === 1 ? matches[0] : null
  }
  return {
    delivery: unique('details', /delivery|shipping/i),
    button: unique('button', /add to (bag|cart)/i),
    image: unique('figure, [role="img"]', /coffee|product/i)
  }
}
