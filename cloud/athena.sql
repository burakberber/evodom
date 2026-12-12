-- Replace both bucket placeholders. Use an existing Athena database.
CREATE EXTERNAL TABLE IF NOT EXISTS evodom_events (
  unit_id string, member_role string, journey string, seq bigint,
  event_ms bigint, kind string, screen string, `action` string,
  outcome string, active_ms bigint
)
PARTITIONED BY (tenant string, `day` string)
STORED AS PARQUET
LOCATION 's3://YOUR-BUCKET/events/'
TBLPROPERTIES (
 'projection.enabled'='true',
 'projection.tenant.type'='injected',
 'projection.day.type'='date',
 'projection.day.format'='yyyy-MM-dd',
 'projection.day.range'='2020-01-01,NOW',
 'projection.day.interval'='1',
 'projection.day.interval.unit'='DAYS',
 'storage.location.template'='s3://YOUR-BUCKET/events/tenant=${tenant}/day=${day}/'
);

-- Exploratory screen reach. Compare only complete observation windows.
SELECT screen, count_if(kind='view') AS page_views,
       count(DISTINCT IF(kind='view', unit_id, NULL)) AS members,
       count(DISTINCT IF(kind='action' AND outcome='success'
         AND "action"='rental_confirmed', unit_id, NULL)) AS confirmed_members
FROM evodom_events
WHERE tenant='acme' AND "day" BETWEEN '2026-11-01' AND '2026-11-30'
GROUP BY screen;
