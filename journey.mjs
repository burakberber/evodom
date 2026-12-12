export function startJourney({catalog, screen, send, page=document, clock=()=>performance.now(), onError=console.error}) {
  if (!catalog.screens.includes(screen) || typeof send !== 'function') throw new Error('Invalid journey configuration')
  const journey = crypto.randomUUID()
  const queue = []
  const controller = new AbortController()
  const options = {capture:true,passive:true,signal:controller.signal}
  let seq = 0
  let previous = clock()
  let lastActivity = previous
  let visible = !page.hidden
  let active = 0
  let stopped = false
  let pending

  function account(activity=false) {
    const now = clock()
    if (visible) active += Math.max(0,Math.min(now,lastActivity+30000)-previous)
    if (activity) lastActivity = now
    previous = now
  }
  function flush() {
    if (pending) return pending
    pending = Promise.resolve().then(async()=>{
      while (queue.length) {
        const batch = queue.slice(0,32)
        await send(batch)
        queue.splice(0,batch.length)
      }
    }).finally(()=>{pending=null})
    return pending
  }
  function background() {
    flush().catch(onError)
  }
  function emit(kind, action=null, outcome=null) {
    account()
    queue.push(Object.freeze({v:1,journey,seq:++seq,at:Date.now(),kind,screen,action,outcome,activeMs:Math.round(active)}))
    active = 0
    if (queue.length >= 32) background()
  }
  function view(next) {
    if (stopped || !catalog.screens.includes(next)) throw new Error('Unknown screen or closed journey')
    account(true)
    emit('leave')
    screen = next
    emit('view')
  }
  function action(name,outcome='intent') {
    if (stopped || !catalog.actions.includes(name) || !['intent','success','failure','cancel'].includes(outcome)) {
      throw new Error('Unknown action, outcome or closed journey')
    }
    account(true)
    emit('action',name,outcome)
  }
  function stop() {
    if (!stopped) {
      stopped = true
      clearInterval(timer)
      controller.abort()
      emit('end')
    }
    return flush()
  }
  for (const type of ['pointermove','pointerdown','keydown','scroll']) {
    page.addEventListener(type,()=>account(true),options)
  }
  page.addEventListener('click',event=>{
    const name = event.target.closest?.('[data-journey-action]')?.dataset.journeyAction
    if (name && catalog.actions.includes(name)) action(name)
  },options)
  page.addEventListener('visibilitychange',()=>{
    account()
    visible = !page.hidden
    if (visible) lastActivity = previous
    else {
      emit('checkpoint')
      background()
    }
  },options)
  page.defaultView.addEventListener('pagehide',event=>{
    if (event.persisted) background()
    else stop().catch(onError)
  },options)
  const timer = setInterval(background,5000)
  emit('view')
  return {view,action,flush,stop}
}

export async function sendJourney(batch) {
  const response = await fetch('/evodom/events', {
    method:'POST',
    headers:{'Content-Type':'application/json'},
    body:JSON.stringify(batch),
    mode:'same-origin',
    credentials:'same-origin',
    redirect:'error',
    keepalive:true
  })
  if (response.status !== 204) throw new Error('Journey delivery failed (' + response.status + ')')
}
