import { measure } from './signals.mjs'
import { recommend } from './preview.mjs'

export function identify(label) {
  const text = label.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replaceAll('ı','i')
  if (/^(hemen |simdi )?(kirala|arac kirala|satin al|sepete ekle|rezervasyon yap|teklif al|rent|buy|add to (cart|bag)|book now|reserve|get a quote|subscribe|sign up|start trial)\b/.test(text)) return 'cta'
  if (/\b(description|details|aciklama|aciklamasi|detaylar|ozellikler)\b/.test(text)) return 'description'
  if (/\b(price|cost|fees|fiyat|ucret|tutar)\b/.test(text)) return 'price'
  return null
}

export function itemKey(site,id) {
  if (!site || !id || !/^[\w-]{1,48}$/.test(site) || !/^[\w-]{1,80}$/.test(id)) return null
  return 'site:' + site + ':' + id
}

const container = '[data-evodom-item],article,section,li,.card,.product,.offer,[role="listitem"]'
const actions = 'button,a,[role="button"],input[type="submit"],[data-evodom="cta"]'
function role(node) {
  return node.dataset.evodom || identify(node.getAttribute('aria-label') || node.value || node.textContent)
}

export function discoverCards(root) {
  const groups = new Map()
  for (const cta of root.querySelectorAll(actions)) {
    if (cta.closest('[hidden],[data-evodom-ignore]') || role(cta) !== 'cta') continue
    let card = cta.closest('[data-evodom-item]') || cta.closest(container)
    if (!card || !root.contains(card)) card = root
    if (!groups.has(card)) groups.set(card,[])
    groups.get(card).push(cta)
  }
  const cards = []
  for (const [area,buttons] of groups) {
    const explicit = buttons.filter(node => node.dataset.evodom === 'cta')
    const eligible = explicit.length ? explicit : buttons
    if (eligible.length !== 1) continue
    const [cta] = eligible
    const fields = {}
    for (const node of area.querySelectorAll('summary,[data-evodom="description"],[data-evodom="price"],.price,.description')) {
      const key = node.matches('.price') ? 'price' : node.matches('.description') ? 'description' : role(node)
      if (key === 'price' || key === 'description') fields[key] = node.closest('details') || node
    }
    cards.push({area,cta,...fields})
  }
  return cards
}

function adapt(card, action) {
  const {cta,area} = card
  const undo = []
  const field = card[action]
  if (field?.localName === 'details' && !field.open) {
    field.open = true
    undo.push(()=>{field.open = false})
  }
  if (action === 'placement') {
    const title = area.querySelector('h1,h2,h3,h4')
    if (title && title.parentNode === cta.parentNode && !cta.closest('form')) {
      const marker = document.createComment('original position')
      cta.before(marker)
      title.after(cta)
      undo.push(()=>{if (marker.isConnected && cta.isConnected) marker.replaceWith(cta)})
    }
  }
  if (!['hold','complete'].includes(action)) {
    const before = [cta.style.outline,cta.style.outlineOffset]
    cta.style.outline = '3px solid #2463eb'
    cta.style.outlineOffset = '3px'
    undo.push(()=>{[cta.style.outline,cta.style.outlineOffset] = before})
  }
  return () => undo.reverse().forEach(fn => fn())
}

export function install(root, {site, shared=false, onChange=()=>{}, onError=console.error}={}) {
  const sessions = new Map()
  const running = new Map()
  const rollbacks = []
  let stopped = false
  async function post(path, payload) {
    const response = await fetch(path,{method:'POST',body:JSON.stringify(payload),keepalive:true})
    if (!response.ok) throw new Error('EvoDOM endpoint unavailable')
    return response.json()
  }
  function attach(card,key) {
    const {area,cta,description,price} = card
    let session = sessions.get(key)
    if (!session) {
      const signal = {travel:0,activeMs:0,hoverMs:0,priceChecks:0,clicked:false,read:false,seen:false}
      session = {signal, label:cta.getAttribute('aria-label') || cta.value || cta.textContent.trim()}
      sessions.set(key,session)
      if (shared && typeof key === 'string') {
        session.ready = post('/visit',{item:key}).then(data=>{
          session.assignment = data
          if (!stopped) applyAssigned(key)
        }).catch(onError)
      }
    }
    const {signal} = session
    const initial = [price,description].filter(field => field?.localName === 'details').map(field => [field,field.open])
    const resetFields = () => {
      for (const [field,open] of initial) field.open = open
    }
    const controller = new AbortController()
    const options = {signal:controller.signal,capture:true}
    const detach = measure(area,cta,signal,null,card)
    cta.addEventListener('click',()=>{signal.clicked = true},options)
    for (const field of [description,price]) {
      field?.addEventListener('click',event=>{
        if (signal.clicked || (field.localName === 'details' && (field.open || !event.target.closest('summary')))) return
        if (field === description) signal.read = true
        else signal.priceChecks++
      },options)
    }
    running.set(key,{card,resetFields,dispose(){detach();controller.abort()}})
    applyAssigned(key)
  }
  function applyAssigned(key) {
    const current = running.get(key)
    const assignment = sessions.get(key)?.assignment
    if (!current || !['expanded','open'].includes(assignment?.layout) || current.undo) return
    current.undo = adapt(current.card,assignment.report.chosen)
  }
  function scan() {
    const cards = discoverCards(root)
    const next = new Map()
    for (const card of cards) {
      const key = itemKey(site,card.area.dataset?.evodomItem) || card.area
      next.set(key,next.has(key) ? null : card)
    }
    for (const [key,entry] of running) {
      const card = next.get(key)
      if (card && ['area','cta','description','price'].every(k=>card[k] === entry.card[k])) continue
      entry.dispose()
      entry.undo?.()
      running.delete(key)
    }
    for (const [key,card] of next) if (card && !running.has(key)) attach(card,key)
    onChange(running.size)
  }
  let frame
  const observer = new MutationObserver(() => {
    if (!frame) frame = requestAnimationFrame(() => {
      frame = null
      scan()
    })
  })
  scan()
  observer.observe(root,{subtree:true,childList:true,characterData:true,attributes:true,
    attributeFilter:['data-evodom','data-evodom-item','aria-label','hidden','class','data-evodom-ignore']})
  function restore() {
    while (rollbacks.length) rollbacks.pop()()
  }
  function stop({preview=true}={}) {
    if (stopped) return []
    stopped = true
    observer.disconnect()
    cancelAnimationFrame(frame)
    window.removeEventListener('pagehide',leave)
    const results = []
    for (const [key,session] of sessions) {
      const entry = running.get(key)
      entry?.dispose()
      if (entry?.undo) rollbacks.push(entry.undo)
      const signal = {...session.signal}
      const action = recommend(signal)
      if (entry && preview) {
        entry.resetFields()
        rollbacks.push(adapt(entry.card,action))
      }
      results.push({label:session.label,action,signal,active:!!entry})
      if (session.ready) session.ready.then(()=>{
        if (!session.assignment) return
        const payload = {id:session.assignment.id,...signal}
        if (unloading && navigator.sendBeacon('/finish',JSON.stringify(payload))) return
        post('/finish',payload).catch(onError)
      })
    }
    return results
  }
  let unloading = false
  function leave(event) {
    if (event.persisted) return
    unloading = true
    stop({preview:false})
  }
  window.addEventListener('pagehide',leave)
  return {stop,restore}
}
