import { classify, scoreClicks } from './heatmap.mjs'

export function category(tag, attributes = {}) {
  const hint = attributes['data-evodom']
  if (['delivery','button','image','other'].includes(hint)) return hint
  if (attributes.id === 'cart') return 'button'
  return classify([tag,attributes.id,attributes.class,attributes['aria-label']].join(' '))
}

export function readRecording(input) {
  const counts = {button:0,delivery:0,image:0,other:0}
  if (input?.format === 'evodom-1' && Array.isArray(input.clicks)) {
    for (const item of input.clicks) {
      if (typeof item?.target !== 'string' || !Object.hasOwn(counts,item.target) ||
          !Number.isFinite(item.ms) || item.ms < 0) throw new Error('Invalid EvoDOM click.')
      counts[item.target]++
    }
  } else {
    const events = Array.isArray(input) ? input : input?.events
    if (!Array.isArray(events)) throw new Error('Choose an EvoDOM or rrweb JSON recording.')
    const nodes = new Map()
    function index(node, parent) {
      nodes.set(node.id, {tag:node.tagName, attrs:{...node.attributes}, parent})
      for (const child of node.childNodes ?? []) index(child,node.id)
    }
    function resolve(id) {
      let key = 'other'
      for (let depth = 0; depth < 128; depth++) {
        const node = nodes.get(id)
        if (!node) return 'other'
        if (key === 'other') key = category(node.tag,node.attrs)
        if (node.parent == null) return key
        id = node.parent
      }
      return 'other'
    }
    for (const {type,data} of events) {
      if (type === 2) {
        nodes.clear()
        index(data.node,null)
      }
      if (type !== 3) continue
      if (data.source === 0) {
        for (const item of data.removes ?? []) nodes.delete(item.id)
        for (const item of data.adds ?? []) index(item.node,item.parentId)
        for (const item of data.attributes ?? []) {
          const node = nodes.get(item.id)
          if (node) node.attrs = {...node.attrs,...item.attributes}
        }
      }
      if (data.source === 2 && data.type === 2) counts[resolve(data.id)]++
    }
  }
  const total = Object.values(counts).reduce((sum,n) => sum+n,0)
  if (!total) throw new Error('No click events found. Record a few clicks first.')
  return scoreClicks(counts,total)
}
