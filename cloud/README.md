# EvoDOM batch analysis

Use journey data to discover promising screen changes. Confirm them on an independent randomized cohort. This optional CLI evaluates a frozen family once. It outputs review candidates. The interactive storefront retains its illustrative click rules. Keep the demo server separate from production rollout.

## Daily partitions

Use Python 3.9+ in a virtual environment. Run from cloud/. Supply a private path outside any web root.

```sh
python3 -m pip install -r requirements.txt
python3 -m unittest discover
python3 lake.py /private/journeys.sqlite /private/lake acme 2026-11-01
python3 lake.py /private/journeys.sqlite /private/lake acme 2026-11-01 --bucket YOUR-BUCKET
```

The source is the authenticated [journey store](../journey-store.mjs). Each command processes one tenant and UTC event day, including empty days. The exporter streams rows in chunks, stages an NDJSON file, writes Zstandard Parquet and replaces the local partition atomically. Allow temporary disk space. One writer should own each tenant/day. Rerun affected partitions after late arrivals, then freeze the input snapshot. Use a separate prefix or bucket per environment. The optional S3 upload replaces the same key on rerun. Enable versioning if you need to reproduce previous exports. Use an existing private S3 bucket supporting SSE-S3 and the standard boto3 credential chain, preferably an IAM role scoped to the required prefix. No keys belong in the repository.

Substitute the bucket in both locations of [athena.sql](athena.sql). Run the DDL and example query separately in an existing Athena database and workgroup. Partition projection requires an explicit tenant filter. Restrict read access independently with AWS permissions. A SQL filter alone does not provide isolation. Athena handles exploratory queries across S3 partitions. The local decision CLI reads the corresponding local snapshot. SQLite remains a single-host source. At higher ingestion rates use a durable event stream and a partition writer that preserves this schema. This package does not provision infrastructure.

## Confirmatory comparison

1. Before randomization freeze the [plan](plan.example.json), UTC window, hypotheses, primary outcome, minimum meaningful lift and sample size. Size each arm for baseline rate, detectable effect, power and the planned comparisons. The example numbers are illustrative.
2. Assign members randomly before the window, once per experiment. Supply the complete denominator from the assignment service as UTF-8 CSV with columns `tenant,experiment,unit_id,arm`. Unit IDs must match the pseudonymous member keys in the journey store. Use control or variant. Include members with zero events. Account-randomized experiments require independent account-level units throughout.
3. Use trusted success events from a verified outcome pipeline. Validate allocation, event coverage, stable IDs, bot exclusions, and delayed conversions before declaring the snapshot final. The CLI cannot verify randomization, authenticity of app callbacks, or completeness of upstream events. Missing outcomes count as zero.
4. After the exclusive end date, use all planned comparisons and a frozen dataset. Do not re-test on every dashboard refresh, change outcomes, or extend the window until significant.

```sh
python3 decide.py plan.example.json /private/assignments.csv /private/lake --finalized
```

One member contributes at most one success per target. Results show [successes, assigned] per arm. A one-sided Fisher exact test checks for higher conversion. Holm adjustment controls the family-wise Type I error rate for the predeclared family under valid individual tests. The additional observed lift threshold is a business filter. It cannot establish a lower confidence bound on the true effect. Missing days and duplicate assignment rows block evaluation. An undersized arm holds the entire family. Repeated waves of new families require a further error budget. The CLI does not enforce a global alpha budget or automatically modify a site.

References: [Holm adjustment](https://stat.ethz.ch/R-manual/R-devel/library/stats/html/p.adjust.html), [Athena projection](https://docs.aws.amazon.com/athena/latest/ug/partition-projection-supported-types.html).
