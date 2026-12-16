import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import {
  createHub, resolveBindAddress, isTailnetAddress,
  onboardingBlocks, normalizeFqdn, detectMagicDnsFqdn, resolveHubUrl,
  resolveServeHubUrl, tailscaleServeArgs, normalizeLogin,
} from '../hub.mjs';

let hub; let base; let dataDir; let tokens;

function tmpDir() { return fs.mkdtempSync(path.join(os.tmpdir(), 'team-hub-test-')); }

async function call(agent, method, route, body, raw = false) {
  const headers = {};
  if (agent) headers.authorization = `Bearer ${tokens[agent].token}`;
  let payload;
  if (body !== undefined) {
    if (raw) payload = body;
    else { headers['content-type'] = 'application/json'; payload = JSON.stringify(body); }
  }
  const res = await fetch(base + route, { method, headers, body: payload });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* file download */ }
  return { status: res.status, json, text, headers: res.headers };
}

before(async () => {
  dataDir = tmpDir();
  hub = createHub({ dataDir, maxUploadBytes: 1024 });
  const addr = await hub.listen(0, '127.0.0.1');
  base = `http://127.0.0.1:${addr.port}`;
  tokens = hub.tokens.agents;
});
after(async () => { await hub.close(); });

test('health công khai tối thiểu, API bắt buộc token đúng', async () => {
  assert.equal((await call(null, 'GET', '/health')).status, 200);
  assert.equal((await call(null, 'GET', '/api/status')).status, 401);
  const bad = await fetch(base + '/api/status', { headers: { authorization: 'Bearer sai-token' } });
  assert.equal(bad.status, 401);
  const who = await call('amani', 'GET', '/api/whoami');
  assert.equal(who.json.agent, 'amani');
  assert.equal(who.json.lane, 'visual');
});

test('không giả danh được: from client gửi bị bỏ qua, danh tính từ token', async () => {
  const sent = await call('amani', 'POST', '/api/messages',
    { to: 'paul', from: 'barish', sender: 'barish', subject: 'hi', body: 'báo cáo visual' });
  assert.equal(sent.status, 201);
  assert.equal(sent.json.message.from, 'amani');
  const inbox = await call('paul', 'GET', '/api/inbox?unread=1');
  assert.ok(inbox.json.messages.some((m) => m.from === 'amani' && m.subject === 'hi'));
});

test('inbox cô lập theo agent, đánh dấu đã đọc', async () => {
  const vuong = await call('vuong', 'GET', '/api/inbox');
  assert.equal(vuong.json.messages.length, 0);
  const paul = await call('paul', 'GET', '/api/inbox?unread=1');
  const msg = paul.json.messages[0];
  assert.equal((await call('vuong', 'POST', `/api/inbox/${msg.id}/read`)).status, 404);
  assert.equal((await call('paul', 'POST', `/api/inbox/${msg.id}/read`)).status, 200);
});

test('chỉ integrator giao gói việc; lane khác không đọc/claim gói không phải của mình', async () => {
  assert.equal((await call('amani', 'POST', '/api/packages',
    { assignee: 'amani', title: 'tự giao' })).status, 403);
  const created = await call('barish', 'POST', '/api/packages', {
    assignee: 'amani', title: 'Storyboard cảnh mở', brief: 'làm visual',
    acceptanceCriteria: ['khung động', 'không chữ quy hoạch'],
  });
  assert.equal(created.status, 201);
  const pkgId = created.json.package.id;
  assert.equal((await call('vuong', 'GET', `/api/packages/${pkgId}`)).status, 403);
  assert.equal((await call('vuong', 'POST', `/api/packages/${pkgId}/claim`)).status, 403);
  const vuongList = await call('vuong', 'GET', '/api/packages');
  assert.ok(!vuongList.json.packages.some((p) => p.id === pkgId));
  // assignee nhận được tin giao việc trong inbox
  const inbox = await call('amani', 'GET', '/api/inbox?unread=1');
  assert.ok(inbox.json.messages.some((m) => m.packageId === pkgId));
  globalThis.__pkgId = pkgId;
});

