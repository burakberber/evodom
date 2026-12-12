export function trackInterest() {
  let previous
  let started
  let distance = 0
  let done = false

  function leave() {
    previous = null
    distance = 0
  }

  function move(x, y, time, box) {
    const dx = Math.max(box.left - x, 0, x - box.right)
    const dy = Math.max(box.top - y, 0, y - box.bottom)
    if (done || Math.hypot(dx, dy) > 64) {
      leave()
      return {elapsed:0, distance:0, trigger:false}
    }
    if (!previous || time - previous.time > 500) {
      started = time
      distance = 0
    } else {
      distance += Math.hypot(x - previous.x, y - previous.y)
    }
    previous = {x, y, time}
    const elapsed = time - started
    const trigger = elapsed >= 1500 && distance >= 80
    if (trigger) done = true
    return {elapsed, distance, trigger}
  }

  return {move, leave, click() { done = true }}
}

export function watchProximity(element, update) {
  const tracker = trackInterest()
  const controller = new AbortController()
  const options = {signal:controller.signal}
  function clear() {
    tracker.leave()
    update({elapsed:0, distance:0, trigger:false})
  }
  document.addEventListener('pointermove', event => {
    if (event.pointerType !== 'mouse' || event.buttons || document.hidden) return clear()
    const state = tracker.move(event.clientX, event.clientY, performance.now(), element.getBoundingClientRect())
    if (state.trigger) controller.abort()
    update(state)
  }, options)
  element.addEventListener('click', () => {
    tracker.click()
    controller.abort()
  }, options)
  window.addEventListener('blur', clear, options)
  document.addEventListener('pointerleave', clear, options)
  document.addEventListener('visibilitychange', clear, options)
  document.addEventListener('scroll', clear, {...options,capture:true})
  return () => controller.abort()
}
