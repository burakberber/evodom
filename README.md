# BBEST presents EvoDOM

**Ten people left your store without buying. What would you change?**

[Run the interactive demo](https://burakberber.github.io/evodom/) · [Read the rules](engine.mjs) · [Explore the tests](engine.test.mjs)

## An idea that started in 2010

Back in 2010, I was doing this by hand on a content management forum. I watched how people used the site, looked for places where they struggled, changed the interface and watched again.

I kept coming back to one question. How much of that loop could a website do for itself?

[BBEST](https://bbestagency.com/) developed EvoDOM to explore that question. A small JavaScript engine inspects a storefront, scores behavioral signals and previews one reversible change. Sometimes it leaves the page alone.

## Run the same ten exits four ways

Choose a pattern and press **Replay 10 exits**. Compare the result with the original. All sessions are synthetic. A visit can contain several signals.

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

The demo runs locally in the browser. It reads generated session summaries and changes only the example store. Live Hotjar ingestion, recording-to-DOM alignment, traffic allocation and production rollout are future work.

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
