const fields = ['v','journey','seq','at','kind','screen','action','outcome','activeMs']
const validKey = value => typeof value === 'string' && /^[A-Za-z0-9_-]{1,100}$/.test(value)

export function createJourneyStore(db,catalog) {
  db.exec(`CREATE TABLE IF NOT EXISTS journey_events (
    tenant TEXT NOT NULL, member TEXT NOT NULL, role TEXT NOT NULL, session TEXT NOT NULL,
    journey TEXT NOT NULL, seq INTEGER NOT NULL, payload TEXT NOT NULL,
    received INTEGER NOT NULL, PRIMARY KEY(tenant,member,journey,seq)
  )`)
  db.exec("CREATE INDEX IF NOT EXISTS journey_day ON journey_events(tenant, json_extract(payload,'$.at'))")
  const insert = db.prepare('INSERT INTO journey_events VALUES(?,?,?,?,?,?,?,?) ON CONFLICT DO NOTHING')
  const existing = db.prepare('SELECT payload FROM journey_events WHERE tenant=? AND member=? AND journey=? AND seq=?')
  function validate(row) {
    if (!row || Object.keys(row).length !== fields.length || fields.some(key=>!Object.hasOwn(row,key)) ||
        row.v !== 1 || !validKey(row.journey) || !/^[a-f0-9-]{36}$/.test(row.journey) ||
        !Number.isSafeInteger(row.seq) || row.seq < 1 || !Number.isSafeInteger(row.at) || row.at < 0 ||
        !Number.isSafeInteger(row.activeMs) || row.activeMs < 0 || !catalog.screens.includes(row.screen)) return false
    if (row.kind === 'action') return catalog.actions.includes(row.action) &&
      ['intent','success','failure','cancel'].includes(row.outcome)
    return ['view','leave','checkpoint','end'].includes(row.kind) && row.action === null && row.outcome === null
  }
  return function ingest(identity,batch) {
    if (!identity || ![identity.tenant,identity.member,identity.role,identity.session].every(validKey)) throw new Error('Authenticated member required')
    if (!Array.isArray(batch) || !batch.length || batch.length > 32 || !batch.every(validate)) {
      throw new Error('Invalid journey batch')
    }
    db.exec('BEGIN IMMEDIATE')
    try {
      for (const event of batch) {
        const {tenant,member,role,session} = identity
        const payload = JSON.stringify(event,fields)
        const result = insert.run(tenant,member,role,session,event.journey,event.seq,payload,Date.now())
        if (!result.changes && existing.get(tenant,member,event.journey,event.seq).payload !== payload) {
          throw new Error('Conflicting event sequence')
        }
      }
      db.exec('COMMIT')
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }
  }
}

export function journeyEndpoint(db,catalog,resolveMember) {
  const ingest = createJourneyStore(db,catalog)
  return async function handle(request,response) {
    function end(status) {
      response.writeHead(status,{'Cache-Control':'no-store'})
      response.end()
    }
    if (request.method !== 'POST') return end(405)
    if (request.headers['sec-fetch-site'] === 'cross-site') return end(403)
    if (request.headers['content-type']?.split(';')[0] !== 'application/json') return end(415)
    try {
      const identity = await resolveMember(request)
      if (!identity) return end(401)
      const chunks = []
      let size = 0
      for await (const chunk of request) {
        size += chunk.length
        if (size > 32768) return end(413)
        chunks.push(chunk)
      }
      ingest(identity, JSON.parse(Buffer.concat(chunks).toString()))
      end(204)
    } catch (error) {
      if (error instanceof SyntaxError || error.message === 'Invalid journey batch') return end(400)
      if (error.message === 'Conflicting event sequence') return end(409)
      end(500)
    }
  }
}
