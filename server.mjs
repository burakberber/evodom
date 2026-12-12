import {createServer} from 'node:http'
import {DatabaseSync} from 'node:sqlite'
import {randomUUID} from 'node:crypto'
import {readFile} from 'node:fs/promises'
import {policy} from './policy.mjs'

const db = new DatabaseSync(process.env.EVODOM_DB || '../evodom-visits.sqlite')
db.exec('CREATE TABLE IF NOT EXISTS visits (id TEXT PRIMARY KEY, item TEXT, layout TEXT, summary TEXT, created INTEGER)')
const history = item => db.prepare('SELECT summary FROM visits WHERE item=? AND summary IS NOT NULL ORDER BY rowid').all(item).map(row=>JSON.parse(row.summary))
const types = {html:'text/html',css:'text/css',mjs:'text/javascript',csv:'text/csv'}
createServer(async (req,res) => {
  function send(status,data) {
    res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'})
    res.end(JSON.stringify(data))
  }
  try {
    const path = new URL(req.url,'http://localhost').pathname
    if (req.method === 'GET') {
      const file = path === '/' ? 'index.html' : path.slice(1)
      if (!/^[a-z-]+\.(html|css|mjs|csv)$/.test(file) || file === 'server.mjs') return send(404,{})
      const body = await readFile(new URL(file,import.meta.url))
      res.writeHead(200,{'Content-Type':types[file.split('.').pop()],'Cache-Control':'no-store'})
      return res.end(body)
    }
    if (req.method !== 'POST' || req.headers['sec-fetch-site'] === 'cross-site') return send(403,{})
    let raw = ''
    for await (const chunk of req) {
      raw += chunk
      if (raw.length > 4096) return send(413,{})
    }
    const data = JSON.parse(raw)
    if (path === '/visit' && typeof data.item === 'string' && /^(?:(?:cars|books)-[01]|site:[a-zA-Z0-9_-]{1,48}:[a-zA-Z0-9_-]{1,80})$/.test(data.item)) {
      db.prepare('DELETE FROM visits WHERE summary IS NULL AND created < ?').run(Date.now()-86400000)
      const report = policy(history(data.item))
      const id = randomUUID()
      let layout = report.phase
      if (layout === 'observe') layout = 'baseline'
      if (layout === 'trial') layout = Math.random() < .5 ? 'expanded' : 'control'
      db.prepare('INSERT INTO visits VALUES(?,?,?,NULL,?)').run(id,data.item,layout,Date.now())
      return send(200,{id,layout,report})
    }
    if (path === '/finish') {
      const visit = db.prepare('SELECT * FROM visits WHERE id=?').get(data.id)
      if (!visit) return send(404,{})
      const row = {layout:visit.layout}
      for (const key of ['read','clicked','scrolled','seen','approached']) row[key] = data[key] === true
      for (const key of ['priceChecks','travel','activeMs','hoverMs']) {
        row[key] = Number.isFinite(data[key]) ? Math.max(0,Math.round(data[key])) : 0
      }
      if (row.layout === 'baseline' && policy(history(visit.item)).chosen) row.layout = 'late'
      db.prepare('UPDATE visits SET summary=? WHERE id=? AND summary IS NULL').run(JSON.stringify(row),data.id)
      return send(200,{saved:true})
    }
    send(404,{})
  } catch {send(400,{error:'Invalid request'})}
}).listen(8862,'127.0.0.1')
