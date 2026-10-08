import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {searchDirectory} from '../lib/points.mjs';
const points=[{id:'1',name:'Cơm tấm',address:'Hải Châu',service:'ShopeeFood'},{id:'2',name:'Bún Hòa',address:'Liên Chiểu',service:'SPX'}];
test('directory hides all saved sellers until a nonblank search and after clearing',()=>{
 for(const query of ['', '   ', '\n\t'])for(const service of ['Tất cả','SPX'])assert.deepEqual(searchDirectory(points,query,service),[]);
 assert.deepEqual(searchDirectory(points,'com tam','Tất cả').map(p=>p.id),['1']);
 assert.deepEqual(searchDirectory(points,'hai chau','Tất cả').map(p=>p.id),['1']);
 assert.deepEqual(searchDirectory(points,'com','SPX'),[]);
 assert.deepEqual(searchDirectory(points,'không tồn tại','Tất cả'),[]);
 assert.deepEqual(searchDirectory(points,'','Tất cả'),[]);
 assert.equal(points.length,2);
});

test('typing updates matches immediately for each letter without a submit step',()=>{
 assert.deepEqual(searchDirectory(points,'c','Tất cả').map(p=>p.id),['1','2']);
 for(const query of ['co','com','com t','com tam'])assert.deepEqual(searchDirectory(points,query,'Tất cả').map(p=>p.id),['1']);
 assert.deepEqual(searchDirectory(points,'bun','Tất cả').map(p=>p.id),['2']);
});

test('search form separates suggestion draft from committed results and allows clear and Escape',()=>{
 const page=readFileSync(new URL('../app/page.tsx',import.meta.url),'utf8');
 assert(page.includes('role="search" onSubmit='));
 assert(page.includes('searchDirectory(points,submittedQuery,service)'));
 assert(page.includes('hasQuery&&suggestionsOpen&&'));
 assert(page.includes('submittedQuery&&<section'));
 assert(page.includes('onClick={()=>submitSearch(p.name)}'));
 assert(page.includes("setSubmittedQuery('')"));
 assert(page.includes("e.key==='Escape'"));
});
