import { measure } from './signals.mjs'
import { explanation, recommend } from './preview.mjs'

const get = id => document.getElementById(id)
const start = get('startVisit')
const simulate = get('simulateVisit')
const toggle = get('togglePreview')
const guide = get('visitGuide')
const offer = get('offer')
const trace = get('trace')
const pattern = get('pattern')
const pause = ms => new Promise(resolve => setTimeout(resolve,ms))

export function attachTools({visit, product, row, suspend, resume, save}) {
  let original
  let signal
  let live = false
  let simulated = false
  let stop
  let showing = false
  const controls = [get('industry'),get('historyMode'),get('undo'),get('clearVisits'),...get('products').children]

  function lock(value) {
    for (const control of controls) control.disabled = value
    get('nextVisit').disabled = value
    pattern.disabled = value
  }
  function initial() {
    start.disabled = visit.clicked || !!visit.saved
    simulate.disabled = false
    toggle.hidden = true
    trace.textContent = ''
    guide.textContent = visit.clicked || visit.saved ? 'Start the next visit to record again.' :
      'Start recording, explore the offer, then stop to preview a change.'
  }
  initial()
  function begin(isDemo) {
    simulated = isDemo
    suspend()
    lock(true)
    original = [...offer.childNodes]
    offer.replaceChildren(...original.map(node => node.cloneNode(true)))
    signal = {travel:0,activeMs:0,hoverMs:0,read:false,clicked:false,priceChecks:0,seen:false,scrolled:false,approached:false}
    toggle.hidden = true
    trace.textContent = ''
    get('telemetry').textContent = ''
    get('insight').textContent = isDemo ? 'Simulated visit · excluded from shared results.' : 'Recording this offer only.'
    const cta = get('convert')
    cta.disabled = false
    cta.textContent = product.cta
    if (isDemo) {
      get('description').open = false
      get('priceInfo').open = false
      offer.inert = true
    } else {
      live = true
      simulate.disabled = true
      start.textContent = 'Stop and preview'
      start.classList.add('live')
      guide.textContent = 'Move around the offer, pause near the button or open details. Stop when ready.'
      stop = measure(offer,cta,signal,get('telemetry'))
      get('description').ontoggle = event => {
        if (live && !signal.clicked && event.target.open) {
          signal.read = true
          trace.textContent = 'Description opened'
        }
      }
      get('priceInfo').ontoggle = event => {
        if (live && !signal.clicked && event.target.open) {
          signal.priceChecks++
          trace.textContent = 'Price checks · ' + signal.priceChecks
        }
      }
      cta.onclick = () => {
        signal.clicked = true
        cta.disabled = true
        trace.textContent = (signal.read ? 'Description opened · ' : '') + product.cta + ' clicked'
      }
    }
  }

  function draw(adapted) {
    showing = adapted
    offer.replaceChildren(...original.map(node => node.cloneNode(true)))
    const cta = get('convert')
    const action = recommend(signal)
    cta.textContent = product.cta
    cta.disabled = false
    if (simulated) {
      get('description').open = false
      get('priceInfo').open = false
    }
    if (adapted && !['hold','complete'].includes(action)) {
      cta.classList.add('adapted')
      cta.textContent = product.cta + ' · ' + row[1]
      if (action === 'description') get('description').open = true
      if (action === 'price') {
        get('priceInfo').open = true
        cta.before(get('priceInfo'))
      }
      if (action === 'placement') offer.firstElementChild.after(cta)
      if (action === 'context') {
        const note = document.createElement('div')
        note.className = 'support'
        note.textContent = product.fields[1] + ' ' + row[2] + ' · ' + product.fields[2] + ' ' + row[3]
        cta.before(note)
      }
    }
    cta.onclick = () => {
      cta.textContent = 'Preview click · excluded'
      cta.disabled = true
    }
    toggle.textContent = adapted ? 'Show original' : 'Show change'
    get('visitLabel').textContent = adapted ? 'Suggested layout' : 'Original layout'
  }

  function finish() {
    live = false
    stop?.()
    offer.inert = false
    start.classList.remove('live')
    if (!simulated) Object.assign(visit,signal)
    const action = recommend(signal)
    const changed = !['hold','complete'].includes(action)
    guide.textContent = explanation(signal,product.cta)
    get('insight').textContent = simulated ? 'Simulation only. Changes stay in this preview.' :
      'Recording stopped. Finish the visit to include it in the selected history.'
    trace.textContent = [
      signal.read && 'Description opened',
      signal.descriptionMs && (signal.descriptionMs/1000).toFixed(1) + ' s on description',
      signal.priceMs && (signal.priceMs/1000).toFixed(1) + ' s on price',
      signal.priceChecks && signal.priceChecks + ' price checks',
      signal.scrolled && 'Scrolled',
      signal.hoverMs && (signal.hoverMs/1000).toFixed(1) + ' s near CTA',
      signal.clicked ? product.cta + ' clicked' : 'No CTA click'
    ].filter(Boolean).join(' · ')
    draw(changed)
    toggle.hidden = !changed
    toggle.onclick = () => draw(!showing)
    start.textContent = 'Exit preview'
    start.disabled = false
    simulate.disabled = false
    pattern.disabled = false
    get('nextVisit').disabled = simulated
    if (simulated) get('telemetry').textContent = 'Synthetic behavior · No saved visit'
    if (!simulated && visit.id) {
      get('nextVisit').disabled = start.disabled = simulate.disabled = true
      save().then(() => {
        get('insight').textContent = 'Visit saved once. Start the next visit to see updated totals.'
      }).catch(() => {
        get('insight').textContent = 'Save failed. Finish the visit to retry.'
      }).finally(() => {
        get('nextVisit').disabled = start.disabled = simulate.disabled = false
      })
    }
  }

  function restore() {
    offer.replaceChildren(...original)
    lock(false)
    start.textContent = 'Start recording'
    get('visitLabel').textContent = savedLabel
    get('insight').textContent = savedInsight
    initial()
    if (visit.clicked || visit.saved) get('convert').disabled = true
    resume()
  }
  const savedLabel = get('visitLabel').textContent
  const savedInsight = get('insight').textContent
  start.onclick = () => {
    if (live) return finish()
    if (start.textContent === 'Exit preview') return restore()
    begin(false)
  }
  simulate.onclick = async () => {
    if (start.textContent === 'Exit preview') restore()
    begin(true)
    start.disabled = simulate.disabled = true
    const type = pattern.value
    const steps = {
      context:[['description','Scans the offer'],['convert','Pauses over ' + product.cta]],
      price:[['priceInfo','Opens the price'],['priceInfo','Closes the price'],['priceInfo','Checks the price again']],
      description:[['description','Reads the description'],['convert','Clicks ' + product.cta]],
      placement:[['description','Scrolls through details'],['priceInfo','Leaves before seeing the action']]
    }
    for (const [id,message] of steps[type]) {
      const target = get(id)
      target.classList.add('looking')
      guide.textContent = message
      if (id === 'priceInfo' && type === 'price') {
        target.open = !target.open
        if (target.open) signal.priceChecks++
      }
      if (type === 'description') {
        get('description').open = true
        signal.read = true
        if (id === 'convert') signal.clicked = true
      }
      if (type === 'placement') signal.scrolled = true
      if (type === 'context' && id === 'convert') {
        signal.approached = true
        signal.hoverMs = 1200
      }
      await pause(id === 'convert' ? 1200 : 700)
      target.classList.remove('looking')
    }
    finish()
  }
}
