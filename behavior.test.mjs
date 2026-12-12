import test from 'node:test'
import assert from 'node:assert/strict'
import { createSession } from './behavior.mjs'

test('switching back suggests a comparison once', () => {
  const visit = createSession()
  assert.equal(visit('inspect','a'),null)
  assert.equal(visit('inspect','b'),null)
  assert.deepEqual(visit('inspect','a'),{action:'compare',items:['a','b']})
  assert.equal(visit('inspect','b'),null)
})
test('repeat pricing interest reveals the same item details only', () => {
  const visit = createSession()
  assert.equal(visit('price','a'),null)
  assert.equal(visit('price','b'),null)
  assert.deepEqual(visit('price','a'),{action:'explain',items:['a']})
  assert.equal(visit('price','a'),null)
})
test('repeated views of one item and unrelated items cannot trigger comparison', () => {
  const visit = createSession()
  for (const id of ['a','a','a','b','c']) assert.equal(visit('inspect',id),null)
})

import { summarize, chooseLayout, sampleHistory } from './behavior.mjs'
test('an open before rent starts a trial, not a rollout', () => {
  const data = sampleHistory('trial')
  assert.equal(summarize(data).phase,'trial')
  assert.equal(chooseLayout(data,0.1),'expanded')
  assert.equal(chooseLayout(data,0.9),'control')
})
test('an experiment can promote or reject the change', () => {
  assert.equal(chooseLayout(sampleHistory('win')),'open')
  assert.equal(chooseLayout(sampleHistory('flat')),'closed')
})
test('insufficient traffic stays at baseline', () => {
  assert.equal(chooseLayout([]),'baseline')
})

import { policy } from './policy.mjs'
test('shared policy selects and evaluates changes independently',()=>{
  assert.equal(policy(sampleHistory('win')).phase,'open')
  assert.equal(policy(sampleHistory('flat')).phase,'closed')
  assert.equal(policy(sampleHistory('trial')).chosen,'description')
  const rows = sampleHistory('trial').map(row=>({...row,priceChecks:row.read?2:0,read:false}))
  assert.equal(policy(rows).chosen,'price')
  const missed = rows.map(row=>({...row,priceChecks:0,scrolled:true,activeMs:2000,seen:row.clicked}))
  assert.equal(policy(missed).chosen,'placement')
  const hesitant = missed.map(row=>({...row,seen:true,travel:90,hoverMs:1000,approached:!row.clicked}))
  assert.equal(policy(hesitant).chosen,'context')
})
