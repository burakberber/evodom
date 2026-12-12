import { record } from './rrweb.mjs'
import { category } from './recording.mjs'

let running = false
export function startRecording(root, onCount = () => {}) {
  if (!(root instanceof Element) || running) throw new Error('Choose one available recording area.')
  const clicks = []
  const start = performance.now()
  const stop = record({
    maskAllInputs: true,
    maskTextSelector: '*',
    inlineStylesheet: false,
    sampling: {mousemove:false},
    emit({type,data}) {
      if (type !== 3 || data.source !== 2 || data.type !== 2) return
      let node = record.mirror.getNode(data.id)
      if (!(node instanceof Element) || !root.contains(node) ||
          node.closest('input,textarea,select,[contenteditable],.rr-block,[data-evodom-ignore]')) return
      let target = 'other'
      while (node && root.contains(node)) {
        target = category(node.localName, {
          id:node.id, class:node.getAttribute('class'),
          'aria-label':node.getAttribute('aria-label'),
          'data-evodom':node.getAttribute('data-evodom')
        })
        if (target !== 'other') break
        node = node.parentElement
      }
      if (clicks.length >= 10000) return
      clicks.push({target,ms:Math.round(performance.now()-start)})
      onCount(clicks.length)
    }
  })
  if (!stop) throw new Error('rrweb could not start.')
  running = true
  let finished = false
  return () => {
    if (!finished) {
      stop()
      running = false
      finished = true
    }
    return {format:'evodom-1', clicks}
  }
}
