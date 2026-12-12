import test from 'node:test'
import assert from 'node:assert/strict'
import { trackInterest } from './proximity.mjs'

const box = {left:100,right:200,top:100,bottom:250}
function walk(tracker, start=0, x=80) {
  return Array.from({length:9},(_,i)=>tracker.move(x,110+i*12,start+i*200,box))
}
test('nearby motion triggers once and only after sustained movement',()=>{
  const tracker=trackInterest()
  assert.equal(walk(tracker).filter(v=>v.trigger).length,1)
  assert.equal(walk(tracker,1800).some(v=>v.trigger),false)
})
test('a click, distant movement and a long pause suppress the cue',()=>{
  const tracker=trackInterest()
  tracker.click()
  assert.equal(walk(tracker).some(v=>v.trigger),false)
  assert.equal(walk(trackInterest(),0,0).some(v=>v.trigger),false)
  const paused=trackInterest()
  paused.move(80,100,0,box)
  assert.equal(paused.move(80,200,4000,box).trigger,false)
})
test('stationary samples cannot trigger a cue',()=>{
  const tracker=trackInterest()
  for(let i=0;i<12;i++) assert.equal(tracker.move(99,120,i*200,box).trigger,false)
})
