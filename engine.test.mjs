import test from 'node:test'
import assert from 'node:assert/strict'
import { decide, simulate } from './engine.mjs'

for (const mode of ['delivery', 'button', 'image', 'hold']) {
  test(mode + ' after ten exits', () => {
    const visits = simulate(mode)
    assert.equal(decide(visits.slice(0,9)).action, 'hold')
    assert.equal(decide(visits).action, mode)
  })
}

test('purchases do not count as exits', () => {
  const visits = simulate('button')
  visits[0].purchased = true
  assert.equal(decide(visits).action, 'hold')
})

test('conflicting signals keep the original', () => {
  const visits = simulate('image').map(v => ({...v, delivery:v.image}))
  assert.equal(decide(visits).action, 'hold')
})
