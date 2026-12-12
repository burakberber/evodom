import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {startJourney} from './journey.mjs'
import {createJourneyStore} from './journey-store.mjs'

const catalog = {screens:['home','list','item'], actions:['filter','save','menu']}
const member = {tenant:'team-a', member:'pseudonym-001', role:'editor', session:'session-001'}
function fixture(send) {
  const page = new EventTarget()
  page.hidden = false
  page.defaultView = new EventTarget()
  let time = 0
  const batches = []
  const tracker = startJourney({page,catalog,screen:'home',clock:()=>time,
    send:send ?? (async batch => batches.push(...batch))})
  return {page,tracker,batches,advance:n=>{time+=n}}
}

test('retains loops and arbitrary depth while excluding raw page information',async()=>{
  const {tracker,batches}=fixture()
  for(let i=0;i<34;i++) tracker.view(i%2 ? 'item':'list')
  tracker.action('save','success')
  assert.throws(()=>tracker.view('/users/42?secret=abc'))
  assert.throws(()=>tracker.action('somebody@example.org'))
  await tracker.stop()
  assert.equal(batches.filter(e=>e.kind==='view').length,35)
  assert.equal(batches.at(-2).screen,'item')
  assert.equal(batches.at(-2).outcome,'success')
  assert.deepEqual(batches.map(e=>e.seq),batches.map((_,i)=>i+1))
})
test('hidden and idle time are excluded, stop removes listeners',async()=>{
  const {tracker,page,advance,batches}=fixture()
  advance(1200)
  page.hidden=true
  page.dispatchEvent(new Event('visibilitychange'))
  advance(90000)
  page.hidden=false
  page.dispatchEvent(new Event('visibilitychange'))
  advance(60000)
  await tracker.stop()
  assert.equal(batches.find(e=>e.kind==='checkpoint').activeMs,1200)
  assert.equal(batches.reduce((sum,e)=>sum+e.activeMs,0),31200)
  assert.throws(()=>tracker.action('save'))
})
test('retries use stable sequence keys and server identity',async()=>{
  const db = new DatabaseSync(':memory:')
  const store=createJourneyStore(db,catalog)
  let fail=true
  const {tracker}=fixture(async rows=>{
    store(member,rows)
    if(fail) {fail=false; throw Error('lost acknowledgment')}
  })
  await assert.rejects(tracker.flush())
  await tracker.stop()
  const rows=db.prepare('SELECT * FROM journey_events ORDER BY seq').all()
  assert.equal(rows.length,2)
  assert.equal(rows[0].tenant,member.tenant)
  const event=JSON.parse(rows[0].payload)
  assert.throws(()=>store(null,[event]))
  assert.throws(()=>store(member,[event,{...event,seq:3,email:'private'}]))
  assert.throws(()=>store(member,[{...event,screen:'item'}]))
  assert.equal(db.prepare('SELECT count(*) AS n FROM journey_events').get().n,2)
  db.close()
})
test('tenant separation and rollback on a conflicting replay',async()=>{
  const {tracker,batches}=fixture()
  await tracker.stop()
  const db = new DatabaseSync(':memory:')
  const store = createJourneyStore(db,catalog)
  store(member,[batches[0]])
  store({...member,tenant:'team-b'},[batches[0]])
  assert.throws(()=>store(member,[batches[1],{...batches[0],screen:'item'}]))
  assert.equal(db.prepare('SELECT count(*) AS n FROM journey_events').get().n,2)
  db.close()
})
test('a newly inserted menu reports intent separately from the app result',async()=>{
  const {page,tracker,batches}=fixture()
  const click = new Event('click')
  page.closest = () => ({dataset:{journeyAction:'menu'}})
  page.dispatchEvent(click)
  tracker.view('list')
  tracker.action('filter','failure')
  await tracker.stop()
  assert.deepEqual(batches.filter(e=>e.kind==='action').map(e=>[e.screen,e.action,e.outcome]),
    [['home','menu','intent'],['list','filter','failure']])
})

import {journeyEndpoint} from './journey-store.mjs'
import {Readable} from 'node:stream'
test('HTTP adapter accepts only a server-resolved member',async()=>{
  const db = new DatabaseSync(':memory:')
  const {tracker,batches}=fixture()
  await tracker.stop()
  async function request(identity,body) {
    const req = Readable.from([Buffer.from(JSON.stringify(body))])
    req.method='POST'
    req.headers={'content-type':'application/json'}
    const handler=journeyEndpoint(db,catalog,()=>identity)
    let status
    await handler(req,{writeHead(code){status=code},end(){}})
    return status
  }
  assert.equal(await request(null,batches),401)
  assert.equal(await request(member,[{...batches[0],tenant:'forged'}]),400)
  assert.equal(await request(member,batches),204)
  assert.equal(await request(member,batches),204)
  assert.equal(db.prepare('SELECT count(*) AS n FROM journey_events').get().n,2)
  db.close()
})
