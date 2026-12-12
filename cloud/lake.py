# SPDX-License-Identifier: MIT
"""Export an event-time UTC partition to local Parquet and optionally S3."""
import argparse
import json
import re
import sqlite3
from datetime import date, datetime, timezone
from pathlib import Path
from tempfile import TemporaryDirectory

import duckdb


def midnight(day):
    parsed = date.fromisoformat(day)
    if parsed.isoformat() != day:
        raise ValueError('Use YYYY-MM-DD')
    return int(datetime.fromisoformat(day).replace(tzinfo=timezone.utc).timestamp()*1000)


def partition(tenant, day):
    if not re.fullmatch('[A-Za-z0-9_-]{1,100}', tenant):
        raise ValueError('Invalid tenant key')
    midnight(day)
    return Path('events') / ('tenant='+tenant) / ('day='+day) / 'events.parquet'


def export_day(database, root, tenant, day, batch=20000):
    output = root/partition(tenant,day)
    output.parent.mkdir(parents=True,exist_ok=True)
    start = midnight(day)
    query = """SELECT member AS unit_id, role AS member_role, journey, seq, payload
               FROM journey_events WHERE tenant=? AND json_extract(payload,'$.at') >= ?
               AND json_extract(payload,'$.at') < ?"""
    db = sqlite3.connect(database.resolve().as_uri()+'?mode=ro',uri=True)
    try:
        with TemporaryDirectory(dir=output.parent) as tmp:
            source = Path(tmp)/'batch.ndjson'
            staged = Path(tmp)/'result.tmp'
            cursor = db.execute(query,(tenant,start,start+86400000))
            with source.open('w') as stream:
                while True:
                    rows = cursor.fetchmany(batch)
                    if not rows:
                        break
                    for member,role,journey,seq,payload in rows:
                        event = json.loads(payload)
                        record = dict(unit_id=member,member_role=role,journey=journey,seq=seq,
                                      event_ms=event['at'],kind=event['kind'],screen=event['screen'],
                                      action=event['action'],outcome=event['outcome'],active_ms=event['activeMs'])
                        stream.write(json.dumps(record)+'\n')
            with duckdb.connect() as con:
                con.execute("SET memory_limit='512MB'")
                con.execute("SET preserve_insertion_order=false")
                con.execute("SET temp_directory=?", [tmp])
                con.execute("""CREATE TABLE events(unit_id VARCHAR, member_role VARCHAR, journey VARCHAR,
                    seq BIGINT, event_ms BIGINT, kind VARCHAR, screen VARCHAR, action VARCHAR,
                    outcome VARCHAR, active_ms BIGINT)""")
                if source.stat().st_size:
                    con.execute("""INSERT INTO events SELECT * FROM read_json(?,format='newline_delimited',
                      hive_partitioning=false, columns={unit_id:'VARCHAR',member_role:'VARCHAR',
                      journey:'VARCHAR',seq:'BIGINT',event_ms:'BIGINT',kind:'VARCHAR',screen:'VARCHAR',
                      action:'VARCHAR',outcome:'VARCHAR',active_ms:'BIGINT'})""",[str(source)])
                con.table('events').write_parquet(str(staged),compression='zstd')
            staged.replace(output)
    finally:
        db.close()
    return output


def upload(client, bucket, root, tenant, day):
    key = partition(tenant,day)
    path = root/key
    client.upload_file(str(path), bucket, key.as_posix(),
                       ExtraArgs={'ContentType':'application/octet-stream','ServerSideEncryption':'AES256'})


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('database',type=Path)
    parser.add_argument('root',type=Path)
    parser.add_argument('tenant')
    parser.add_argument('day')
    parser.add_argument('--bucket')
    args = parser.parse_args()
    output = export_day(args.database,args.root,args.tenant,args.day)
    if args.bucket:
        import boto3
        upload(boto3.client('s3'),args.bucket,args.root,args.tenant,args.day)
    print(output)
