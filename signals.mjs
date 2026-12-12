export function measure(area,cta,visit,output,fields) {
  const controller = new AbortController()
  const options = {signal:controller.signal}
  let last
  let nearSince
  let hovered
  let previousScroll = scrollY
  const observe = new IntersectionObserver(entries => {
    if (entries.some(entry => entry.intersectionRatio >= .5)) visit.seen = true
  },{threshold:.5})
  observe.observe(cta)
  function paint() {
    if (!output) return
    output.textContent = Math.round(visit.travel) + ' px moved · ' + (visit.activeMs/1000).toFixed(1) +
      ' s engaged · ' + (visit.hoverMs/1000).toFixed(1) + ' s near CTA · ' + (visit.scrolled ? 'Scrolled' : 'No scroll')
  }
  function tick(event) {
    if (visit.clicked || document.hidden || !event.target.closest) return
    if (fields) {
      hovered = fields.price?.contains(event.target) ? 'priceInfo' :
        fields.description?.contains(event.target) ? 'description' : null
    } else hovered = event.target.closest('details')?.id
    const now = performance.now()
    const box = cta.getBoundingClientRect()
    const near = !hovered && event.clientX >= box.left-40 && event.clientX <= box.right+40 &&
      event.clientY >= box.top-40 && event.clientY <= box.bottom+40
    if (near) {
      visit.approached = true
      nearSince ??= now
    } else nearSince = null
    if (last && now-last.time < 1500) {
      visit.travel += Math.hypot(event.clientX-last.x,event.clientY-last.y)
    }
    last = {x:event.clientX,y:event.clientY,time:now}
    paint()
  }
  function leave() { last = nearSince = null }
  area.addEventListener('pointermove',tick,options)
  area.addEventListener('pointerleave',leave,options)
  window.addEventListener('blur',leave,options)
  document.addEventListener('visibilitychange',leave,options)
  window.addEventListener('scroll',()=>{
    if (Math.abs(scrollY-previousScroll) > 24 && !visit.clicked) {
      visit.scrolled = true
      previousScroll = scrollY
      leave()
      paint()
    }
  },options)
  area.addEventListener('scroll', () => {
    if (!visit.clicked) visit.scrolled = true
    leave()
  },options)
  let previous = performance.now()
  const timer = setInterval(()=>{
    const now = performance.now()
    if (!document.hidden && !visit.clicked && last && now-last.time < 5000) {
      const delta = Math.min(250,now-previous)
      visit.activeMs += delta
      if (hovered === 'description') visit.descriptionMs = (visit.descriptionMs ?? 0) + delta
      if (hovered === 'priceInfo') visit.priceMs = (visit.priceMs ?? 0) + delta
      if (nearSince) visit.hoverMs += Math.min(delta,now-nearSince)
      paint()
    }
    previous = now
  },200)
  paint()
  return () => {
    controller.abort()
    observe.disconnect()
    clearInterval(timer)
  }
}
