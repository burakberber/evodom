import test from 'node:test'
import assert from 'node:assert/strict'
import { readRecording } from './recording.mjs'

const click = {type:3,data:{source:2,type:2,id:3}}
const snapshot = {type:2,data:{node:{id:1,childNodes:[
  {id:2,tagName:'figure',attributes:{class:'product-image'},childNodes:[{id:3,tagName:'span'}]}
]}}}
test('resolves nested targets from rrweb and ignores movement', () => {
  const events = [snapshot,{type:3,data:{source:1}},...Array(10).fill(click)]
  assert.equal(readRecording({events}).action,'image')
  assert.equal(readRecording(events).total,10)
})
test('updates the node index on replacement', () => {
  const mutation = {type:3,data:{source:0,removes:[{id:2}],adds:[{parentId:1,node:{id:3,tagName:'div',attributes:{id:'shipping'}}}]}}
  assert.equal(readRecording([snapshot,mutation,click]).delivery,1)
})
test('reads compact local recordings and rejects invalid data', () => {
  assert.equal(readRecording({format:'evodom-1',clicks:[{target:'button',ms:1}]}).button,1)
  assert.throws(()=>readRecording({format:'evodom-1',clicks:[{target:'bad'}]}))
  assert.throws(()=>readRecording([]))
})
