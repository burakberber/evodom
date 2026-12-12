import { discoverCards, install } from './adaptive.mjs'

const get = id => document.getElementById(id)
const host = get('sandbox')
const shadow = host.attachShadow({mode:'open'})
const style = document.createElement('style')
style.textContent = `
  .page {display:grid;grid-template-columns:repeat(auto-fit,minmax(min(260px,100%),1fr));gap:14px;overflow-wrap:anywhere}
  article,section,li,.card,.offer,.product {padding:18px;border:1px solid #c9d2e1;border-radius:12px;background:white}
  h1,h2,h3 {font-size:21px;margin:0 0 8px}
  summary,button {cursor:pointer}
  details {margin:12px 0}
  button {background:#182333;color:white;border:none;border-radius:8px;padding:12px 18px;font:inherit;margin:6px 0}
`
const page = document.createElement('div')
page.className = 'page'
shadow.append(style,page)
const capture = get('captureHtml')
const restore = get('restoreHtml')
const add = get('appendCard')
const found = get('found')
const result = get('resultHtml')
let instance
let serial = 0
let recording = false
let request = 0
const allowed = new Set('main header footer article section div p h1 h2 h3 h4 ul ol li b strong span em small button details summary br'.split(' '))
const blocked = new Set('script style iframe object embed template noscript svg math textarea select head title'.split(' '))

function copy(source,parent,depth=0) {
  if (depth > 80) throw new Error('This document is too deeply nested.')
  for (const node of source.childNodes) {
    if (node.nodeType === 3) {
      parent.append(node.data)
      continue
    }
    const tag = node.localName
    if (!tag || blocked.has(tag) || node.hasAttribute('hidden')) continue
    const button = tag === 'a' || node.getAttribute('role') === 'button' ||
      (tag === 'input' && node.type === 'submit')
    if (!button && !allowed.has(tag)) {
      copy(node,parent,depth+1)
      continue
    }
    const safe = document.createElement(button ? 'button' : tag)
    for (const key of ['aria-label','data-evodom','data-evodom-item','data-evodom-ignore']) {
      if (node.hasAttribute(key)) safe.setAttribute(key,node.getAttribute(key))
    }
    for (const cls of ['price','description','card','product','offer']) {
      if (node.classList.contains(cls)) safe.classList.add(cls)
    }
    if (tag === 'input') safe.textContent = node.value
    if (tag === 'details') safe.open = node.open
    copy(node,safe,depth+1)
    parent.append(safe)
  }
}

function renderCount(count) {
  found.textContent = count + ' eligible offer(s). ' + (count ? 'Explore the cards while recording, then stop to see changes.' :
    'Use a product card with one clear action, or mark a button with data-evodom="cta".')
  capture.disabled = !count && !recording
}
async function load(file) {
  const token = ++request
  try {
    if (file && file.size > 1000000) throw new Error('Choose HTML under 1 MB.')
    const source = file ? await file.text() : await fetch('./sample.html').then(r=>r.text())
    if (token !== request) return
    const template = document.createElement('template')
    template.innerHTML = source
    const fragment = document.createDocumentFragment()
    copy(template.content,fragment)
    instance?.restore()
    page.replaceChildren(fragment)
    host.hidden = false
    restore.disabled = true
    result.textContent = ''
    add.disabled = false
    renderCount(discoverCards(page).length)
  } catch (error) {
    if (token === request) result.textContent = error.message
  }
}

get('exampleHtml').onclick = () => load()
get('htmlFile').onchange = event => {
  if (event.target.files[0]) load(event.target.files[0])
}
add.onclick = () => {
  const item = document.createElement('article')
  item.dataset.evodomItem = 'extra-' + ++serial
  item.innerHTML = '<h3>Weekend pass</h3><details><summary>Description</summary>Two days, all locations.</details><details><summary>Price</summary>$40 per day</details><button>Book now</button>'
  page.append(item)
  if (!recording) renderCount(discoverCards(page).length)
}
capture.onclick = () => {
  recording = !recording
  get('htmlFile').disabled = get('exampleHtml').disabled = recording
  capture.textContent = recording ? 'Stop and preview changes' : 'Record this page'
  if (recording) {
    request++
    instance?.restore()
    result.textContent = ''
    restore.disabled = true
    instance = install(page,{site:'sandbox',onChange:renderCount})
    return
  }
  const reports = instance.stop()
  const labels = {
    hold:'No strong signal', complete:'Action completed', placement:'Try a higher action',
    price:'Highlight the action and reveal available pricing',
    description:'Highlight the action and reveal available details',
    context:'Highlight the action after hesitation', emphasis:'Highlight the action after exploration'
  }
  result.replaceChildren(...reports.map(({label,signal,action,active})=>{
    const line = document.createElement('p')
    line.textContent = label + ' · ' + (active ? labels[action] : 'Card removed') + ' · ' +
      Math.round(signal.travel) + ' px · ' + (signal.hoverMs/1000).toFixed(1) + ' s near action · ' +
      (signal.clicked ? 'Clicked' : 'No click')
    return line
  }))
  restore.disabled = false
}
restore.onclick = () => {
  instance?.restore()
  restore.disabled = true
  result.textContent = 'Original layout restored.'
}
