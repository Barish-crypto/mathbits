import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import path from 'node:path';
function cssFiles(dir){return readdirSync(dir,{withFileTypes:true}).flatMap(f=>f.isDirectory()?cssFiles(path.join(dir,f.name)):f.name.endsWith('.css')?[path.join(dir,f.name)]:[]);}
test('built modal and dropdown surfaces have generated opaque background styles',()=>{const css=cssFiles('dist/client').map(f=>readFileSync(f,'utf8')).join('\n');assert(/\.bg-background\s*\{[^}]*background-color:var\(--background\)/.test(css),'Modal background utility missing');assert(/\.bg-popover\s*\{[^}]*background-color:var\(--popover\)/.test(css),'Dropdown background utility missing');assert(/--background:\s*#f4f6f9/.test(css),'Modal color missing');assert(/--popover:\s*#fff/.test(css),'Dropdown color missing');});