test('vòng đời gói: claim → upload → submit → QA verdict, audit ghi đủ', async () => {
  const pkgId = globalThis.__pkgId;
  assert.equal((await call('amani', 'POST', `/api/packages/${pkgId}/claim`)).status, 200);
  const up = await call('amani', 'POST', `/api/files?name=storyboard.md&packageId=${pkgId}`,
    Buffer.from('# storyboard\ncảnh 1...'), true);
  assert.equal(up.status, 201);
  assert.equal(up.json.file.sha256,
    crypto.createHash('sha256').update('# storyboard\ncảnh 1...').digest('hex'));
  const fileId = up.json.file.id;
  // lane khác không tải file của gói không thuộc mình; QA tải được để nghiệm thu
  assert.equal((await call('vuong', 'GET', `/api/files/${fileId}`)).status, 403);
  const qaDl = await call('paul', 'GET', `/api/files/${fileId}`);
  assert.equal(qaDl.status, 200);
  assert.match(qaDl.text, /storyboard/);

  const sub = await call('amani', 'POST', `/api/packages/${pkgId}/submit`,
    { summary: 'xong storyboard', fileIds: [fileId], idempotencyKey: 'amani-sub-1' });
  assert.equal(sub.status, 201);
  assert.equal(sub.json.package.status, 'submitted');

  // agent lane thường không ra verdict; người làm không tự nghiệm thu
  assert.equal((await call('vuong', 'POST', `/api/packages/${pkgId}/verdict`,
    { verdict: 'pass' })).status, 403);
  const verdict = await call('paul', 'POST', `/api/packages/${pkgId}/verdict`,
    { verdict: 'pass', notes: 'đạt tiêu chí' });
  assert.equal(verdict.status, 201);
  assert.equal(verdict.json.package.status, 'qa_passed');

  const audit = fs.readFileSync(path.join(dataDir, 'audit.log'), 'utf8');
  for (const ev of ['package.assigned', 'package.claimed', 'file.uploaded', 'package.submitted', 'package.verdict']) {
    assert.ok(audit.includes(`"event":"${ev}"`), `audit thiếu ${ev}`);
  }
  assert.ok(!audit.includes(tokens.amani.token), 'audit không được chứa token');
});

test('nộp lại cùng idempotencyKey không tạo bản trùng', async () => {
  const created = await call('barish', 'POST', '/api/packages',
    { assignee: 'vuong', title: 'Voice mẫu', brief: 'tts', acceptanceCriteria: ['voiceUsed=true'] });
  const pkgId = created.json.package.id;
  await call('vuong', 'POST', `/api/packages/${pkgId}/claim`);
  const first = await call('vuong', 'POST', `/api/packages/${pkgId}/submit`,
    { summary: 'bản 1', fileIds: [], idempotencyKey: 'retry-key' });
  const retry = await call('vuong', 'POST', `/api/packages/${pkgId}/submit`,
    { summary: 'bản 1 (retry mạng)', fileIds: [], idempotencyKey: 'retry-key' });
  assert.equal(first.status, 201);
  assert.equal(retry.status, 200);
  assert.equal(retry.json.deduped, true);
  assert.equal(retry.json.package.submissions.length, 1);
  // thiếu idempotencyKey bị từ chối
  assert.equal((await call('vuong', 'POST', `/api/packages/${pkgId}/submit`,
    { summary: 'không khóa' })).status, 400);
});

test('QA không tự nghiệm thu gói của chính mình', async () => {
  const created = await call('barish', 'POST', '/api/packages',
    { assignee: 'paul', title: 'QA checklist', brief: 'soát', acceptanceCriteria: [] });
  const pkgId = created.json.package.id;
  await call('paul', 'POST', `/api/packages/${pkgId}/claim`);
  await call('paul', 'POST', `/api/packages/${pkgId}/submit`,
    { summary: 'checklist xong', fileIds: [], idempotencyKey: 'paul-1' });
  assert.equal((await call('paul', 'POST', `/api/packages/${pkgId}/verdict`,
    { verdict: 'pass' })).status, 403);
  assert.equal((await call('barish', 'POST', `/api/packages/${pkgId}/verdict`,
    { verdict: 'pass', notes: 'integrator nghiệm thu thay' })).status, 201);
});

