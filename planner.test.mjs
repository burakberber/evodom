import test from 'node:test'
import assert from 'node:assert/strict'
import {catalog,defaults,plan} from './planner.mjs'

// Independent reference: cheapest way to cover each of the 32 possible masks.
function reference(weights,budget) {
  const costs=Array(32).fill(Infinity)
  costs[0]=0
  for(const {cost,mask} of catalog) {
    costs.slice().forEach((c,m)=>{costs[m|mask]=Math.min(costs[m|mask],c+cost)})
  }
  return Math.max(...costs.map((cost,m)=>cost>budget?0:
    weights.reduce((sum,w,i)=>sum+((m>>i)&1)*w,0)))
}
test('empty budgets and zero weights produce no recommendations',()=>{
  assert.deepEqual(plan(defaults,0).ids,[])
  assert.deepEqual(plan([0,0,0,0,0],6).ids,[])
})
test('reject invalid inputs',()=>{
  for(const w of [[1],Array(5),[0,1,-1,0,0],[1,2,3,4,NaN]])assert.throws(()=>plan(w,5))
  for(const b of [-1,2.5,21])assert.throws(()=>plan(defaults,b))
})
test('stable recommendations and explicit baseline',()=>{
  assert.deepEqual(plan(defaults,5),plan(defaults,5))
  const b=plan(defaults,5,{rounds:0})
  assert.deepEqual(b.ids,b.baseline.ids)
})
test('budget, uniqueness and coverage across 60 synthetic scenarios',()=>{
  let improved=0,matched=0,baseline=0,planned=0
  for(const weights of [defaults,[1,1,1,1,1],[2,9,4,1,6],[9,0,5,4,3],[3,4,8,6,1],[1,2,3,4,9]]) {
    for(let budget=1;budget<=10;budget++){
      const r=plan(weights,budget)
      const exact=reference(weights,budget)
      assert.equal(r.ids.length,new Set(r.ids).size)
      assert.equal(r.cost,r.ids.reduce((s,i)=>s+catalog[i].cost,0))
      assert.ok(r.cost<=budget)
      assert.equal(r.mask,r.ids.reduce((s,i)=>s|catalog[i].mask,0))
      assert.equal(r.score,weights.reduce((s,w,i)=>s+((r.mask>>i)&1)*w,0))
      assert.ok(r.score>=r.baseline.score && r.score<=exact)
      improved+=Number(r.score>r.baseline.score)
      baseline+=r.baseline.score
      planned+=r.score
      matched+=Number(r.score===exact)
    }
  }
  console.log({improved,matched,baseline,planned})
  assert.ok(improved>0)
})
