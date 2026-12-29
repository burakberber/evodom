# EvoDOM · Storefront UX experiments by BBEST

[![Enterprise | Contact BBEST](https://img.shields.io/badge/Enterprise-Contact%20BBEST-175adb)](https://bbestagency.com/)

[MIT licensed](LICENSE) · Copyright © 2026 Burak Berber

**Ten people left your store without buying. What would you change?**

[Run the interactive demo](https://burakberber.github.io/evodom/) · [Site integration](integration.html) · [Decision rules](policy.mjs) · [Python analysis](report.py)

In the demo, choose **Car rental** and press **Simulate a visit**. Select **Show original** to compare the two layouts. To test your own page, open **Try your own HTML or install EvoDOM**.

GitHub Pages runs the browser experiments. For shared visit history and the independent Python report, follow [Learn across visits](#learn-across-visits).

## Data science and data engineering

[Compare experiment budgets](https://burakberber.github.io/ab-testing.html) or [try the SQL denominator example](https://burakberber.github.io/conversion-sql.html). The pipeline exports SQLite events to Parquet for Athena SQL queries. A separate Python analysis uses the assignment list to keep visitors with no recorded events in the comparison.

## Plan UX experiments under a fixed budget

[Open the experiment planner](https://burakberber.github.io/evodom/#library) · [Review the tests](planner.test.mjs)

We added a budget-aware search to the library of 20 storefront tactics. Set an effort budget and weight five shopper needs. The planner tries different combinations, favors choices that worked in earlier rounds and keeps the strongest shortlist found. It counts each covered need only once. Use the list to decide what to test one change at a time.

With the example weights and five effort points, the shortlist covers **23 of 26 priority points**. Picking the highest immediate gain per point covers 22. The context changes the wording of the suggestions. The costs and weights are illustrative and can be inspected in [the planner](planner.mjs).

Across 60 synthetic cases (six priority profiles × ten budgets), the search improved coverage in 13 and tied in 47. An independent exact calculation confirmed the best coverage in all 60 cases. Run `node --test planner.test.mjs` to reproduce the comparison. This measures planning coverage only. The feature leaves visitor assignments, trial thresholds and live layouts untouched.

To suggest a test, [open an issue](https://github.com/burakberber/evodom/issues/new) with the context, budget and priorities. Please omit visitor data.

## An idea that started in 2010

Back in 2010, I was doing this by hand on a content management forum. I watched how people used the site, looked for places where they struggled, changed the interface and watched again.

I kept coming back to one question. How much of that loop could a website do for itself?

[BBEST](https://bbestagency.com/) developed EvoDOM to explore that question. A small JavaScript engine inspects a storefront, scores behavioral signals and previews one reversible change. Sometimes it leaves the page alone.

## Run the same ten exits four ways

Under **Storefront experiments**, choose a pattern and press **Replay 10 exits**. Compare the result with the original. The four built-in patterns are synthetic. Use **Record coffee clicks** to capture your own clicks. A visit can contain several signals.

| Pattern among ten exits | Rule strength | Preview |
| --- | ---: | --- |
| Eight visitors searched for shipping | 0.83 | Expand the existing delivery details |
| Seven never saw the cart button | 0.67 | Move the same button above the product photo |
| Nine tapped the photo repeatedly | 1.00 | Enable an interactive zoom control |
| No signal appears more than three times | 0.00 | Keep the original |

## How the decision works

The browser scans the demo storefront for a unique cart button, delivery disclosure and product figure using element types and English labels. Ambiguous targets are skipped. Each replay starts from the original markup.

A linear ramp gives each signal partial membership in the fuzzy set “frequent”. Membership rises from 0 to 1 between 30% and 90% of exits. The exit rate itself uses a 40% to 90% ramp. Each rule combines the two memberships with fuzzy AND (minimum).

For eight shipping searches in ten exits, the signal scores (0.80 − 0.30) / (0.90 − 0.30) = 0.83. The exit rate scores 1, so the rule fires at 0.83.

The preview requires ten exits, a leading strength of at least 0.60 and a lead of at least 0.15 over the runner-up. These are illustrative thresholds. Rule strength measures how closely a pattern fits a rule. It cannot predict conversion lift.

## When EvoDOM gets it wrong

A shopper may search for shipping because the fee is too high. Opening the delivery panel tests only whether the fee was hard to find. To evaluate that hypothesis, randomly assign eligible visitors to the original or expanded panel and compare completed orders per assigned visitor. Check purchase events against store records before interpreting a lift.

The hosted demo supports synthetic visits and local file imports. A live Hotjar connection and production rollout are future work.

## Run locally

Serve this directory with Python 3 and open http://localhost:8000.

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

Run the decision tests with Node.js 22 or later.

```sh
node --test engine.test.mjs
```

To try your own synthetic events, pass an array of session objects to `decide` in `engine.mjs`. Supply booleans for `purchased`, `delivery` (shipping search), `button` (cart button unseen) and `image` (repeated taps). Each row represents one visit.

## Import a click heatmap

Open **Import CSV or recording JSON** and choose **Try sample** or load [the example file](heatmap.csv). The browser reads the file locally and previews the leading change on the coffee shop. Reset returns to synthetic sessions.

For Hotjar or another provider, export one page, layout and device segment. Use a UTF-8 CSV or TSV under 2 MB, one element per row. Rename columns as needed. Use a CSS selector or element label in `selector` and whole click counts in `clicks`. The importer also recognizes CSS Selector, Element and Number of Clicks. Include all rows. For one cart target you can optionally supply `views` (visits where the button was visible) and `visits` (eligible visits). An element appearing in a screenshot does not establish exposure.

The importer groups selectors by English and Turkish keywords in [heatmap.mjs](heatmap.mjs). Unknown or conflicting selectors stay in the click total. A high share of gallery or delivery clicks suggests testing zoom or expanded delivery details. Moving the button requires measured non-exposure. Each rule uses the 30–90% ramp, at least ten observations in its own denominator, strength ≥ 0.60 and a lead ≥ 0.15. Clicks can come from the same visitor. These heuristics cannot infer purchase outcomes or individual journeys.

Only the demo changes. This version uses fixed rules and structured exports. Screenshot analysis, model training and direct changes to the source website are outside its scope. Run all tests with `node --test`.

## EvoDOM Recorder

Serve this directory and choose **Record coffee clicks**. Click the coffee bag ten times and choose **Stop and analyze**. The preview enables zoom. Choose **Save JSON**, reset the preview and reopen the file under **Import CSV or recording JSON**. Ten clicks can come from one person. This exercise tests the decision path and cannot establish conversion impact.

### Use on a test storefront

Copy `recorder.mjs`, `recording.mjs`, `heatmap.mjs`, `rrweb.mjs` and `rrweb-LICENSE.txt` into the same directory. Place these controls outside the product container. Replace the example selector with the area you want to measure. Use explicit opt-in and start after the page loads.

```html
<button type="button" id="start">Start recording</button>
<button type="button" id="stop" disabled>Stop and save</button>
<script type="module">
  import { startRecording } from './recorder.mjs'
  const start = document.querySelector('#start')
  const stop = document.querySelector('#stop')
  let finish
  start.onclick = () => {
    finish = startRecording(document.querySelector('.product'))
    start.disabled = true
    stop.disabled = false
  }
  stop.onclick = () => {
    const file = new Blob([JSON.stringify(finish())], {type:'application/json'})
    const link = document.createElement('a')
    link.href = URL.createObjectURL(file)
    link.download = 'evodom.json'
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 30000)
    start.disabled = false
    stop.disabled = true
  }
</script>
```

Use `data-evodom="image"`, `"delivery"` or `"button"` to label unusual markup. Mark excluded areas with `data-evodom-ignore`. The bundled [rrweb recorder](https://github.com/rrweb-io/rrweb) version 2.4.0 observes the document in memory with text and input masking. The export retains only up to 10,000 in-scope click categories and elapsed milliseconds. The session ends on navigation. This compact format supports analysis only.

Existing unpacked rrweb event arrays and objects with an `events` array also work up to 20 MB. EvoDOM reads full snapshots, incremental node updates and mouse clicks locally. It never renders imported HTML. Unresolved targets count as other. Packed recordings, video playback, touch-only events and cross-frame mapping are outside this version. Click data alone cannot measure cart visibility.

[rrweb MIT license](rrweb-LICENSE.txt)

## Interest before the click

Open the book experiment on desktop. Move the pointer on or within 64 CSS pixels of the cover for 1.5 seconds, traveling at least 80 pixels. A gap over 500 ms, scrolling or leaving the area restarts the calculation. The cover moves once and receives an outline. Reduced-motion preferences suppress the shake. Clicking first suppresses the cue. Reset trial starts over. Simulate a visit exercises the same scoring function with a generated path.

To reuse the detector, import `watchProximity` from `proximity.mjs` and call it with a DOM element and a callback receiving `elapsed`, `distance` and `trigger`. Call the returned function to detach it. Pointer samples stay in memory. Proximity is a hypothesis about interest. Compare click rates against a randomized group without the cue to measure its effect.

**Record screen** opens a browser picker. Choose this tab and stop when finished. The silent video is held locally for preview and download, with a five-minute recording limit. MP4 is preferred and WebM is used where needed. The selected surface is captured as displayed, including visible text. Screen recording is independent of the click JSON and the pointer experiment.

## Learn across visits

Run `node server.mjs` with Node.js 24 from this directory and open http://127.0.0.1:8862/. Select **Shared visits · local server**. A static host only supports the in-memory and simulated scenarios. The loopback server stores a SQLite file one directory above the project. Set EVODOM_DB to choose a separate database for another test.

Open Description on the compact car, select Rent and finish the visit. The next visit shows the updated counts. Switching items keeps the assignment for each item within the current visit. The measurement unit is a product visit. A second click cannot add another conversion. The controls simulate intent. They never process rentals or payments.

The local server stores per-item summaries for completed visits. These include pointer travel, active and near-button time, scroll and visibility flags, description opens, repeated price checks and CTA clicks. Gaps in delivery of page-exit beacons can bias the sample. The dashboard also includes separate synthetic examples, a comparison panel and a library of 20 proposed tactics across 10 contexts. The library illustrates hypotheses.

Four live policies can enter a randomized trial. Description opens and repeated price checks suggest expanding details when observed click rates are higher. Scrolling past an unseen action and hesitation near it suggest changing placement or adding context when rates are lower. The first qualifying rule in policy.mjs wins. Each side needs ten observations and a 15 percentage point difference. The trial assigns new visits to original or modified layouts. The first 100 completed observations per arm in assignment order are compared using a smoothed normal approximation and a minimum lift above five percentage points. A weak result retains the original. These demonstration thresholds need calibration for real traffic.

### Independent Python audit

Run `python3 report.py` from this directory or provide the SQLite path as an argument. Python reads completed visits without changing assignments. Wilson intervals describe individual rates. A Newcombe interval estimates the difference in percentage points after both arms reach 100 visits. This independent check can disagree with the live approximation near a threshold. Its output is advisory. Run `python3 -m unittest test_report` and `node --test` to check both implementations.

## Record one visit and preview a change

At the top of the page choose Car rental or Bookshop. Press **Start recording**, explore the offer and press **Stop and preview**. Hover for a second over a collapsed price or description, or pause for 0.8 seconds near the main action. The card explains the strongest matching rule. **Show original** switches back to the initial layout. **Exit preview** restores the interactive offer.

**Simulate a visit** runs one of four scripted sequences. The preview and its clicks are excluded from the shared trial. On the local server, stopping a real recording saves a per-item summary once. Finish the visit to load updated counts. The local hover cues drive immediate previews. The shared policy uses the aggregated signals described above. It keeps a separate decision for each product and tests layout changes before adopting them. A recorded click measures intent only.

## Bring your own storefront

Open **Try your own HTML or install EvoDOM**. Load [sample.html](sample.html) or a UTF-8 HTML file up to 1 MB. Start recording, add a dynamic offer, explore the cards and stop. Each recognized card gets its own result. Restore reverses the preview. The importer rebuilds a subset of semantic HTML with local styles. Links become buttons and external assets, scripts and form submissions are excluded. Uploaded markup stays in the browser. For an app that renders its products with JavaScript, use the integration below.

### Integrate with a live DOM

Serve adaptive.mjs, signals.mjs, preview.mjs and your integration page from the same origin. See [integration.html](integration.html) for start, stop and restore controls. An active observer rescans on relevant DOM changes, including replacement of a card or a CTA. Pass a stable catalog container that survives route changes. Stop and reinstall if your framework replaces that container.

```js
import { install } from './adaptive.mjs'
const lab = install(document.querySelector('#offers'), {site:'my-shop'})
// On the operator's Stop action
const results = lab.stop()
// On Restore
lab.restore()
```

Use article, section, li, .card, .product or .offer for a card. English and Turkish labels are matched heuristically. Use data-evodom-item="compact-42" on each product and data-evodom="cta" on the intended action. Mark price and description using data-evodom="price" or data-evodom="description" on native details elements. Use data-evodom-ignore on an excluded subtree. Multiple eligible actions in one card require one explicit target. Use distinct item IDs. Avoid personal identifiers. Shadow roots and frames require separate integrations.

Local analysis is the default. To test learning across visits, run node server.mjs and select Shared mode in the integration example. For your own deployment, supply same-origin POST /visit and /finish endpoints and set shared:true after opt-in. Only explicit site and item keys participate. Use letters, digits, hyphens and underscores (48 characters for site, 80 for item). Only numeric and boolean summaries plus an assignment identifier are submitted on stop. The initial assignment uses the item key. No HTML or cursor paths are submitted. The loopback demo server is intended for local testing. A public deployment needs tenant isolation and authenticated ingestion.

## Test dynamic content

Open **Try your own HTML or install EvoDOM** and select
**Load example**. Click **Add a dynamic offer** to see how
EvoDOM detects newly added content without a page refresh.

Before recording, check that a **Weekend pass** card appears and the
eligible offer count increases from 1 to 2. Select **Load example**
again to reset the preview to the original offer.

## License

EvoDOM is released under the [MIT License](LICENSE). The bundled rrweb recorder carries its own [MIT copyright and permission notice](rrweb-LICENSE.txt).

## SaaS navigation

[Collect member journeys](journeys.md) with named screens and actions, active time and application-confirmed outcomes. The optional authenticated adapter stores ordered events independently of the storefront experiments.

## Analytics connections

[Compare GA4, saved Looker reports and Looker Studio CSV exports](sources.md) with observed navigation depth and member reach. Run the read-only Python command alongside the journey database.

## Large-scale conversion analysis

[Export daily Parquet partitions, query S3 with Athena and evaluate a frozen family of randomized trials](cloud/README.md). The Python decision report uses unique assigned members, one-sided Fisher tests and Holm-adjusted p-values.

## EvoDOM Enterprise

Planning a rollout across multiple products or teams? Talk to BBEST about a tailored implementation.

- Customize decision rules for your conversion goals.
- Connect your analytics stack and build dashboards for your teams.
- Plan a private cloud or on-premises deployment with dedicated support.

[**Contact BBEST about EvoDOM Enterprise →**](https://bbestagency.com/)

EvoDOM remains available under the [MIT License](LICENSE).
