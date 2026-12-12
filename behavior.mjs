export function createSession() {
  const inspected = []
  const prices = new Map()
  let compared = false
  return (event, id) => {
    if (event === 'price') {
      const count = (prices.get(id) ?? 0) + 1
      prices.set(id,count)
      if (count === 2) return {action:'explain',items:[id]}
    }
    if (event === 'inspect' && inspected.at(-1) !== id) {
      inspected.push(id)
      if (inspected.length > 3) inspected.shift()
      if (!compared && inspected.length === 3 && inspected[0] === id) {
        compared = true
        return {action:'compare',items:inspected.slice(0,2)}
      }
    }
    return null
  }
}

function rate(rows) {
  const clicks = rows.filter(row => row.clicked).length
  return {clicks, total:rows.length, value:clicks / (rows.length || 1)}
}

export function summarize(rows) {
  const baseline = rows.filter(row => row.layout === 'baseline')
  const readers = rate(baseline.filter(row => row.read))
  const others = rate(baseline.filter(row => !row.read))
  const control = rate(rows.filter(row => row.layout === 'control').slice(0,100))
  const expanded = rate(rows.filter(row => row.layout === 'expanded').slice(0,100))
  let phase = 'observe'
  if (readers.total >= 10 && others.total >= 10 && readers.value - others.value >= .15) {
    phase = trialPhase(control,expanded)
  }
  return {readers,others,control,expanded,phase}
}

export function chooseLayout(rows, random = Math.random()) {
  const {phase} = summarize(rows)
  if (phase === 'observe') return 'baseline'
  if (phase === 'trial') return random < .5 ? 'expanded' : 'control'
  return phase
}

export function sampleHistory(mode) {
  const rows = []
  function add(layout, total, clicks, read) {
    for (let i=0; i<total; i++) rows.push({layout,read,clicked:i<clicks})
  }
  add('baseline',20,14,true)
  add('baseline',20,5,false)
  if (mode === 'win' || mode === 'flat') {
    add('control',100,30,false)
    add('expanded',100,mode === 'win' ? 51 : 31,false)
  }
  return rows
}

export function trialPhase(control,expanded) {
    let phase = 'trial'
    if (control.total === 100 && expanded.total === 100) {
      const margin = 1.96 * Math.sqrt([control,expanded].reduce((sum,group) => {
        const p = (group.clicks + 1) / (group.total + 2)
        return sum + p * (1 - p) / (group.total + 2)
      },0))
      phase = expanded.value - control.value > Math.max(.05,margin) ? 'open' : 'closed'
    }
  
    return phase
}
