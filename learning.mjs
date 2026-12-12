import { attachTools } from './visit-tools.mjs'
import { createSession, summarize, sampleHistory, chooseLayout } from './behavior.mjs'
import './ideas.mjs'
import { measure } from './signals.mjs'

const get = id => document.getElementById(id)
const catalog = {
  cars: {
    cta:'Rent', fields:['Three days','Deposit','Distance','Transmission'],
    items:[
      ['City compact','$126','$200','600 km','Automatic','Fits two cabin bags. Pick up at the terminal and return with a full tank.','$38 × 3 days + $12 airport fee'],
      ['Family wagon','$174','$250','Unlimited','Automatic','Seats five with space for three large bags. Includes a second driver.','$54 × 3 days + $12 airport fee']
    ]
  },
  books: {
    cta:'Buy', fields:['Price','Pages','Format','Sample'],
    items:[
      ['The Quiet Orbit','$18','288','Paperback','At dawn the moon slipped out of sight.','A telescope operator on a distant island receives a signal from home.','$14 book + $4 delivery'],
      ['Blue Hour','$24','352','Hardcover','She found the map inside a clock.','A young cartographer retraces a lost journey across the coast.','$20 book + $4 delivery']
    ]
  }
}
const industry = get('industry')
const mode = get('historyMode')
const local = new Map()
let session
let visits
let active
let product
let extra = []
let detach
let generation = 0
const shared = () => mode.value === 'shared'
const telemetry = document.createElement('div')
telemetry.id = 'telemetry'
get('offer').after(telemetry)
const interventions = {
  description:'Expand the description',
  price:'Show the cost breakdown',
  context:'Show key terms beside the action',
  placement:'Move the action below the title'
}
async function post(path,data) {
  const response = await fetch(path,{method:'POST',body:JSON.stringify(data),keepalive:true})
  if (!response.ok) throw new Error('Server unavailable')
  return response.json()
}
function hasActivity(row) {
  return row.clicked || row.read || row.priceChecks || row.activeMs || row.travel || row.scrolled
}
function finishShared() {
  detach?.()
  if (!visits) return []
  return visits.filter(v => v?.id && !v.saved).map(v => ({id:v.id,clicked:v.clicked,read:v.read,
    travel:v.travel,activeMs:v.activeMs,hoverMs:v.hoverMs,approached:v.approached,
    scrolled:v.scrolled,seen:v.seen,priceChecks:v.priceChecks}))
}
window.addEventListener('pagehide',event => {
  if (!event.persisted) for (const row of finishShared().filter(hasActivity)) navigator.sendBeacon('/finish',JSON.stringify(row))
})
if (location.port === '8862') {
  mode.add(new Option('Shared visits · local server','shared'),0)
  mode.value = 'shared'
}

