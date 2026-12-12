import test from 'node:test'
import assert from 'node:assert/strict'
import { analyze } from './heatmap.mjs'

test('reads quoted selectors and counts unmatched clicks in the denominator', () => {
  const result = analyze('CSS Selector,Clicks\n"div.product-image, img",70\nnav,30')
  assert.equal(result.action, 'image')
  assert.equal(result.total, 100)
  assert.equal(result.other, 30)
})
test('recognizes delivery in semicolon exports', () => {
  assert.equal(analyze('Element;Number of clicks\n#shipping;40\n.other;10').action,'delivery')
})
test('requires measured exposure for a button move', () => {
  assert.equal(analyze('selector,clicks\n#cart,0\nnav,50').action,'hold')
  assert.equal(analyze('selector,clicks,views,visits\n#cart,0,2,20\nnav,50,,').action,'button')
})
test('holds for small, ambiguous and competing samples', () => {
  for (const rows of ['img,9','img,40\n.shipping,40','.shipping img,100','nav,0']) {
    assert.equal(analyze('selector,clicks\n'+rows).action,'hold')
  }
})
test('rejects missing columns, invalid counts and invalid visibility', () => {
  for (const data of ['x,y\n1,2','selector,clicks\nimg,-2','selector,clicks,views,visits\n#cart,3,20,10']) {
    assert.throws(() => analyze(data))
  }
})
