function splitRow(line, separator) {
  const fields = []
  let field = ''
  let quoted = false
  for (let i = 0; i < line.length; i++) {
    const char = line[i]
    if (char === '"' && quoted && line[i+1] === '"') {
      field += '"'
      i++
    } else if (char === '"') quoted = !quoted
    else if (char === separator && !quoted) {
      fields.push(field.trim())
      field = ''
    } else field += char
  }
  if (quoted) throw new Error('Check CSV quotes. Use one line per element.')
  return [...fields, field.trim()]
}

function integer(value) {
  if (!/^\d+$/.test(value) || !Number.isSafeInteger(Number(value))) {
    throw new Error('Use nonnegative whole numbers for counts.')
  }
  return Number(value)
}

export function classify(selector) {
  const words = selector.toLowerCase().replace(/[^a-z0-9]+/g, ' ')
  const matches = [
    ['delivery', /\b(delivery|shipping|kargo|teslimat)\b/],
    ['image', /\b(img|image|photo|gallery|productimage|galeri)\b/],
    ['button', /\b(addtocart|addtobag|add to cart|add to bag|sepete ekle)\b/]
  ].filter(([,pattern]) => pattern.test(words))
  if (matches.length === 1) return matches[0][0]
  if (!matches.length && words.trim() === 'cart') return 'button'
  return 'other'
}

export function analyze(text) {
  const [header,...lines] = text.trim().split(/\r?\n/).filter(line => line.trim())
  if (!lines.length) throw new Error('Include a header and at least one element.')
  const separator = header.includes('\t') ? '\t' : header.includes(';') ? ';' : ','
  const columns = splitRow(header,separator).map(name => name.toLowerCase().replace(/[^a-z]/g,''))
  const find = (...names) => columns.findIndex(name => names.includes(name))
  const target = find('selector','cssselector','element','elementcssselector','elementselector','targetpath','path')
  const clicks = find('clicks','numberofclicks','clickcount','totalclicks','taps','numberoftaps','clickstaps')
  const views = find('views','visiblevisits')
  const visits = find('visits')
  if (target < 0 || clicks < 0) throw new Error('Use selector and clicks columns. Download the sample for an example.')
  const counts = {delivery:0, image:0, button:0, other:0}
  let total = 0
  let unseen = null
  for (const line of lines) {
    const row = splitRow(line, separator)
    if (row.length !== columns.length || !row[target]) throw new Error('Check the selector and column count on every row.')
    const key = classify(row[target])
    const count = integer(row[clicks])
    counts[key] += count
    total += count
    if (!Number.isSafeInteger(total)) throw new Error('Click total is too large.')
    if (key === 'button' && (row[views] || row[visits])) {
      const seen = integer(row[views])
      const all = integer(row[visits])
      if (!all || seen > all || unseen !== null) throw new Error('Use one cart exposure row with views between zero and visits.')
      unseen = {count:all-seen, all}
    }
  }
  return scoreClicks(counts, total, unseen)
}

export function scoreClicks(counts, total, unseen = null) {
  function rule(key, count, size) {
    const strength = size < 10 ? 0 : Math.min(1, Math.max(0, (count / size - .3) / .6))
    return {key, strength}
  }
  const [first,second] = [
    rule('delivery',counts.delivery,total),
    rule('image',counts.image,total),
    rule('button',unseen?.count,unseen?.all ?? 0)
  ].sort((a,b) => b.strength - a.strength)
  const action = first.strength >= .6 && first.strength - second.strength >= .15 ? first.key : 'hold'
  return {...counts,total,unseen,action,strength:first.strength}
}
