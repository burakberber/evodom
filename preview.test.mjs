import test from 'node:test'
import assert from 'node:assert/strict'
import { recommend } from './preview.mjs'

test('a recorded action keeps the original CTA and distinguishes reading first', () => {
  assert.equal(recommend({clicked:true,read:true,priceChecks:2}), 'description')
  assert.equal(recommend({clicked:true,hoverMs:1300}), 'complete')
})
test('preview follows measured behavior',()=>{
  assert.equal(recommend({priceChecks:2}), 'price')
  assert.equal(recommend({hoverMs:950,approached:true}), 'context')
  assert.equal(recommend({scrolled:true,seen:false}), 'placement')
  assert.equal(recommend({scrolled:true,seen:true}), 'hold')
  assert.equal(recommend({}), 'hold')
})
test('hover without a click can reveal details',()=>{
  assert.equal(recommend({priceMs:1200}), 'price')
  assert.equal(recommend({descriptionMs:1200}), 'description')
  assert.equal(recommend({priceMs:200}), 'hold')
})