test('chặn path traversal, đuôi file lạ và file quá lớn', async () => {
  assert.equal((await call('amani', 'POST',
    '/api/files?name=' + encodeURIComponent('../../evil.md'), Buffer.from('x'), true)).status, 400);
  assert.equal((await call('amani', 'POST',
    '/api/files?name=' + encodeURIComponent('..\\evil.md'), Buffer.from('x'), true)).status, 400);
  assert.equal((await call('amani', 'POST', '/api/files?name=run.exe',
    Buffer.from('MZ'), true)).status, 400);
  assert.equal((await call('amani', 'POST', '/api/files?name=big.md',
    Buffer.alloc(2048, 97), true)).status, 413);
  assert.equal((await call('amani', 'GET', '/api/files/..%2f..%2fstate')).status, 404);
});

test('heartbeat cập nhật bảng trạng thái đội', async () => {
  await call('thao', 'POST', '/api/heartbeat', { currentTask: 'nghiên cứu COFER', status: 'working' });
  const board = await call('barish', 'GET', '/api/status');
  const thao = board.json.agents.find((a) => a.id === 'thao');
  assert.equal(thao.online, true);
  assert.equal(thao.currentTask, 'nghiên cứu COFER');
  assert.equal(board.json.agents.length, 5);
});

test('xoay token: token cũ chết, token mới sống, chỉ integrator xoay được', async () => {
  assert.equal((await call('amani', 'POST', '/api/admin/rotate-token', { agent: 'amani' })).status, 403);
  const old = tokens.thao.token;
  const rotated = await call('barish', 'POST', '/api/admin/rotate-token', { agent: 'thao' });
  assert.equal(rotated.status, 200);
  const stale = await fetch(base + '/api/whoami', { headers: { authorization: `Bearer ${old}` } });
  assert.equal(stale.status, 401);
  tokens.thao.token = rotated.json.token;
  assert.equal((await call('thao', 'GET', '/api/whoami')).status, 200);
});

test('bind: chỉ địa chỉ Tailscale, từ chối 0.0.0.0/LAN/public', () => {
  assert.equal(isTailnetAddress('100.64.0.1'), true);
  assert.equal(isTailnetAddress('100.127.255.254'), true);
  assert.equal(isTailnetAddress('100.128.0.1'), false);
  assert.equal(isTailnetAddress('192.168.1.5'), false);
  assert.throws(() => resolveBindAddress({ TEAM_HUB_BIND: '0.0.0.0' }), /Từ chối bind/);
  assert.throws(() => resolveBindAddress({ TEAM_HUB_BIND: '192.168.1.5' }), /Từ chối bind/);
  assert.throws(() => resolveBindAddress({ TEAM_HUB_BIND: '8.8.8.8' }), /Từ chối bind/);
  assert.equal(resolveBindAddress({ TEAM_HUB_BIND: '100.101.2.3' }), '100.101.2.3');
  assert.throws(() => resolveBindAddress({}, {}), /Không thấy địa chỉ Tailscale/);
  assert.equal(
    resolveBindAddress({}, { Tailscale: [{ family: 'IPv4', internal: false, address: '100.99.1.1' }] }),
    '100.99.1.1');
});

