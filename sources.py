# SPDX-License-Identifier: MIT
"""Compare external page views with authenticated EvoDOM journeys."""
import argparse
import csv
import json
import os
import re
import sqlite3
import statistics
from collections import Counter, defaultdict
from datetime import date, datetime, time, timedelta
from pathlib import Path
from urllib.parse import urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def request_json(url, provider, payload=None):
    key = provider + '_ACCESS_TOKEN'
    token = os.environ.get(key)
    if not token:
        raise ValueError('Set ' + key + ' in the local environment.')
    scheme = 'Bearer' if provider == 'GA4' else 'token'
    body = json.dumps(payload).encode() if payload is not None else None
    request = Request(url, data=body, headers={'Authorization': scheme + ' ' + token,
                                              'Content-Type': 'application/json'})
    with build_opener(NoRedirect()).open(request, timeout=30) as response:
        return json.load(response)


def ga4(source, start, end, tenant):
    prop = str(source['property'])
    if not re.fullmatch('[0-9]+', prop):
        raise ValueError('Expected a numeric GA4 property ID.')
    url = 'https://analyticsdata.googleapis.com/v1beta/properties/' + prop + ':runReport'
    query = {'dateRanges': [{'startDate': start, 'endDate': end}],
             'dimensions': [{'name': 'pagePath'}], 'metrics': [{'name': 'screenPageViews'}],
             'orderBys': [{'dimension': {'dimensionName': 'pagePath'}}], 'limit': '10000'}
    if source.get('tenant_dimension'):
        query['dimensionFilter'] = {'filter': {
            'fieldName': source['tenant_dimension'],
            'stringFilter': {'matchType': 'EXACT', 'value': tenant, 'caseSensitive': True}}}
    elif not source.get('dedicated_property') is True:
        raise ValueError('Specify a tenant_dimension or confirm dedicated_property.')
    offset = 0
    while True:
        page = request_json(url, 'GA4', dict(query, offset=str(offset)))
        metadata = page.get('metadata', {})
        if metadata.get('subjectToThresholding') or metadata.get('dataLossFromOtherRow'):
            raise ValueError('The GA4 report may omit rows. Refine the reporting period.')
        rows = page.get('rows', [])
        for row in rows:
            yield row['dimensionValues'][0]['value'], row['metricValues'][0]['value']
        offset += len(rows)
        if offset >= int(page.get('rowCount', offset)):
            return
        if not rows:
            raise ValueError('Incomplete GA4 response.')


def looker(source):
    base = source['base'].rstrip('/')
    parts = urlsplit(base)
    if (parts.scheme != 'https' or not parts.hostname or parts.username is not None
            or parts.path or parts.query or parts.fragment or not str(source['look']).isdigit()):
        raise ValueError('Expected an HTTPS Looker API origin and numeric saved Look ID.')
    url = base + '/api/4.0/looks/' + str(source['look']) + '/run/json?apply_formatting=false'
    rows = request_json(url, 'LOOKER')
    if not isinstance(rows, list):
        raise ValueError('Expected a tabular saved Look.')
    for row in rows:
        yield row[source['screen']], row[source['views']]


def aggregate(rows, mapping):
    counts = Counter()
    unmatched = 0
    for path, value in rows:
        if not isinstance(path, str) or not re.fullmatch('[0-9]+', str(value).strip()):
            raise ValueError('Expected a screen label and a whole view count.')
        screen = mapping.get(path)
        if screen:
            counts[screen] += int(value)
        else:
            unmatched += 1
    return dict(counts), unmatched


def local_metrics(path, tenant, start, end):
    views = Counter()
    members = defaultdict(set)
    depths = defaultdict(list)
    db = sqlite3.connect(path.resolve().as_uri() + '?mode=ro', uri=True)
    try:
        rows = db.execute('''SELECT member, journey, seq, payload FROM journey_events
                             WHERE tenant=? AND json_extract(payload,'$.at') >= ?
                             AND json_extract(payload,'$.at') < ? ORDER BY member,journey,seq''',
                          (tenant, start, end))
        previous = None
        for member, journey, seq, payload in rows:
            if previous != (member, journey):
                previous = (member, journey)
                expected, steps, complete = 1, 0, True
            complete = complete and seq == expected
            expected = seq+1
            event = json.loads(payload)
            if event['kind'] != 'view':
                continue
            screen = event['screen']
            views[screen] += 1
            members[screen].add(member)
            if complete:
                depths[screen].append(steps)
            steps += 1
    finally:
        db.close()
    return {screen: {'member_views': count, 'distinct_members': len(members[screen]),
                     'depth_samples': len(depths[screen]),
                     'median_steps': statistics.median(depths[screen]) if depths[screen] else None}
            for screen, count in views.items()}


def compare(config, root):
    start = date.fromisoformat(config['start'])
    end = date.fromisoformat(config['end'])
    if end < start or not config['sources']:
        raise ValueError('Check the date range and supply at least one source.')
    zone = ZoneInfo(config['timezone'])

    def midnight(day):
        return int(datetime.combine(day, time.min, zone).timestamp()*1000)

    tenant = config['tenant']
    local = local_metrics(root/config['database'], tenant, midnight(start), midnight(end+timedelta(days=1)))
    sources, unmapped = {}, {}
    for name, source in config['sources'].items():
        mapping = source.get('mapping', config.get('mapping'))
        if not mapping:
            raise ValueError('Supply an exact mapping for ' + name)
        kind = source['type']
        if kind == 'ga4':
            data = ga4(source, config['start'], config['end'], tenant)
        elif kind == 'looker':
            data = looker(source)
        elif kind == 'csv':
            with (root/source['file']).open(encoding='utf-8-sig', newline='') as file:
                reader = csv.DictReader(file, delimiter=source.get('delimiter', ','))
                if not {source['screen'],source['views']}.issubset(reader.fieldnames or []):
                    raise ValueError('Check CSV headings for ' + name)
                rows = ((row[source['screen']], row[source['views']]) for row in reader)
                sources[name], unmapped[name] = aggregate(rows, mapping)
            continue
        else:
            raise ValueError('Unknown source type.')
        sources[name], unmapped[name] = aggregate(data, mapping)
    screens = {}
    for screen in sorted(set(local).union(*sources.values())):
        metrics = local.get(screen, {'member_views':0, 'distinct_members':0, 'depth_samples':0, 'median_steps':None})
        metrics['external_views'] = {name: counts.get(screen) for name, counts in sources.items()}
        screens[screen] = metrics
    return {'tenant':tenant, 'start':config['start'], 'end':config['end'], 'timezone':config['timezone'],
            'unmapped_rows':unmapped, 'screens':screens}


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('config', type=Path)
    args = parser.parse_args()
    try:
        report = compare(json.loads(args.config.read_text(encoding='utf-8')),args.config.parent)
        print(json.dumps(report, ensure_ascii=False, indent=2))
    except (KeyError, ValueError, OSError, sqlite3.Error, ZoneInfoNotFoundError, IndexError, TypeError) as error:
        parser.exit(2, 'Report failed. Check credentials, source fields and dates. ' + str(error) + '\n')
