import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
test('compact phone layout keeps all five destinations and reserves space for fixed actions',()=>{
 const css=readFileSync(new URL('../app/globals.css',import.meta.url),'utf8'),page=readFileSync(new URL('../app/page.tsx',import.meta.url),'utf8');
 const mobile=css.slice(css.indexOf('/* Compact phone layout:'));
 for(const tab of ['hotspots','sellers','directory','journal','reports'])assert(page.includes(`TabsTrigger value="${tab}"`));
 assert(mobile.includes('grid-template-columns:repeat(5,minmax(0,1fr))'));
 assert(mobile.includes('padding:0 12px calc(146px + env(safe-area-inset-bottom))'));
 assert(mobile.includes('bottom:calc(72px + env(safe-area-inset-bottom))'));
 assert(mobile.includes('.filters{flex-wrap:wrap;overflow:visible'));
 assert(mobile.includes('.report-table table{min-width:0;width:100%;table-layout:fixed}'));
 assert(mobile.includes('max-height:calc(100dvh - 20px)'));
 assert(mobile.includes('font-size:16px;padding:10px'));
});

test('onboarding steps stay accessible in a disclosure instead of occupying the phone overview',()=>{
 const home=readFileSync(new URL('../components/tactical-home.tsx',import.meta.url),'utf8');
 assert(home.includes('<details className="onboarding-steps"><summary>Cách bắt đầu · 3 bước</summary><ol>'));
 for(const label of ['Thêm seller','Lưu GPS điểm lấy hàng','Ghi nhận mỗi lần lấy hàng'])assert(home.includes(label));
});

test('report explanations remain available as compact disclosures',()=>{
 for(const file of ['standing-journal.tsx','seller-performance-report.tsx']){
 const source=readFileSync(new URL('../components/'+file,import.meta.url),'utf8');
 assert(source.includes('<details className="compact-explanation">'));
 }
});
