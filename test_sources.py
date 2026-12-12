import json
import sqlite3
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from sources import compare, ga4, looker, aggregate


class Sources(unittest.TestCase):
    def test_ga4_pages_and_filter(self):
        def response(path):
            return {'rowCount': 2, 'rows': [{'dimensionValues': [{'value': path}],
                                             'metricValues': [{'value': '7'}]}]}
        with patch('sources.request_json', side_effect=[response('/a'), response('/b')]) as request:
            data = list(ga4({'property': '123', 'tenant_dimension': 'customEvent:workspace'},
                            '2026-01-01', '2026-01-02', 'acme'))
        self.assertEqual(data, [('/a', '7'), ('/b', '7')])
        payload = request.call_args.args[2]
        self.assertEqual(payload['offset'], '1')
        self.assertEqual(payload['dimensionFilter']['filter']['stringFilter']['value'], 'acme')

    def test_saved_look(self):
        config = {'base': 'https://example.looker.com', 'look': 14,
                  'screen': 'events.route', 'views': 'events.views'}
        with patch('sources.request_json', return_value=[{'events.route': '/a', 'events.views': 12}]) as request:
            self.assertEqual(list(looker(config)), [('/a', 12)])
            self.assertIn('/api/4.0/looks/14/run/json', request.call_args.args[0])
        with self.assertRaises(ValueError):
            list(looker(dict(config, base='http://example.com')))

    def test_unknown_paths_and_counts(self):
        self.assertEqual(aggregate([('/a', 2), ('/a', '3'), ('/other', 9)], {'/a':'home'}),
                         ({'home':5}, 1))
        with self.assertRaises(ValueError):
            aggregate([('/a', '-2')], {'/a':'home'})

    def test_compare_only_matching_tenant_and_period(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            db = sqlite3.connect(root / 'events.db')
            db.execute('CREATE TABLE journey_events(tenant, member, journey, seq, payload)')
            for tenant, time in [('acme', 1767225600000), ('other', 1767225600000), ('acme', 0)]:
                for i, screen in enumerate(['home','list','home','sales']):
                    event = {'kind':'view','screen':screen,'at':time}
                    db.execute('INSERT INTO journey_events VALUES(?,?,?,?,?)',
                               (tenant, 'anon', str(time), i+1, json.dumps(event)))
            db.commit()
            db.close()
            (root/'chart.csv').write_text('Path,Views\n/report,10\n')
            source = {'type':'csv','file':'chart.csv','screen':'Path','views':'Views'}
            config = {'tenant':'acme','start':'2026-01-01','end':'2026-01-01','timezone':'UTC',
                      'database':'events.db','mapping':{'/report':'sales'},'sources':{'chart':source,'copy':source}}
            result = compare(config,root)
            sales = result['screens']['sales']
            self.assertEqual(sales['external_views'], {'chart':10,'copy':10})
            self.assertEqual(sales['member_views'], 1)
            self.assertEqual(sales['median_steps'], 3)
            self.assertEqual(result['screens']['home']['member_views'], 2)
