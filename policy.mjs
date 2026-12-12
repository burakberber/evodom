import {summarize,trialPhase} from './behavior.mjs'

export function policy(rows) {
  const base = rows.filter(row => row.layout === 'baseline')
  const metrics = summarize(rows)
  const candidates = [
    ['description', row => row.read],
    ['price', row => row.priceChecks >= 2],
    ['placement', row => row.scrolled && !row.seen && row.activeMs >= 1500],
    ['context', row => row.approached && row.hoverMs >= 800 && row.travel >= 80]
  ]
  let chosen = null
  for (const [name,match] of candidates) {
    const interested = base.filter(match)
    const rest = base.filter(row => !match(row))
    if (interested.length < 10 || rest.length < 10) continue
    const rate = group => group.filter(row => row.clicked).length / group.length
    const difference = rate(interested) - rate(rest)
    if ((name === 'description' || name === 'price') ? difference >= .15 : difference <= -.15) {
      chosen = name
      break
    }
  }
  if (!chosen) return {...metrics,phase:'observe',chosen:null}
  return {...metrics,phase:trialPhase(metrics.control,metrics.expanded),chosen}
}
