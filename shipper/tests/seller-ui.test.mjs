import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
test('seller integration keeps legacy tabs, explicitly invalidates caches and offers mobile-safe data capture',()=>{
 const page=readFileSync(new URL('../app/page.tsx',import.meta.url),'utf8'),journal=readFileSync(new URL('../components/shift-journal.tsx',import.meta.url),'utf8'),ui=readFileSync(new URL('../components/seller-dashboard.tsx',import.meta.url),'utf8'),css=readFileSync(new URL('../app/globals.css',import.meta.url),'utf8');
 for(const name of ['hotspots','sellers','directory','journal','reports'])assert(page.includes(`TabsTrigger value="${name}"`));
 assert(page.includes('SellerProvider'));assert(page.includes('seller-data-changed'));assert(journal.includes('journal-data-changed'));
 // New data must use a fresh clock so a just-saved visit is not filtered as a future visit until next slot.
 assert(ui.includes('signature.current=next;setNow(Date.now());setData(body);'));
 assert(ui.includes('permissionToken===gpsGeneration.current'));assert(ui.includes("permission.state==='granted'"));assert(ui.includes('GPS tự ghi nếu bạn đã cấp quyền'));assert(ui.includes('Chỉ nhập khi đã dừng xe an toàn'));
 assert(css.includes('grid-template-columns:repeat(5,minmax(0,1fr))'));assert(page.includes('lịch sử seller của nó sẽ bị xóa'));
});
