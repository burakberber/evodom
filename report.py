# SPDX-License-Identifier: MIT
"""Read-only, per-item CTA audit for the EvoDOM demo."""
import argparse
import json
import sqlite3
from collections import defaultdict
from math import hypot, sqrt
from pathlib import Path


def wilson(clicks, total):
    z = 1.959964
    rate = clicks / total
    scale = 1 + z*z / total
    center = (rate + z*z / (2*total)) / scale
    half = z * sqrt(rate*(1-rate)/total + z*z/(4*total*total)) / scale
    return max(0, center-half), min(1, center+half)


def describe(values):
    total = len(values)
    clicks = sum(values)
    return {
        'visits': total,
        'clicks': clicks,
        'ctr_pct': round(100*clicks/total, 2) if total else None,
        'wilson_95_pct': [round(100*x, 2) for x in wilson(clicks, total)] if total else None
    }


def compare(control, variant):
    control, variant = control[:100], variant[:100]
    report = {'control': describe(control), 'variant': describe(variant), 'decision': 'collect'}
    if min(len(control), len(variant)) < 100:
        return report
    a, b = sum(control)/100, sum(variant)/100
    a_low, a_high = wilson(sum(control), 100)
    b_low, b_high = wilson(sum(variant), 100)
    difference = b-a
    low = difference - hypot(b-b_low, a_high-a)
    high = difference + hypot(b_high-b, a-a_low)
    report.update(difference_pp=round(100*difference, 2),
                  newcombe_95_pp=[round(100*low, 2), round(100*high, 2)],
                  decision='candidate' if low > 0 and sum(variant)-sum(control) > 5 else 'retain')
    return report


def audit(path):
    groups = defaultdict(lambda: defaultdict(list))
    connection = sqlite3.connect(path.resolve().as_uri() + '?mode=ro', uri=True)
    try:
        for item, raw in connection.execute(
                'SELECT item, summary FROM visits WHERE summary IS NOT NULL ORDER BY rowid'):
            row = json.loads(raw)
            key = row['layout']
            if key == 'baseline':
                key = 'read' if row['read'] else 'unread'
            groups[item][key].append(row['clicked'])
    finally:
        connection.close()
    return {item: {'observed_opened': describe(rows['read']),
                   'observed_other': describe(rows['unread']),
                   'trial': compare(rows['control'], rows['expanded'])}
            for item, rows in groups.items()}


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('database', type=Path, nargs='?', default=Path('../evodom-visits.sqlite'))
    args = parser.parse_args()
    print(json.dumps(audit(args.database), indent=2))