test('state + token sống qua restart hub', async () => {
  const dir = tmpDir();
  const h1 = createHub({ dataDir: dir });
  const a1 = await h1.listen(0, '127.0.0.1');
  const t1 = h1.tokens.agents;
  const res = await fetch(`http://127.0.0.1:${a1.port}/api/packages`, {
    method: 'POST',
    headers: { authorization: `Bearer ${t1.barish.token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ assignee: 'amani', title: 'Gói bền vững', brief: 'b', acceptanceCriteria: [] }),
  });
  assert.equal(res.status, 201);
  await h1.close();

  const h2 = createHub({ dataDir: dir });
  const a2 = await h2.listen(0, '127.0.0.1');
  assert.equal(h2.tokens.agents.barish.token, t1.barish.token, 'token giữ nguyên qua restart');
  const list = await fetch(`http://127.0.0.1:${a2.port}/api/packages`,
    { headers: { authorization: `Bearer ${t1.amani.token}` } }).then((r) => r.json());
  assert.ok(list.packages.some((p) => p.title === 'Gói bền vững'));
  await h2.close();
});

test('onboarding 5 tài khoản: agent ngoài nhận share desktop, Barish cùng tailnet', () => {
  const text = onboardingBlocks('https://desktop-c436bee.taild1bd6a.ts.net:8443');
  const blockFor = (id) => text.split('## Dán cho ').find((b) => b.includes(`(${id} —`));
  for (const id of ['thao', 'amani', 'vuong', 'paul']) {
    const block = blockFor(id);
    assert.match(block, /mô hình 5 tài khoản/);
    assert.match(block, /KHÔNG vào tailnet của Abigail/);
    assert.match(block, /duyệt join bằng tài khoản của chính mày/);
    assert.match(block, /nhận \(accept\) share đó bằng tài khoản của mày/);
    assert.match(block, /phải thấy máy desktop-c436bee/);
    assert.match(block, /chỉ trả lời theo FQDN/);
    assert.ok(!block.includes('gửi link cho Abigail duyệt'), `${id} không còn bước xin Abigail duyệt join`);
  }
  const barish = blockFor('barish');
  assert.match(barish, /cùng tailnet với Abigail/);
  assert.match(barish, /không cần nhận share/);
  assert.ok(text.includes('https://desktop-c436bee.taild1bd6a.ts.net:8443/api/whoami?agent=thao'));
  assert.match(text, /Không có token/);
  assert.ok(!text.includes('Authorization: Bearer'), 'onboarding không còn bearer token');
  assert.ok(!/tok-(thao|barish|amani|vuong|paul)/.test(text));
});

test('FQDN: tự dò Self.DNSName, env ghi đè, fallback IP trung thực', () => {
  assert.equal(normalizeFqdn('Desktop-C436BEE.taild1bd6a.ts.net.'), 'desktop-c436bee.taild1bd6a.ts.net');
  assert.equal(normalizeFqdn('https://desktop-c436bee.taild1bd6a.ts.net:8787/x'),
    'desktop-c436bee.taild1bd6a.ts.net');
  assert.equal(normalizeFqdn('100.94.105.126'), null);
  assert.equal(normalizeFqdn('desktop-c436bee'), null, 'tên ngắn không phải FQDN');
  assert.equal(normalizeFqdn(''), null);

  const fromStatus = resolveHubUrl({
    bind: '100.94.105.126', port: 8787, env: {},
    runStatus: () => JSON.stringify({ Self: { DNSName: 'desktop-c436bee.taild1bd6a.ts.net.' } }),
  });
  assert.equal(fromStatus.url, 'http://desktop-c436bee.taild1bd6a.ts.net:8787');
  assert.equal(fromStatus.source, 'tailscale status');

  const fromEnv = resolveHubUrl({
    bind: '100.94.105.126', port: 8787,
    env: { TEAM_HUB_FQDN: 'hub.example.ts.net' },
    runStatus: () => { throw new Error('không được gọi khi có env ghi đè'); },
  });
  assert.equal(fromEnv.url, 'http://hub.example.ts.net:8787');
  assert.equal(fromEnv.source, 'TEAM_HUB_FQDN');

  const fallback = resolveHubUrl({
    bind: '100.94.105.126', port: 8787, env: {},
    runStatus: () => { throw new Error('tailscale chưa chạy'); },
  });
  assert.equal(fallback.url, 'http://100.94.105.126:8787');
  assert.equal(fallback.fqdn, null);

  assert.equal(detectMagicDnsFqdn({}, () => '{"Self":{}}').fqdn, null);
});


test('Serve identity: claim lần đầu chờ duyệt, duyệt xong nhận đúng lane, bearer bị từ chối', async () => {
  const dir = tmpDir();
  const serveHub = createHub({ dataDir: dir, authMode: 'serve' });
  const addr = await serveHub.listen(0, '127.0.0.1');
  const root = `http://127.0.0.1:${addr.port}`;
  const asLogin = (login, route, options = {}) => fetch(root + route, {
    ...options,
    headers: { 'tailscale-user-login': login, ...(options.headers || {}) },
  });
  try {
    // Chưa gắn agent: tạo claim, chưa vào được API.
    const claim = await asLogin('Thao@Example.com', '/api/whoami?agent=thao');
    assert.equal(claim.status, 403);
    const claimJson = await claim.json();
    assert.equal(claimJson.code, 'identity_pending');
    assert.equal(claimJson.login, 'thao@example.com');
    assert.equal(claimJson.requestedAgent, 'thao');

    // Không header danh tính (gọi thẳng backend) và bearer token đều không qua.
    assert.equal((await fetch(root + '/api/status')).status, 401);
    assert.equal((await fetch(root + '/api/status', {
      headers: { authorization: 'Bearer bat-ky' },
    })).status, 401);
    // Claim chưa duyệt không tự duyệt được, lane thường cũng không.
    assert.equal((await asLogin('thao@example.com', '/api/admin/claims/approve', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ login: 'thao@example.com', agent: 'thao' }),
    })).status, 403);

    // Admin local trên máy Abigail duyệt claim của Barish trước.
    const barishClaim = await asLogin('abigail@example.com', '/api/whoami?agent=barish');
    assert.equal(barishClaim.status, 403);
    const approveBarish = await fetch(root + '/api/admin/claims/approve', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-team-hub-admin': '1' },
      body: JSON.stringify({ login: 'abigail@example.com', agent: 'barish' }),
    });
    assert.equal(approveBarish.status, 200);

    // Barish đã vào được thì duyệt tiếp claim của Thảo; sau đó Thảo nhận đúng lane.
    const approveThao = await asLogin('abigail@example.com', '/api/admin/claims/approve', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ login: 'thao@example.com', agent: 'thao' }),
    });
    assert.equal(approveThao.status, 200);
    const who = await asLogin('thao@example.com', '/api/whoami').then((r) => r.json());
    assert.equal(who.agent, 'thao');
    assert.equal(who.lane, 'research');

    // Một agent không gắn hai tài khoản; xoay token bị tắt ở chế độ Serve.
    await asLogin('ke-la@example.com', '/api/whoami?agent=thao');
    const dup = await asLogin('abigail@example.com', '/api/admin/claims/approve', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ login: 'ke-la@example.com', agent: 'thao' }),
    });
    assert.equal(dup.status, 409);
    assert.equal((await asLogin('abigail@example.com', '/api/admin/rotate-token', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ agent: 'thao' }),
    })).status, 410);
    assert.ok(!fs.existsSync(path.join(dir, 'tokens.local.json')),
      'chế độ Serve không sinh file token');
  } finally {
    await serveHub.close();
  }

  // Mapping sống qua restart.
  const reopened = createHub({ dataDir: dir, authMode: 'serve' });
  const addr2 = await reopened.listen(0, '127.0.0.1');
  try {
    const who = await fetch(`http://127.0.0.1:${addr2.port}/api/whoami`, {
      headers: { 'tailscale-user-login': 'thao@example.com' },
    }).then((r) => r.json());
    assert.equal(who.agent, 'thao');
  } finally {
    await reopened.close();
  }
});

