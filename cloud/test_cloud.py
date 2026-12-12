import json
import sqlite3
import tempfile
import unittest
from pathlib import Path

import duckdb

from lake import export_day
from decide import decide, holm, aggregate

class Cloud(unittest.TestCase):
    def test_retry_and_tenant_isolation(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            path = root/'events.db'
            db = sqlite3.connect(path)
            db.execute('CREATE TABLE journey_events(tenant,member,role,session,journey,seq,payload,received)')
            for tenant in ['acme','other']:
                for i in range(4):
                    event = dict(at=1000,kind='action',screen='sales',action='export',outcome='success',activeMs=12)
                    db.execute('INSERT INTO journey_events VALUES(?,?,?,?,?,?,?,?)',
                               (tenant,'m1','editor','s','j',i+1,json.dumps(event),2000))
            db.commit()
            db.close()
            for _ in range(2):
                output = export_day(path,root,'acme','1970-01-01',batch=2)
            self.assertEqual(len(list(root.rglob('*.parquet'))),1)
            self.assertEqual(duckdb.read_parquet(str(output)).count('*').fetchone()[0],4)
            assignments = root/'assigned.csv'
            assignments.write_text('tenant,experiment,unit_id,arm\nacme,trial,m1,variant\nacme,trial,m2,control\n')
            plan = {'tenant':'acme','start':'1970-01-01','end_exclusive':'1970-01-02',
                    'tests':{'trial':{'action':'export','min_per_arm':1,'min_lift_pp':0}}}
            counts = aggregate(plan,assignments,root)
            self.assertEqual(counts['trial'],{'variant':(1,1),'control':(0,1)})
            with assignments.open('a') as f:
                f.write('acme,trial,m1,control\n')
            with self.assertRaises(ValueError):
                aggregate(plan,assignments,root)

    def test_adjustment(self):
        self.assertEqual(holm([.03,.001,.04]),[.06,.003,.06])
        self.assertEqual(holm([.04,.04]),[.08,.08])

    def test_incomplete_family_and_small_lifts(self):
        plan = {'tests':{k:{'min_per_arm':100,'min_lift_pp':2} for k in ['a','b']}}
        counts = {'a':{'control':(1000,10000),'variant':(3000,10000)}}
        self.assertEqual(decide(plan,counts)['status'],'incomplete')
        counts['b'] = {'control':(1000,10000),'variant':(1010,10000)}
        result = decide(plan,counts)
        self.assertTrue(result['tests']['a']['candidate'])
        self.assertFalse(result['tests']['b']['candidate'])

    def test_incomplete_days_fail_closed(self):
        with tempfile.TemporaryDirectory() as folder:
            plan = {'tenant':'acme','start':'1970-01-01','end_exclusive':'1970-01-03'}
            with self.assertRaisesRegex(ValueError,'Missing daily'):
                aggregate(plan,Path('unavailable.csv'),Path(folder))

    def test_single_significant_result_fails_family_correction(self):
        plan = {'tests':{name:{'min_per_arm':100,'min_lift_pp':0} for name in ['a','b','c']}}
        groups = {'control':(20,100),'variant':(32,100)}
        tests = decide(plan,dict.fromkeys(plan['tests'],groups))['tests']
        self.assertLess(tests['a']['p'],.05)
        self.assertFalse(tests['a']['candidate'])

    def test_s3_path_and_encryption(self):
        from lake import upload
        from unittest.mock import Mock
        client = Mock()
        upload(client,'example',Path('root'),'tenant-1','2026-01-01')
        call = client.upload_file.call_args
        self.assertEqual(call.args[2],'events/tenant=tenant-1/day=2026-01-01/events.parquet')
        self.assertEqual(call.kwargs['ExtraArgs']['ServerSideEncryption'],'AES256')
