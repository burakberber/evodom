# Connect analytics reports to member journeys

The Python 3.9+ command reads an EvoDOM journey database and compares external page views by named screen. No third-party packages are required. Run it on the operator's machine. Keep credentials, exports, the database and your private configuration outside the web root.

1. Copy [sources.example.json](sources.example.json) to the parent directory. Remove sources you do not use and edit the database and CSV paths relative to the copied configuration.
2. Set tenant, inclusive dates and the reporting time zone. Use the GA4 property's time zone. Match the same workspace, period and signed-in population in the saved Look or exported chart. The command cannot verify filters on prebuilt reports.
3. Map exact external path values to the screen keys defined by the [member journey collector](journeys.md). Each source can override mapping. Use a single page-view metric with no subtotals or duplicated segments.
4. Run the command from this directory.

```sh
python3 sources.py ../sources.json
```

### Google Analytics 4

Enable the Analytics Data API and supply a short-lived read-only OAuth access token in GA4_ACCESS_TOKEN. The account needs read access to the numeric property. The [runReport](https://developers.google.com/analytics/devguides/reporting/data/v1/rest/v1beta/properties/runReport) request groups screenPageViews by pagePath. Supply a registered workspace dimension matching the tenant key. For an isolated property remove tenant_dimension and set dedicated_property to true. Reports with thresholding or grouped-row data loss are rejected.

### Looker

Supply LOOKER_ACCESS_TOKEN for your trusted HTTPS Looker origin. The [saved Look](https://docs.cloud.google.com/looker/docs/reference/looker-api/latest/methods/Look/run_look) must return plain table rows with the configured field names. Pre-filter the Look and check its row limit. The command reads its saved result without changing filters.

### Looker Studio

[Export the chart as CSV](https://docs.cloud.google.com/data-studio/export-data-from-a-chart) with raw whole counts and a page-path column. Select UTF-8 and match column names exactly. Set delimiter to a semicolon for regional exports if necessary. For automated refresh of a GA4-backed chart, query GA4 directly.

### Reading results

Each source keeps its own view count. A missing external value is null. Unmapped rows are counted and excluded. Member views, distinct members and median steps come only from the local tenant's journey events. Steps count previous screen transitions from the document entry, including repeated routes. Journeys with sequence gaps stop contributing depth samples at the gap. A high view count and a long path can identify a screen worth investigating. Neither establishes that navigation is wasteful. Report totals never train the CTA experiment directly.
