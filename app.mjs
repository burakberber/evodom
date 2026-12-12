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

function reset() {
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