function historyFor(id) {
  const key = industry.value + '-' + id
  if (mode.value !== 'manual') return id === 0 ? extra : []
  if (!local.has(key)) local.set(key,[])
  return local.get(key)
}
function metric(label,group) {
  return '<div class="line"><span>' + label + '</span><b>' + (group.total ? group.clicks + '/' + group.total + ' · ' + Math.round(group.value*100) + '%' : '—') + '</b></div>'
}
function stats() {
  const report = visits[active].report ?? summarize(historyFor(active))
  const phases = {
    observe:['Collecting visits','Compare visits with and without a description open before the first action.'],
    trial:['Testing both layouts','Readers clicked more often. Randomly start each new visit with the description open or closed.'],
    open:['Open by default','The expanded layout cleared the demo threshold. New visits to this item start with the full description.'],
    closed:['Keep it collapsed','The trial showed no clear lift. Visitors can still expand the description.']
  }
  const [title,reason] = phases[report.phase]
  get('phase').textContent = title
  get('metrics').innerHTML = metric('Opened description',report.readers) + metric('Other visits',report.others) +
    metric('Test · closed first',report.control) + metric('Test · open first',report.expanded)
  get('explanation').textContent = reason + ' Counts show ' + product.cta.toLowerCase() + ' clicks per completed visit.'
}
async function display(id) {
  detach?.()
  for (const control of [industry,mode,get('undo'),get('clearVisits'),get('nextVisit'),get('pattern')]) control.disabled = false
  get('startVisit').textContent = 'Start recording'
  get('startVisit').disabled = get('simulateVisit').disabled = true
  get('togglePreview').hidden = true
  telemetry.textContent = ''
  const token = ++generation
  if (shared() && !visits[id]) {
    get('offer').textContent = 'Loading visit…'
    try {
      const result = await post('/visit',{item:industry.value+'-'+id})
      if (token !== generation) return
      visits[id] = {...result,read:false,clicked:false,travel:0,activeMs:0,hoverMs:0,priceChecks:0}
    } catch {
      if (token === generation) get('offer').textContent = 'Visit server unavailable. Choose a synthetic scenario.'
      return
    }
  }
  active = id
  const row = product.items[id]
  const visit = visits[id] ??= {layout:chooseLayout(historyFor(id)),read:false,clicked:false}
  visit.travel ??= 0
  visit.activeMs ??= 0
  visit.hoverMs ??= 0
  visit.priceChecks ??= 0
  const expanded = ['open','expanded'].includes(visit.layout)
  const strategy = visit.report?.chosen ?? 'description'
  get('visitLabel').textContent = expanded && strategy !== 'description' ? 'Demo · Adapted' : 'Demo · ' + (expanded ? 'Open first' : 'Closed first')
  get('products').replaceChildren(...product.items.map(([name],index) => {
    const button = document.createElement('button')
    button.textContent = name
    button.setAttribute('aria-pressed',String(id === index))
    button.onclick = () => display(index)
    return button
  }))
  get('offer').innerHTML = '<div class="line"><h2>' + row[0] + '</h2><b>' + row[1] + '</b></div>' +
    '<p>' + row.slice(2,4).join(' · ') + '</p><details id="description"><summary>Description</summary>' +
    row[5] + '</details><details id="priceInfo"><summary>Price breakdown</summary>' + row[6] +
    '</details><button id="convert">' + product.cta + '</button>'
  const description = get('description')
  description.open = visit.open ?? (expanded && strategy === "description")
  description.ontoggle = () => {
    visit.open = description.open
    if (description.open && !visit.clicked && !expanded) visit.read = true
  }
  const convert = get('convert')
  function mark() {
    convert.textContent = product.cta + ' click recorded'
    convert.disabled = true
  }
  if (visit.clicked) mark()
  convert.onclick = () => {
    if (description.open && !expanded) visit.read = true
    visit.clicked = true
    mark()
    get('insight').textContent = 'One click counted for this item. Finish the visit to include it in the report.'
  }
  const price = get('priceInfo')
  if (expanded && strategy === 'price') price.open = true
  if (expanded && strategy === 'placement') get('offer').firstElementChild.after(convert)
  if (expanded && strategy === 'context') {
    const note = document.createElement('p')
    note.textContent = product.fields[1] + ' · ' + row[2] + ' / ' + product.fields[2] + ' · ' + row[3]
    convert.before(note)
  }
  function resume() {
    if (visit.id && !visit.saved) detach = measure(get('offer'),convert,visit,telemetry)
  }
  resume()
  price.ontoggle = () => {
    if (price.open && !visit.clicked && visit.id) visit.priceChecks++
    if (visit.id) return
    if (price.open && session('price',id)) {
      price.before(document.createElement('hr'))
      price.replaceWith(document.createTextNode(row[6]))
      get('insight').textContent = 'Two price checks. The breakdown stays visible in this view.'
    }
  }
  if (!visit.id && session('inspect',id)) {
    get('comparison').innerHTML = '<h2>Compare options</h2><table><tr><th>Feature</th>' +
      product.items.map(item => '<th>' + item[0] + '</th>').join('') + '</tr>' +
      product.fields.map((field,i) => '<tr><th>' + field + '</th>' +
        product.items.map(item => '<td>' + item[i+1] + '</td>').join('') + '</tr>').join('') + '</table>'
    get('insight').textContent = 'You returned to the first option. Compare both here.'
  }
  stats()
  if (visit.id) {
    get('insight').textContent = 'Local measurement active · Only visit totals are saved.'
    if (visit.report.chosen) {
      get('phase').textContent = interventions[strategy]
      get('explanation').textContent = ({trial:'Randomized trial in progress.',open:'The trial selected the new layout.',closed:'The trial retained the original.'})[visit.report.phase] + ' Counts show visits with a CTA click.'
    }
  }
  attachTools({visit,product,row,suspend:()=>detach?.(),resume,save:async () => {
    if (!visit.id) return
    const summary = finishShared().find(item => item.id === visit.id)
    await post('/finish',summary)
    visit.saved = true
  }})
}
function next() {
  product = catalog[industry.value]
  session = createSession()
  visits = []
  get('comparison').replaceChildren()
  get('insight').textContent = 'Switch to the second option and back to compare, or open the price twice.'
  display(0)
}
function restart() {
  for (const row of finishShared().filter(hasActivity)) navigator.sendBeacon('/finish',JSON.stringify(row))
  extra = mode.value === 'manual' ? [] : sampleHistory(mode.value)
  get('clearVisits').hidden = mode.value !== 'manual'
  next()
}
industry.onchange = restart
mode.onchange = restart
get('nextVisit').onclick = async () => {
  if (shared()) {
    const token = ++generation
    const rows = finishShared()
    get('nextVisit').disabled = true
    try {
      await Promise.all(rows.map(row => post('/finish',row)))
      if (token === generation) next()
    } catch {
      get('insight').textContent = 'Could not save. Retry this visit.'
    } finally {
      get('nextVisit').disabled = false
    }
    return
  }
  visits.forEach((visit,id) => historyFor(id).push(visit))
  next()
}
get('clearVisits').onclick = () => {
  for (const id of [0,1]) historyFor(id).length = 0
  next()
}
get('undo').onclick = () => {
  get('comparison').replaceChildren()
  session = createSession()
  get('insight').textContent = 'View restored.'
  display(active)
}
restart()
