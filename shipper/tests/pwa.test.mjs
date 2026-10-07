import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
test('offline navigation falls back to cached page and leaves API requests alone',async()=>{const handlers={};const cached={offline:true};vm.runInNewContext(readFileSync('public/sw.js','utf8'),{self:{addEventListener:(name,fn)=>handlers[name]=fn},fetch:()=>Promise.reject(new Error('offline')),caches:{match:async path=>{assert.equal(path,'/offline.html');return cached;}}});let response;handlers.fetch({request:{mode:'navigate'},respondWith:p=>response=p});assert.equal(await response,cached);let intercepted=false;handlers.fetch({request:{mode:'cors'},respondWith:()=>intercepted=true});assert.equal(intercepted,false);});
test('install manifest includes usable mobile icons and standalone mode',()=>{const m=JSON.parse(readFileSync('public/manifest.webmanifest','utf8').replace(/^\uFEFF/,''));assert.equal(m.display,'standalone');for(const size of [192,512]){const icon=m.icons.find(x=>x.sizes===`${size}x${size}`);assert(icon);assert(readFileSync('public'+icon.src).length>0);}});
