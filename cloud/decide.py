# SPDX-License-Identifier: MIT
"""Evaluate a fixed family of randomized conversion tests after data closure."""
import argparse
import json
from datetime import date, timedelta, datetime, timezone
from pathlib import Path

import duckdb
from scipy.stats import fisher_exact

from lake import partition, midnight


def holm(values):
    result = [None]*len(values)
    previous = 0
    for rank, index in enumerate(sorted(range(len(values)), key=values.__getitem__)):
        previous = max(previous, min(1, values[index]*(len(values)-rank)))
        result[index] = previous
    return result


def aggregate(plan, assignments, root):
    tenant = plan['tenant']
    first = date.fromisoformat(plan['start'])
    end = date.fromisoformat(plan['end_exclusive'])
    if end <= first or datetime.now(timezone.utc).date() < end:
        raise ValueError('The fixed UTC observation window must be complete.')
    paths = [str(root/partition(tenant,(first+timedelta(days=i)).isoformat()))
             for i in range((end-first).days)]
    if not all(Path(path).is_file() for path in paths):
        raise ValueError('Missing daily partitions. Export empty days too.')
    with duckdb.connect() as db:
        db.execute("SET memory_limit='512MB'")
        db.execute("""CREATE TEMP TABLE cohort AS SELECT experiment,unit_id,arm
                      FROM read_csv(?,header=true,all_varchar=true) WHERE tenant=?""",
                   [str(assignments),tenant])
        db.execute('CREATE TEMP TABLE planned(experiment VARCHAR, target VARCHAR)')
        db.executemany('INSERT INTO planned VALUES (?,?)',
                       [(name,test['action']) for name,test in plan['tests'].items()])
        invalid = db.execute("""SELECT 1 FROM cohort JOIN planned USING(experiment)
                   GROUP BY experiment,unit_id HAVING count(*)<>1 OR unit_id IS NULL
                   OR count(*) FILTER(WHERE arm IN ('control','variant'))<>1 LIMIT 1""").fetchone()
        if invalid:
            raise ValueError('Each experiment needs one valid arm per member.')
        rows = db.execute("""WITH converted AS (
                     SELECT DISTINCT unit_id, action FROM read_parquet(?,hive_partitioning=false)
                     WHERE event_ms>=? AND event_ms<? AND kind='action' AND outcome='success'
                     AND action IN (SELECT target FROM planned))
                   SELECT experiment,arm,count(converted.unit_id),count(*)
                   FROM cohort JOIN planned USING(experiment)
                   LEFT JOIN converted ON cohort.unit_id=converted.unit_id AND planned.target=converted.action
                   GROUP BY experiment,arm""",
                  [paths,midnight(plan['start']),midnight(plan['end_exclusive'])]).fetchall()
    result = {}
    for name,arm,successes,total in rows:
        result.setdefault(name,{})[arm] = (successes,total)
    return result


def decide(plan,counts):
    alpha = plan.get('alpha',.05)
    if not 0 < alpha < 1 or not plan['tests']:
        raise ValueError('Invalid family or alpha.')
    results = {}
    for name,test in plan['tests'].items():
        groups = counts.get(name,{})
        x,n = groups.get('control',(0,0))
        y,m = groups.get('variant',(0,0))
        if test['min_per_arm'] < 1 or not 0 <= test['min_lift_pp'] <= 100:
            raise ValueError('Invalid sample size or lift threshold.')
        if min(n,m) < test['min_per_arm']:
            return {'status':'incomplete','reason':'Insufficient sample for the full family.'}
        p = fisher_exact([[y,m-y],[x,n-x]],alternative='greater').pvalue
        results[name] = dict(control=[x,n],variant=[y,m],lift_pp=100*(y*n-x*m)/(n*m),p=float(p))
    adjusted = holm([r['p'] for r in results.values()])
    for (name,result), p in zip(results.items(),adjusted):
        result['holm_p'] = p
        result['candidate'] = p <= alpha and result['lift_pp'] >= plan['tests'][name]['min_lift_pp']
    return {'status':'evaluated','family_alpha':alpha,'tests':results}


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('plan',type=Path)
    parser.add_argument('assignments',type=Path)
    parser.add_argument('root',type=Path)
    parser.add_argument('--finalized',action='store_true',required=True,
                        help='Confirm frozen assignments and complete outcome delivery.')
    args = parser.parse_args()
    plan = json.loads(args.plan.read_text())
    result = decide(plan,aggregate(plan,args.assignments,args.root))
    print(json.dumps(result,indent=2))