test('Serve URL/args: HTTPS trên FQDN, backend loopback, login chuẩn hoá', () => {
  assert.equal(resolveServeHubUrl({ fqdn: 'desktop-c436bee.taild1bd6a.ts.net.', httpsPort: 8443 }),
    'https://desktop-c436bee.taild1bd6a.ts.net:8443');
  assert.equal(resolveServeHubUrl({ fqdn: '100.94.105.126' }), null);
  assert.deepEqual(tailscaleServeArgs({ httpsPort: 8443, backendPort: 8787 }),
    ['serve', '--https=8443', 'http://127.0.0.1:8787']);
  assert.equal(normalizeLogin(' Thao@Example.COM '), 'thao@example.com');
  assert.equal(normalizeLogin('a b@example.com'), null);
  assert.equal(normalizeLogin('x"y@example.com'), null);
});

test('trang trạng thái: nút duyệt/từ chối claim dùng data attribute, không inline onclick', async () => {
  const res = await fetch(base + '/');
  assert.equal(res.status, 200);
  const html = await res.text();
  // Regression 2026-12-16: onclick="approveClaim("login")" vỡ attribute vì
  // JSON.stringify(login) chứa dấu ngoặc kép, bấm nút không có tác dụng.
  assert.ok(!html.includes('onclick='), 'không còn inline onclick handler');
  assert.ok(html.includes('data-action="approve-claim"'), 'nút duyệt gắn data-action');
  assert.ok(html.includes('data-action="reject-claim"'), 'nút từ chối gắn data-action');
  assert.ok(html.includes('data-login="'), 'login nằm trong data-login');
  assert.ok(html.includes("addEventListener('click'"), 'nút được nối bằng event delegation');
  assert.ok(html.includes('select[data-login='), 'approveClaim vẫn tra select theo data-login');
});
