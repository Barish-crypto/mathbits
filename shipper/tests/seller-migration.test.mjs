import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,readdirSync} from 'node:fs';
test('migration preserves populated directory journal wait tables and introduces FK-backed visit history',()=>{
 const db=new DatabaseSync(':memory:');db.exec('PRAGMA foreign_keys=ON');
 const migrations=readdirSync(new URL('../drizzle/',import.meta.url)).filter(f=>f.endsWith('.sql')&&f<'0007').sort();
 for(const f of migrations.filter(f=>f<'0003'))db.exec(readFileSync(new URL('../drizzle/'+f,import.meta.url),'utf8'));
 db.exec(`INSERT INTO points (id,name,address,phone,notes,service,updated_at,latitude,longitude) VALUES ('legacy','Shop cũ','Đà Nẵng','0901234567','Cổng sau','SPX','2026-10-01T02:00:00Z',16.075,108.15);
 INSERT INTO shifts (id,status,started_at,ended_at,start_km,end_km,income,fuel,orders,area,notes) VALUES ('shift','completed','2026-10-01T01:00:00Z','2026-10-01T03:00:00Z',0,50,100000,20000,5,'Hải Châu','giữ nguyên');
 INSERT INTO waits (id,shift_id,point_id,point_name,minutes,area,notes,created_at) VALUES ('wait','shift','legacy','Shop cũ',10,'Hải Châu','','2026-10-01T02:00:00Z');`);
 const snapshot=Object.fromEntries(['points','shifts','waits'].map(table=>[table,db.prepare('SELECT * FROM '+table).all()]));
 db.exec(readFileSync(new URL('../drizzle/0003_fluffy_nuke.sql',import.meta.url),'utf8'));
 for(const table of Object.keys(snapshot))assert.deepEqual(db.prepare('SELECT * FROM '+table).all(),snapshot[table]);
 assert.equal(db.prepare('SELECT count(*) AS count FROM seller_visits').get().count,0);
 assert.equal(db.prepare("SELECT count(*) AS count FROM sqlite_master WHERE type='index' AND name LIKE 'seller_visits_%'").get().count,2);
 assert.throws(()=>db.exec("INSERT INTO seller_visits (id,seller_id,timestamp,day_of_week,hour,package_count) VALUES ('v','missing','2026-10-01T02:00:00Z',4,9,2)"),/FOREIGN KEY/);
 db.exec("INSERT INTO seller_visits (id,seller_id,timestamp,day_of_week,hour,package_count) VALUES ('v','legacy','2026-10-01T02:00:00Z',4,9,2)");
 db.exec("DELETE FROM points WHERE id='legacy'");assert.equal(db.prepare('SELECT count(*) AS count FROM seller_visits').get().count,0);assert.equal(db.prepare('SELECT point_id FROM waits').get().point_id,null);assert.equal(db.prepare('SELECT count(*) AS count FROM shifts').get().count,1);db.close();
});
test('radar migration preserves old visits GPS directory shifts waits and defaults legacy details to known',()=>{
 const db=new DatabaseSync(':memory:');db.exec('PRAGMA foreign_keys=ON');const files=readdirSync(new URL('../drizzle/',import.meta.url)).filter(f=>f.endsWith('.sql')&&f<'0007').sort();for(const f of files.filter(f=>f<'0004'))db.exec(readFileSync(new URL('../drizzle/'+f,import.meta.url),'utf8'));
 db.exec("INSERT INTO points(id,name,address,phone,notes,service,updated_at,latitude,longitude) VALUES('a','Cũ','Đà Nẵng','','ghi chú','SPX','2026-10-01',16.07,108.15); INSERT INTO seller_visits(id,seller_id,timestamp,day_of_week,hour,package_count,waiting_minutes,grouped_order_count,latitude,longitude) VALUES('v','a','2026-10-01T02:00:00Z',4,9,4,5,2,16.07,108.15)");
 db.exec("INSERT INTO shifts(id,status,started_at,start_km,area,notes) VALUES('shift','active','2026-10-01T02:00:00Z',123,'Hải Châu','giữ'); INSERT INTO waits(id,shift_id,point_id,point_name,minutes,area,notes,created_at) VALUES('w','shift','a','Cũ',5,'Hải Châu','giữ','2026-10-01T02:00:00Z')");
 const before=db.prepare('SELECT * FROM seller_visits').get(),snapshot=Object.fromEntries(['points','shifts','waits'].map(t=>[t,db.prepare('SELECT * FROM '+t).all()]));for(const f of files.filter(f=>f>='0004'))db.exec(readFileSync(new URL('../drizzle/'+f,import.meta.url),'utf8'));const after=db.prepare('SELECT * FROM seller_visits').get();for(const key of Object.keys(before))assert.equal(after[key],before[key]);assert.equal(after.details_recorded,1);assert.equal(after.gps_accuracy,null);for(const [t,rows] of Object.entries(snapshot))assert.deepEqual(db.prepare('SELECT * FROM '+t).all(),rows);
 assert.equal(db.prepare('SELECT count(*) AS n FROM hotspot_recommendations').get().n,0);db.exec("INSERT INTO hotspot_recommendations(id,hotspot_key,name,score,created_at,expires_at,window_start) VALUES('r','a','A',70,'2026-10-01T02:00:00Z','2026-10-01T03:00:00Z',1); INSERT INTO hotspot_recommendation_sellers VALUES('r','a')");assert.throws(()=>db.exec("INSERT INTO hotspot_recommendations(id,hotspot_key,name,score,created_at,expires_at,window_start) VALUES('r2','a','A',70,'2026-10-01','2026-10-01',1)"),/UNIQUE/);db.exec("DELETE FROM hotspot_recommendations WHERE id='r'");assert.equal(db.prepare('SELECT count(*) AS n FROM hotspot_recommendation_sellers').get().n,0);db.close();
});
