import { readRecording } from './recording.mjs'
import { analyze } from './heatmap.mjs'
import { simulate, decide, discover } from './engine.mjs'

const byId = id => document.getElementById(id)
const store = byId('store')
const original = store.cloneNode(true)
const scenario = byId('scenario')
const run = byId('run')
const compare = byId('compare')
const labels = ['Searched for shipping', 'Never saw the cart button', 'Tapped the photo repeatedly']
const changes = {
  delivery: 'Reveal delivery costs',
  button: 'Move the button above the photo',
  image: 'Enable product zoom',
  hold: 'Keep the original'
}
let timer
let action = 'hold'

function preview(variant) {
  store.replaceChildren(...original.cloneNode(true).children)
  const targets = discover(store)
  const target = targets[variant]
  if (variant === 'delivery' && target) target.open = true
  if (variant === 'button' && target) store.prepend(target)
  if (variant === 'image' && target) {
    const zoom = document.createElement('button')
    zoom.textContent = 'Zoom in'
    zoom.onclick = () => {
      zoom.textContent = target.classList.toggle('zoom') ? 'Zoom out' : 'Zoom in'
    }
    target.append(zoom)
  }
  if (target) target.classList.add('changed')
  byId('cart').onclick = event => {
    event.currentTarget.textContent = 'Added to demo bag'
    event.currentTarget.disabled = true
  }
  compare.disabled = action === 'hold' || !targets[action]
  compare.textContent = variant === 'hold' ? 'Show change' : 'Show original'
  if (compare.disabled) compare.textContent = 'Original'
}

function render(n) {
  const result = decide(simulate(scenario.value).slice(0,n))
  action = result.action
  byId('count').textContent = n + ' / 10 exits'
  byId('dots').replaceChildren(...Array.from({length:10}, (_,i) => {
    const dot = document.createElement('i')
    if (i < n) dot.className = 'filled'
    return dot
  }))
  byId('rules').replaceChildren(...result.rules.map((rule,i) => {
    const row = document.createElement('div')
    row.className = 'line'
    const number = document.createElement('b')
    number.textContent = rule.count
    row.append(labels[i], number)
    return row
  }))
  preview(action)
  byId('decision').textContent = n < 10 ? 'Observing visits' : changes[action]
  const best = result.rules.find(rule => rule.key === action)
  byId('reason').textContent = n < 10 ? 'The demo waits for ten exits before applying a rule.' :
    best ? best.count + ' of 10 exits share this signal. Fuzzy rule strength ' + best.strength.toFixed(2) + ' / 1.00. Try the highlighted change.' :
    'No signal stands out enough to start an experiment.'
  run.textContent = n === 10 ? 'Replay again' : n ? 'Finish replay' : 'Replay 10 exits'
}

let generation = 0
function reset() {
  generation++
  byId('file').value = ''
  byId('error').textContent = ''
  byId('synthetic').hidden = false
  byId('dots').style.display = ''
  run.hidden = false
  clearInterval(timer)
  timer = null
  render(0)
}
run.onclick = () => {
  if (timer) {
    clearInterval(timer)
    timer = null
    render(10)
    return
  }
  let n = 0
  render(0)
  timer = setInterval(() => {
    render(++n)
    if (n === 10) {
      clearInterval(timer)
      timer = null
    }
  }, 240)
}
scenario.onchange = reset
byId('reset').onclick = reset
compare.onclick = () => preview(compare.textContent === 'Show original' ? 'hold' : action)
reset()

async function loadMap(file) {
  reset()
  const current = generation
  try {
    const json = file?.name.toLowerCase().endsWith('.json')
    if (file?.size > (json ? 20000000 : 2000000)) throw new Error('Limit JSON to 20 MB and CSV to 2 MB.')
    const text = file ? await file.text() : await fetch('./heatmap.csv').then(response => response.text())
    if (current !== generation) return
    const result = json ? readRecording(JSON.parse(text)) : analyze(text)
    action = result.action
    byId('synthetic').hidden = true
    byId('dots').style.display = 'none'
    run.hidden = true
    byId('count').textContent = (file ? 'Imported' : 'Sample') + ' · ' + result.total + ' clicks'
    const exposure = result.unseen
    const rows = [
      ['Delivery clicks', result.delivery],
      ['Product image clicks', result.image],
      ['Cart clicks', result.button],
      ['Unmatched clicks', result.other],
      ['Cart unseen in visits', exposure ? exposure.count + ' / ' + exposure.all : 'Unknown']
    ]
    byId('rules').replaceChildren(...rows.map(([label,value]) => {
      const row = document.createElement('div')
      row.className = 'line'
      const number = document.createElement('b')
      number.textContent = value
      row.append(label,number)
      return row
    }))
    preview(action)
    byId('decision').textContent = changes[action]
    const basis = action === 'button' ? 'Share of visits without cart exposure' : 'Share of all clicks on this element group'
    byId('reason').textContent = action === 'hold'
      ? 'No clear lead. Check selector matches, signal strength and sample size.'
      : basis + ' produced a rule strength of ' + result.strength.toFixed(2) + '. Test this hypothesis before rollout.'
  } catch (error) {
    if (current === generation) byId('error').textContent = error instanceof SyntaxError ? 'Invalid recording JSON.' : error.message
  }
}
byId('file').onchange = event => {
  const file = event.target.files[0]
  if (file) loadMap(file)
}
byId('sample').onclick = () => loadMap()

const recordButton = byId('record')
const download = byId('download')
const status = byId('status')
let finish
recordButton.onclick = async () => {
  recordButton.disabled = true
  try {
    if (finish) {
      const session = finish()
      finish = null
      const file = new File([JSON.stringify(session)], 'evodom.json', {type:'application/json'})
      status.textContent = 'Stopped · ' + session.clicks.length + ' clicks'
      if (session.clicks.length) {
        download.href = URL.createObjectURL(file)
        download.hidden = false
        await loadMap(file)
      }
    } else {
      reset()
      if (download.href) URL.revokeObjectURL(download.href)
      download.hidden = true
      const { startRecording } = await import('./recorder.mjs')
      status.textContent = 'Recording · 0 clicks'
      finish = startRecording(store, count => {
        status.textContent = 'Recording · ' + count + ' clicks' + (count === 10000 ? ' · limit reached' : '')
      })
    }
  } catch (error) {
    status.textContent = error.message
  } finally {
    recordButton.textContent = finish ? 'Stop and analyze' : 'Record coffee clicks'
    for (const control of [run,scenario,byId('reset'),byId('sample'),byId('file')]) control.disabled = !!finish
    recordButton.disabled = false
  }
}
