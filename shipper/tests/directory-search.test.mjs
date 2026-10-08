import test from 'node:test';
import assert from 'node:assert/strict';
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
