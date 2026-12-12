# Member journey collection

Install the collector after sign-in. Supply a small vocabulary of stable route and action names. Keep IDs, query strings, form values and search terms out of that vocabulary. A new action or route needs a catalog entry. The path length and order are unrestricted.

## Browser

```js
import { startJourney, sendJourney } from './journey.mjs'

const catalog = {
  screens: ['home', 'reports', 'sales'],
  actions: ['menu.reports', 'search.result', 'shortcut.sales', 'export']
}
const journey = startJourney({catalog, screen: 'home', send: sendJourney})
```

Add `data-journey-action="menu.reports"` to a menu item. Delegated clicks record intent, including controls added later. Call `journey.view(routeName)` after each committed router transition, including back, forward and revisits. Call `journey.action('export', 'success')` after the application confirms completion. Other outcomes are intent, failure and cancel. A click alone cannot establish completion.

Await `journey.stop()` before logout or a workspace change, while the old session is still authenticated. Start a fresh collector for the next identity. A failed stop can be retried with flush() under the same identity. The in-memory queue flushes every five seconds, in batches of 32, and on page exit. Delivery after a tab closes is best effort. Pending events are lost on process termination.

## Node 24 server

Mount the adapter on the raw request before JSON body parsing. Use your own authenticated session resolver and same-origin request protections. An unauthenticated request must resolve to null.

```js
import {DatabaseSync} from 'node:sqlite'
import {journeyEndpoint} from './journey-store.mjs'

const receive = journeyEndpoint(new DatabaseSync('../journeys.sqlite'), catalog, async request => {
  const member = await getVerifiedMember(request)
  if (!member) return null
  return {
    tenant: member.workspaceAnalyticsKey,
    member: member.analyticsKey,
    session: member.analyticsSessionKey,
    role: member.roleCode
  }
})
// Inside the application's request handler
if (request.url === '/evodom/events') return receive(request, response)
```

Use opaque analytics keys of 1–100 letters, digits, underscores or hyphens. Never use session cookies or bearer tokens as analytics keys. Keep read access scoped to the tenant. The demo storefront server has no login system and therefore does not mount this endpoint.

## Reconstructing a path

Order by seq within tenant, member and journey. A journey is a single document instance. Different tabs get different journey IDs. The server session key groups documents across reloads. Keep parallel tabs separate. Use view events for screen sequences and action events for task outcomes. Sequence gaps mean missing observations. Preserve repeated screens and loops.

Each event stores a schema version, client timestamp, screen, sequence, kind, optional action and outcome, and activeMs since the preceding event. Sum the increments across checkpoints. Hidden time and idle time beyond 30 seconds are excluded. Active time is an estimate. Pointer, scroll and keyboard activity reset the idle timer without recording coordinates, keys or text. SQLite adds receipt time and the authenticated context. Duplicate deliveries with identical payloads are idempotent. Conflicting sequence entries reject the batch.

Run `node --test journey.test.mjs` for a long looping path, idle time, retry, role and tenant boundaries, dynamic menu actions and HTTP ingestion.
