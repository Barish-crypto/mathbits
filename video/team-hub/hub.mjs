// MathBits team-hub — trạm trung chuyển đồng bộ cho đội 5 Muse qua Tailscale.
//
// Vì sao có file này: GitHub của Amani (Visual) và Paul (QA) bị flagged nên
// hai lane đó không làm việc qua GitHub được. Mỗi Muse chỉ kết nối RA được
// (Tailscale client-only, không nhận kết nối vào), nên đội không gọi thẳng
// nhau được. Hub này chạy trên máy Windows của Abigail, cả 5 agent cùng nối
// vào hub. Mô hình 5 tài khoản Tailscale (Abigail chốt 2026-12-16): tailnet
// của Abigail chứa máy Windows (hub) + Barish; Thảo/Amani/Vương/Paul mỗi
// người một tài khoản/tailnet riêng, Abigail share máy desktop (hub host)
// sang 4 tài khoản đó, mỗi agent nhận share bằng tài khoản của mình rồi gọi
// hub bằng tên MagicDNS đầy đủ (FQDN). GitHub vẫn là nơi Barish giữ code.
//
// Zero-dependency: chỉ dùng node: builtins, chạy bằng `node hub.mjs`,
// không cần npm install.
//
// Bảo mật mặc định:
// - Chỉ bind địa chỉ Tailscale (100.64.0.0/10 hoặc fd7a:115c:a1e0::/48).
//   Từ chối 0.0.0.0 / IP LAN / IP public. Không bao giờ lộ ra internet.
// - Mỗi agent một bearer token riêng, tự sinh lần đầu vào data/ (gitignored),
//   so sánh constant-time, không log token, thu hồi bằng cách xoay token.
// - Danh tính lấy từ token; trường from/sender client gửi lên bị bỏ qua.

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const AGENTS = {
  thao:   { name: 'Thảo',   lane: 'research',   role: 'lane',       duty: 'Nghiên cứu GHI, TrendHunter/Research: gói chủ đề, claim, nguồn, falsifier.' },
  barish: { name: 'Barish', lane: 'integrator', role: 'integrator', duty: 'M8.11 core/integrator: giao gói việc, tích hợp, giữ code trên GitHub.' },
  amani:  { name: 'Amani',  lane: 'visual',     role: 'lane',       duty: 'Visual: Storyboard/VisualGenerator, renderer/motion.' },
  vuong:  { name: 'Vương',  lane: 'voice',      role: 'lane',       duty: 'Voice/TTS: Piper provisioning, nhịp đọc, caption, loudness.' },
  paul:   { name: 'Paul',   lane: 'qa',         role: 'qa',         duty: 'QA độc lập: QAInspector/GrowthOptimizer, nghiệm thu submission.' },
};

export const ALLOWED_EXTENSIONS = new Set([
  '.md', '.txt', '.json', '.patch', '.diff', '.csv', '.srt', '.vtt', '.pdf',
  '.png', '.jpg', '.jpeg', '.webp', '.gif', '.svg',
  '.mp4', '.mp3', '.wav', '.zip',
  '.ts', '.tsx', '.js', '.mjs', '.css', '.html',
]);

const ONLINE_WINDOW_MS = 5 * 60 * 1000;
const MAX_JSON_BYTES = 1024 * 1024;

// ---------------------------------------------------------------- bind rules

export function isTailnetAddress(addr) {
  if (typeof addr !== 'string') return false;
  const v4 = addr.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (v4) {
    const [a, b] = [Number(v4[1]), Number(v4[2])];
    return a === 100 && b >= 64 && b <= 127; // 100.64.0.0/10 CGNAT của Tailscale
  }
  return addr.toLowerCase().startsWith('fd7a:115c:a1e0:'); // IPv6 tailnet
}

export function detectTailnetAddress(interfaces = os.networkInterfaces()) {
  for (const list of Object.values(interfaces)) {
    for (const iface of list || []) {
      if (iface.family === 'IPv4' && !iface.internal && isTailnetAddress(iface.address)) {
        return iface.address;
      }
    }
  }
  return null;
}

/**
 * Quyết định địa chỉ bind. Mặc định chỉ chấp nhận địa chỉ Tailscale.
 * TEAM_HUB_ALLOW_LOOPBACK=1 chỉ dành cho test/dev trên cùng máy.
 */
export function resolveBindAddress(env = process.env, interfaces = undefined) {
  const allowLoopback = env.TEAM_HUB_ALLOW_LOOPBACK === '1';
  const explicit = (env.TEAM_HUB_BIND || '').trim();
  if (explicit) {
    if (isTailnetAddress(explicit)) return explicit;
    if (allowLoopback && (explicit === '127.0.0.1' || explicit === '::1')) return explicit;
    throw new Error(
      `Từ chối bind "${explicit}": team-hub chỉ được chạy trên địa chỉ Tailscale ` +
      `(100.64.x.x – 100.127.x.x) để không lộ ra mạng LAN/internet. ` +
      `Hãy bỏ TEAM_HUB_BIND để hub tự tìm địa chỉ Tailscale, hoặc đặt đúng IP Tailscale của máy này.`,
    );
  }
  const detected = detectTailnetAddress(interfaces);
  if (detected) return detected;
  if (allowLoopback) return '127.0.0.1';
  throw new Error(
    'Không thấy địa chỉ Tailscale nào trên máy này. Hãy cài Tailscale, đăng nhập ' +
    'tài khoản của Abigail (chủ máy hub) và chắc chắn Tailscale đang Connected, rồi chạy lại MO-TEAM-HUB.bat. ' +
    'Hub cố ý không chạy trên IP LAN/internet để đội không bị lộ ra ngoài.',
  );
}

// ------------------------------------------------- MagicDNS FQDN cho agent
//
// Agent ở tailnet khác nhận máy hub qua share: máy được share có thể chỉ
// trả lời theo tên MagicDNS đầy đủ (FQDN, dạng <máy>.<tailnet>.ts.net),
// không theo IP 100.x hay tên ngắn. Vì vậy địa chỉ hub trong onboarding
// phải ưu tiên FQDN. Hub tự dò trên máy Abigail (tailscale status --json →
// Self.DNSName), Abigail không phải đặt biến môi trường tay; TEAM_HUB_FQDN
// chỉ là lối ghi đè tùy chọn. Không dò được thì fallback trung thực về IP
// bind và báo rõ trong cửa sổ hub.

export function normalizeFqdn(value) {
  if (typeof value !== 'string') return null;
  let host = value.trim().toLowerCase();
  host = host.replace(/^https?:\/\//, '').split('/')[0].split(':')[0].replace(/\.$/, '');
  if (!host || isTailnetAddress(host)) return null;
  if (!/^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(host)) return null;
  return host;
}

function defaultTailscaleStatusJson() {
  const candidates = process.platform === 'win32'
    ? ['tailscale', 'C:\\Program Files\\Tailscale\\tailscale.exe']
    : ['tailscale'];
  let lastError = null;
  for (const bin of candidates) {
    try {
      return execFileSync(bin, ['status', '--json'], {
        encoding: 'utf8', timeout: 3000, windowsHide: true,
      });
    } catch (err) { lastError = err; }
  }
  throw lastError || new Error('không chạy được tailscale status');
}

export function detectMagicDnsFqdn(env = process.env, runStatus = defaultTailscaleStatusJson) {
  const override = normalizeFqdn(env.TEAM_HUB_FQDN || '');
  if (override) return { fqdn: override, source: 'TEAM_HUB_FQDN' };
  try {
    const parsed = JSON.parse(runStatus());
    const fqdn = normalizeFqdn(parsed?.Self?.DNSName || '');
    if (fqdn) return { fqdn, source: 'tailscale status' };
  } catch { /* không có tailscale CLI / chưa Connected: fallback ở resolveHubUrl */ }
  return { fqdn: null, source: null };
}

export function resolveHubUrl({ bind, port, env = process.env, runStatus = undefined }) {
  const { fqdn, source } = detectMagicDnsFqdn(env, runStatus);
  if (fqdn) return { url: `http://${fqdn}:${port}`, fqdn, source };
  return { url: `http://${bind}:${port}`, fqdn: null, source: null };
}

// ------------------------------------------------------------------- storage

function atomicWriteJson(file, value) {
  const tmp = `${file}.tmp-${crypto.randomBytes(4).toString('hex')}`;
  fs.writeFileSync(tmp, JSON.stringify(value, null, 2) + '\n', { mode: 0o600 });
  fs.renameSync(tmp, file);
}

export function ensureTokens(dataDir) {
  fs.mkdirSync(dataDir, { recursive: true });
  const file = path.join(dataDir, 'tokens.local.json');
  let stored = { agents: {} };
  if (fs.existsSync(file)) {
    stored = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (!stored.agents) stored.agents = {};
  }
  let changed = false;
  for (const [id, meta] of Object.entries(AGENTS)) {
    if (!stored.agents[id]?.token) {
      stored.agents[id] = {
        token: crypto.randomBytes(32).toString('hex'),
        role: meta.role, lane: meta.lane, createdAt: new Date().toISOString(),
      };
      changed = true;
    }
  }
  if (changed) atomicWriteJson(file, stored);
  return { file, agents: stored.agents };
}

function emptyState() {
  return { agents: {}, messages: [], packages: [], files: [] };
}

function loadState(dataDir) {
  const file = path.join(dataDir, 'state.json');
  if (!fs.existsSync(file)) return emptyState();
  const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
  return { ...emptyState(), ...parsed };
}

// ---------------------------------------------------------------------- auth

function sha256(s) { return crypto.createHash('sha256').update(String(s)).digest(); }

/** Trả agentId nếu token khớp, ngược lại null. Constant-time, không thoát sớm. */
export function identifyAgent(tokenAgents, presented) {
  if (!presented) return null;
  const presentedHash = sha256(presented);
  let match = null;
  for (const [id, rec] of Object.entries(tokenAgents)) {
    if (crypto.timingSafeEqual(presentedHash, sha256(rec.token))) match = id;
  }
  return match;
}

// ----------------------------------------------------------------------- hub

export function createHub(options = {}) {
  const dataDir = options.dataDir
    || process.env.TEAM_HUB_DATA
    || path.join(path.dirname(fileURLToPath(import.meta.url)), 'data');
  const maxUploadBytes = options.maxUploadBytes
    || Number(process.env.TEAM_HUB_MAX_UPLOAD_MB || 25) * 1024 * 1024;
  fs.mkdirSync(path.join(dataDir, 'files'), { recursive: true });

  const tokens = ensureTokens(dataDir);
  const state = loadState(dataDir);
  const stateFile = path.join(dataDir, 'state.json');
  const auditFile = path.join(dataDir, 'audit.log');

  const save = () => atomicWriteJson(stateFile, state);
  const audit = (event, actor, detail = {}) => {
    fs.appendFileSync(auditFile,
      JSON.stringify({ at: new Date().toISOString(), event, actor, ...detail }) + '\n');
  };
  const touch = (agentId, patch = {}) => {
    state.agents[agentId] = {
      ...(state.agents[agentId] || {}), ...patch, lastSeen: new Date().toISOString(),
    };
  };

  function sendJson(res, status, body) {
    const payload = JSON.stringify(body);
    res.writeHead(status, {
      'content-type': 'application/json; charset=utf-8',
      'x-content-type-options': 'nosniff', 'cache-control': 'no-store',
    });
    res.end(payload);
  }
  const fail = (res, status, error) => sendJson(res, status, { ok: false, error });

  function readBody(req, cap) {
    return new Promise((resolve, reject) => {
      const chunks = []; let size = 0; let overflow = false;
      req.on('data', (chunk) => {
        size += chunk.length;
        if (size > cap) {
          // Vứt phần thừa nhưng vẫn đọc hết để trả 413 sạch thay vì cắt socket.
          overflow = true; chunks.length = 0;
          if (size > Math.max(cap * 4, 100 * 1024 * 1024)) req.destroy();
          return;
        }
        chunks.push(chunk);
      });
      req.on('end', () => {
        if (overflow) reject(Object.assign(new Error('too large'), { status: 413 }));
        else resolve(Buffer.concat(chunks));
      });
      req.on('error', reject);
    });
  }
  async function readJson(req) {
    const buf = await readBody(req, MAX_JSON_BYTES);
    if (!buf.length) return {};
    return JSON.parse(buf.toString('utf8'));
  }

  const isIntegrator = (id) => AGENTS[id].role === 'integrator';
  const isQa = (id) => AGENTS[id].role === 'qa';
  const canReadPackage = (id, pkg) =>
    isIntegrator(id) || isQa(id) || pkg.assignee === id || pkg.createdBy === id;
  const publicPackage = (pkg) => pkg;

  function statusBoard() {
    const now = Date.now();
    return Object.entries(AGENTS).map(([id, meta]) => {
      const seen = state.agents[id]?.lastSeen || null;
      return {
        id, name: meta.name, lane: meta.lane, role: meta.role,
        online: !!seen && now - Date.parse(seen) < ONLINE_WINDOW_MS,
        lastSeen: seen,
        currentTask: state.agents[id]?.currentTask || null,
        status: state.agents[id]?.status || null,
        openPackages: state.packages.filter(
          (p) => p.assignee === id && !['qa_passed', 'closed'].includes(p.status)).length,
        unread: state.messages.filter((m) => m.to === id && !m.readAt).length,
      };
    });
  }

  async function handle(req, res) {
    const url = new URL(req.url, 'http://hub.local');
    const route = url.pathname.replace(/\/+$/, '') || '/';
    const method = req.method;

    if (route === '/health' && method === 'GET') {
      return sendJson(res, 200, { ok: true, service: 'mathbits-team-hub', time: new Date().toISOString() });
    }
    if (route === '/' && method === 'GET') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'x-content-type-options': 'nosniff', 'cache-control': 'no-store' });
      return res.end(statusPageHtml());
    }

    const auth = /^Bearer\s+(.+)$/i.exec(req.headers.authorization || '');
    const me = identifyAgent(tokens.agents, auth?.[1]?.trim());
    if (!me) return fail(res, 401, 'Thiếu hoặc sai token. Dùng Authorization: Bearer <token của chính agent>.');
    touch(me);

    try {
      // ---------------------------------------------------------- heartbeat
      if (route === '/api/heartbeat' && method === 'POST') {
        const body = await readJson(req);
        touch(me, {
          currentTask: typeof body.currentTask === 'string' ? body.currentTask.slice(0, 300) : null,
          status: typeof body.status === 'string' ? body.status.slice(0, 120) : null,
        });
        save();
        return sendJson(res, 200, { ok: true, agent: me, unread: state.messages.filter((m) => m.to === me && !m.readAt).length });
      }
      if (route === '/api/status' && method === 'GET') {
        return sendJson(res, 200, { ok: true, agents: statusBoard() });
      }
      if (route === '/api/whoami' && method === 'GET') {
        return sendJson(res, 200, { ok: true, agent: me, ...AGENTS[me] });
      }

      // ----------------------------------------------------------- messages
      if (route === '/api/messages' && method === 'POST') {
        const body = await readJson(req);
        const to = String(body.to || '');
        if (!AGENTS[to]) return fail(res, 400, `Người nhận không hợp lệ: "${to}". Chỉ gửi cho: ${Object.keys(AGENTS).join(', ')}.`);
        if (!body.body || typeof body.body !== 'string') return fail(res, 400, 'Thiếu nội dung tin nhắn (body).');
        const msg = {
          id: crypto.randomUUID(), from: me, to, // from lấy từ token, bỏ qua client gửi
          subject: String(body.subject || '').slice(0, 200),
          body: body.body.slice(0, 20000),
          packageId: body.packageId || null,
          createdAt: new Date().toISOString(), readAt: null,
        };
        state.messages.push(msg); save();
        audit('message.sent', me, { to, messageId: msg.id, packageId: msg.packageId });
        return sendJson(res, 201, { ok: true, message: msg });
      }
      if (route === '/api/inbox' && method === 'GET') {
        const since = url.searchParams.get('since');
        const unreadOnly = url.searchParams.get('unread') === '1';
        let inbox = state.messages.filter((m) => m.to === me);
        if (unreadOnly) inbox = inbox.filter((m) => !m.readAt);
        if (since) inbox = inbox.filter((m) => m.createdAt > since);
        return sendJson(res, 200, { ok: true, agent: me, messages: inbox });
      }
      const readMatch = route.match(/^\/api\/inbox\/([\w-]+)\/read$/);
      if (readMatch && method === 'POST') {
        const msg = state.messages.find((m) => m.id === readMatch[1]);
        if (!msg || msg.to !== me) return fail(res, 404, 'Không tìm thấy tin nhắn trong inbox của agent này.');
        msg.readAt = msg.readAt || new Date().toISOString(); save();
        return sendJson(res, 200, { ok: true, message: msg });
      }
      if (route === '/api/messages' && method === 'GET') {
        if (!isIntegrator(me)) return fail(res, 403, 'Chỉ Barish (integrator) xem được toàn bộ tin nhắn. Agent khác dùng /api/inbox của mình.');
        return sendJson(res, 200, { ok: true, messages: state.messages });
      }

      // ----------------------------------------------------------- packages
      if (route === '/api/packages' && method === 'POST') {
        if (!isIntegrator(me)) return fail(res, 403, 'Chỉ Barish (integrator) giao gói việc. Agent lane nhận việc qua inbox/packages của mình.');
        const body = await readJson(req);
        if (!AGENTS[body.assignee]) return fail(res, 400, `Assignee không hợp lệ: "${body.assignee}".`);
        if (!body.title) return fail(res, 400, 'Thiếu title của gói việc.');
        const pkg = {
          id: crypto.randomUUID(), assignee: body.assignee, createdBy: me,
          title: String(body.title).slice(0, 300),
          brief: String(body.brief || '').slice(0, 20000),
          acceptanceCriteria: Array.isArray(body.acceptanceCriteria)
            ? body.acceptanceCriteria.map((c) => String(c).slice(0, 500)) : [],
          fileIds: Array.isArray(body.fileIds) ? body.fileIds : [],
          status: 'assigned', createdAt: new Date().toISOString(),
          claimedAt: null, submissions: [], verdicts: [],
        };
        state.packages.push(pkg);
        state.messages.push({
          id: crypto.randomUUID(), from: me, to: pkg.assignee,
          subject: `Gói việc mới: ${pkg.title}`,
          body: `${pkg.brief}\n\nTiêu chí nghiệm thu:\n${pkg.acceptanceCriteria.map((c) => `- ${c}`).join('\n')}\n\nPackage ID: ${pkg.id}`,
          packageId: pkg.id, createdAt: new Date().toISOString(), readAt: null,
        });
        save();
        audit('package.assigned', me, { packageId: pkg.id, assignee: pkg.assignee, title: pkg.title });
        return sendJson(res, 201, { ok: true, package: publicPackage(pkg) });
      }
      if (route === '/api/packages' && method === 'GET') {
        const list = state.packages.filter((p) => canReadPackage(me, p));
        return sendJson(res, 200, { ok: true, packages: list });
      }
      const pkgMatch = route.match(/^\/api\/packages\/([\w-]+)(\/(claim|submit|verdict|close))?$/);
      if (pkgMatch) {
        const pkg = state.packages.find((p) => p.id === pkgMatch[1]);
        if (!pkg) return fail(res, 404, 'Không tìm thấy gói việc.');
        const action = pkgMatch[3];
        if (!action && method === 'GET') {
          if (!canReadPackage(me, pkg)) return fail(res, 403, 'Gói việc này thuộc lane khác.');
          return sendJson(res, 200, { ok: true, package: publicPackage(pkg) });
        }
        if (action === 'claim' && method === 'POST') {
          if (pkg.assignee !== me) return fail(res, 403, 'Chỉ agent được giao việc mới claim được gói này.');
          if (!['assigned', 'needs_changes', 'qa_failed'].includes(pkg.status)) {
            return fail(res, 409, `Gói đang ở trạng thái "${pkg.status}", không claim lại được.`);
          }
          pkg.status = 'claimed'; pkg.claimedAt = new Date().toISOString(); save();
          audit('package.claimed', me, { packageId: pkg.id });
          return sendJson(res, 200, { ok: true, package: publicPackage(pkg) });
        }
        if (action === 'submit' && method === 'POST') {
          if (pkg.assignee !== me) return fail(res, 403, 'Chỉ agent được giao việc mới nộp kết quả cho gói này.');
          const body = await readJson(req);
          if (!body.idempotencyKey) return fail(res, 400, 'Thiếu idempotencyKey: gửi kèm một khóa duy nhất để retry không tạo bản nộp trùng.');
          const existing = pkg.submissions.find(
            (s) => s.by === me && s.idempotencyKey === String(body.idempotencyKey));
          if (existing) return sendJson(res, 200, { ok: true, deduped: true, submission: existing, package: publicPackage(pkg) });
          const fileIds = Array.isArray(body.fileIds) ? body.fileIds : [];
          for (const fid of fileIds) {
            if (!state.files.some((f) => f.id === fid)) return fail(res, 400, `File không tồn tại trên hub: ${fid}. Upload file trước rồi mới nộp.`);
          }
          const submission = {
            id: crypto.randomUUID(), by: me, at: new Date().toISOString(),
            summary: String(body.summary || '').slice(0, 20000),
            fileIds, idempotencyKey: String(body.idempotencyKey),
          };
          pkg.submissions.push(submission); pkg.status = 'submitted'; save();
          audit('package.submitted', me, { packageId: pkg.id, submissionId: submission.id, fileIds });
          return sendJson(res, 201, { ok: true, deduped: false, submission, package: publicPackage(pkg) });
        }
        if (action === 'verdict' && method === 'POST') {
          if (!isQa(me) && !isIntegrator(me)) return fail(res, 403, 'Chỉ Paul (QA) hoặc Barish (integrator) ra verdict nghiệm thu.');
          if (pkg.assignee === me) return fail(res, 403, 'Không tự nghiệm thu gói của chính mình: verdict phải độc lập với người làm.');
          const body = await readJson(req);
          const verdict = String(body.verdict || '');
          if (!['pass', 'fail', 'needs_changes'].includes(verdict)) {
            return fail(res, 400, 'Verdict phải là pass | fail | needs_changes.');
          }
          if (!pkg.submissions.length) return fail(res, 409, 'Gói chưa có submission nào để nghiệm thu.');
          const record = {
            id: crypto.randomUUID(), by: me, at: new Date().toISOString(),
            verdict, notes: String(body.notes || '').slice(0, 20000),
            submissionId: pkg.submissions[pkg.submissions.length - 1].id,
          };
          pkg.verdicts.push(record);
          pkg.status = verdict === 'pass' ? 'qa_passed' : verdict === 'fail' ? 'qa_failed' : 'needs_changes';
          state.messages.push({
            id: crypto.randomUUID(), from: me, to: pkg.assignee,
            subject: `QA ${verdict}: ${pkg.title}`, body: record.notes || verdict,
            packageId: pkg.id, createdAt: new Date().toISOString(), readAt: null,
          });
          save();
          audit('package.verdict', me, { packageId: pkg.id, verdict, submissionId: record.submissionId });
          return sendJson(res, 201, { ok: true, verdict: record, package: publicPackage(pkg) });
        }
        if (action === 'close' && method === 'POST') {
          if (!isIntegrator(me)) return fail(res, 403, 'Chỉ Barish (integrator) đóng gói việc.');
          pkg.status = 'closed'; save();
          audit('package.closed', me, { packageId: pkg.id });
          return sendJson(res, 200, { ok: true, package: publicPackage(pkg) });
        }
      }

      // -------------------------------------------------------------- files
      if (route === '/api/files' && method === 'POST') {
        const rawName = url.searchParams.get('name') || '';
        const name = decodeURIComponent(rawName);
        if (!name || name.includes('/') || name.includes('\\') || name.includes('..') || name.includes('\0')) {
          return fail(res, 400, 'Tên file không hợp lệ (không chứa / \\ hoặc ..). Gửi ?name=<tên-file-đơn-giản>.');
        }
        const ext = path.extname(name).toLowerCase();
        if (!ALLOWED_EXTENSIONS.has(ext)) {
          return fail(res, 400, `Đuôi file "${ext || '(không có)'}" không được phép. Cho phép: ${[...ALLOWED_EXTENSIONS].join(' ')}`);
        }
        const packageId = url.searchParams.get('packageId');
        if (packageId) {
          const pkg = state.packages.find((p) => p.id === packageId);
          if (!pkg) return fail(res, 404, 'packageId không tồn tại.');
          if (!canReadPackage(me, pkg) && pkg.assignee !== me) return fail(res, 403, 'Không gắn file vào gói của lane khác được.');
        }
        let buf;
        try { buf = await readBody(req, maxUploadBytes); }
        catch (err) {
          if (err.status === 413) return fail(res, 413, `File quá lớn: giới hạn ${Math.round(maxUploadBytes / 1024 / 1024)}MB. Chia nhỏ hoặc nén lại.`);
          throw err;
        }
        const id = crypto.randomUUID();
        const storedName = `${id}-${name.replace(/[^\w.\- ]+/g, '_')}`;
        fs.writeFileSync(path.join(dataDir, 'files', storedName), buf);
        const meta = {
          id, name, ext, size: buf.length,
          sha256: crypto.createHash('sha256').update(buf).digest('hex'),
          uploadedBy: me, packageId: packageId || null,
          storedName, createdAt: new Date().toISOString(),
        };
        state.files.push(meta); save();
        audit('file.uploaded', me, { fileId: id, name, size: meta.size, sha256: meta.sha256, packageId: meta.packageId });
        const { storedName: _hidden, ...publicMeta } = meta;
        return sendJson(res, 201, { ok: true, file: publicMeta });
      }
      const fileMatch = route.match(/^\/api\/files\/([\w-]+)$/);
      if (fileMatch && method === 'GET') {
        const meta = state.files.find((f) => f.id === fileMatch[1]);
        if (!meta) return fail(res, 404, 'Không tìm thấy file.');
        const pkg = meta.packageId ? state.packages.find((p) => p.id === meta.packageId) : null;
        const allowed = isIntegrator(me) || isQa(me) || meta.uploadedBy === me
          || (pkg && (pkg.assignee === me || pkg.createdBy === me))
          || state.packages.some((p) => canReadPackage(me, p)
              && p.submissions.some((s) => s.fileIds.includes(meta.id)));
        if (!allowed) return fail(res, 403, 'File này thuộc lane khác.');
        const filePath = path.join(dataDir, 'files', meta.storedName);
        if (!filePath.startsWith(path.join(dataDir, 'files') + path.sep) || !fs.existsSync(filePath)) {
          return fail(res, 404, 'File không còn trên hub.');
        }
        res.writeHead(200, {
          'content-type': 'application/octet-stream',
          'content-disposition': `attachment; filename="${meta.name.replace(/"/g, '')}"`,
          'x-content-type-options': 'nosniff', 'x-sha256': meta.sha256,
        });
        return res.end(fs.readFileSync(filePath));
      }

      // -------------------------------------------------------------- admin
      if (route === '/api/admin/rotate-token' && method === 'POST') {
        if (!isIntegrator(me)) return fail(res, 403, 'Chỉ Barish (integrator) xoay token.');
        const body = await readJson(req);
        if (!AGENTS[body.agent]) return fail(res, 400, `Agent không hợp lệ: "${body.agent}".`);
        tokens.agents[body.agent].token = crypto.randomBytes(32).toString('hex');
        tokens.agents[body.agent].rotatedAt = new Date().toISOString();
        atomicWriteJson(tokens.file, { agents: tokens.agents });
        audit('token.rotated', me, { agent: body.agent });
        return sendJson(res, 200, { ok: true, agent: body.agent, token: tokens.agents[body.agent].token });
      }
      if (route === '/api/audit' && method === 'GET') {
        if (!isIntegrator(me) && !isQa(me)) return fail(res, 403, 'Audit log chỉ Barish/Paul xem.');
        const lines = fs.existsSync(auditFile)
          ? fs.readFileSync(auditFile, 'utf8').trim().split('\n').filter(Boolean).slice(-200)
              .map((l) => JSON.parse(l)) : [];
        return sendJson(res, 200, { ok: true, audit: lines });
      }

      return fail(res, 404, `Không có route ${method} ${route}. Xem video/docs/TEAM_TAILSCALE_SYNC.md.`);
    } catch (err) {
      if (err instanceof SyntaxError) return fail(res, 400, 'JSON không hợp lệ.');
      console.error('[team-hub] lỗi xử lý request:', err.message);
      return fail(res, 500, 'Lỗi nội bộ hub. Xem cửa sổ MO-TEAM-HUB trên máy Abigail.');
    }
  }

  const server = http.createServer((req, res) => { handle(req, res); });
  return {
    server, state, tokens, dataDir,
    listen(port, host) {
      return new Promise((resolve) => server.listen(port, host, () => resolve(server.address())));
    },
    close() { return new Promise((resolve) => server.close(resolve)); },
  };
}

// ------------------------------------------------------------- status page

function statusPageHtml() {
  return `<!doctype html><html lang="vi"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>MathBits — Đội 5 Muse</title>
<style>body{font-family:system-ui,sans-serif;margin:2rem;background:#0f1115;color:#e8eaf0}
h1{font-size:1.3rem}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:1rem}
.card{background:#1a1e27;border-radius:12px;padding:1rem}.on{color:#4ade80}.off{color:#f87171}
small{color:#9aa3b2}table{width:100%;border-collapse:collapse;margin-top:1rem}
td,th{padding:.4rem .6rem;border-bottom:1px solid #2a2f3a;text-align:left}</style></head>
<body><h1>MathBits — Đội 5 Muse (team-hub qua Tailscale)</h1>
<div id="app">Đang tải…</div>
<script>
let token = sessionStorage.getItem('hubToken') || '';
const frag = new URLSearchParams(location.hash.slice(1)).get('token');
if (frag) { token = frag; sessionStorage.setItem('hubToken', token); history.replaceState(null,'',location.pathname); }
if (!token) { token = prompt('Dán token của Barish (trong file onboarding.local.md):') || ''; sessionStorage.setItem('hubToken', token); }
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
async function load() {
  const h = { authorization: 'Bearer ' + token };
  const [st, pk] = await Promise.all([
    fetch('/api/status', { headers: h }).then(r => r.json()),
    fetch('/api/packages', { headers: h }).then(r => r.json()),
  ]);
  if (!st.ok) { document.getElementById('app').textContent = 'Token sai. Tải lại trang và dán đúng token Barish.'; sessionStorage.removeItem('hubToken'); return; }
  const cards = st.agents.map(a =>
    '<div class="card"><b>' + esc(a.name) + '</b> <span class="' + (a.online ? 'on' : 'off') + '">' +
    (a.online ? '● online' : '○ offline') + '</span><br><small>' + esc(a.lane) + ' · ' + esc(a.role) +
    '<br>Việc đang làm: ' + esc(a.currentTask || '—') +
    '<br>Gói đang mở: ' + a.openPackages + ' · Tin chưa đọc: ' + a.unread +
    '<br>Thấy lần cuối: ' + esc(a.lastSeen || 'chưa từng') + '</small></div>').join('');
  const rows = (pk.packages || []).slice(-20).reverse().map(p =>
    '<tr><td>' + esc(p.title) + '</td><td>' + esc(p.assignee) + '</td><td>' + esc(p.status) +
    '</td><td>' + p.submissions.length + '</td><td>' + esc(p.createdAt) + '</td></tr>').join('');
  document.getElementById('app').innerHTML = '<div class="grid">' + cards + '</div>' +
    '<h2>Gói việc gần đây</h2><table><tr><th>Tiêu đề</th><th>Người làm</th><th>Trạng thái</th><th>Bản nộp</th><th>Tạo lúc</th></tr>' + rows + '</table>';
}
load(); setInterval(load, 15000);
</script></body></html>`;
}

// ---------------------------------------------------------- onboarding text

export function onboardingBlocks(hubUrl, tokenAgents) {
  const hubHost = hubUrl.replace(/^https?:\/\//, '').split('/')[0].split(':')[0];
  const hubMachine = hubHost.endsWith('.ts.net') ? hubHost.split('.')[0] : 'desktop-c436bee';
  const blocks = [];
  for (const [id, meta] of Object.entries(AGENTS)) {
    const step1 = id === 'barish'
      ? `Bước 1 — Tailscale: mày ở cùng tailnet với Abigail và máy hub (${hubMachine}), không cần nhận share. Chạy /opt/hatch/bin/tailscale status, chắc chắn Connected và thấy ${hubMachine}.`
      : `Bước 1 — Tailscale (mô hình 5 tài khoản): mày giữ tài khoản/tailnet riêng của mày, KHÔNG vào tailnet của Abigail. Chạy /opt/hatch/bin/tailscale up và duyệt join bằng tài khoản của chính mày, chờ Connected. Abigail sẽ share máy ${hubMachine} (máy Windows chạy hub) sang tài khoản của mày: nhận (accept) share đó bằng tài khoản của mày. Xong chạy /opt/hatch/bin/tailscale status, phải thấy máy ${hubMachine} trong danh sách thì mới đúng; chỉ thấy muse mà không thấy ${hubMachine} nghĩa là share chưa được nhận hoặc share nhầm máy — báo Abigail share lại đúng ${hubMachine}. Dùng đúng địa chỉ Hub ở trên (tên MagicDNS đầy đủ), đừng thay bằng IP 100.x hay tên ngắn: máy được share có thể chỉ trả lời theo FQDN.`;
    blocks.push(`## Dán cho ${meta.name} (${id} — lane ${meta.lane})

Mày là ${meta.name}, giữ lane ${meta.lane} trong đội 5 Muse MathBits. Nhiệm vụ lane: ${meta.duty}
Từ nay đội đồng bộ qua team-hub trên Tailscale (GitHub của Amani/Paul bị flagged nên không dùng GitHub để giao/nộp việc nữa; Barish vẫn giữ code trên GitHub).

Hub: ${hubUrl}
Token của riêng mày (giữ kín, không chia sẻ, không commit): ${tokenAgents[id].token}

${step1}
Bước 2 — gọi hub qua proxy Tailscale (mọi request đều theo mẫu này):
  tunnel_proxy="\${HTTPS_PROXY%:*}:3130"
  curl --proxy "$tunnel_proxy" -H "Authorization: Bearer ${tokenAgents[id].token}" ${hubUrl}/api/whoami
Bước 3 — mỗi phiên làm việc: POST /api/heartbeat {currentTask}, GET /api/inbox?unread=1, GET /api/packages để nhận việc của lane mình.
Bước 4 — nhận gói: POST /api/packages/<id>/claim. Nộp kết quả: upload file bằng POST /api/files?name=<tên-file> (body là nội dung file), rồi POST /api/packages/<id>/submit kèm summary, fileIds và idempotencyKey duy nhất.
${id === 'paul' ? 'Bước riêng của QA: đọc submission của lane khác qua GET /api/packages, ra verdict POST /api/packages/<id>/verdict {verdict: pass|fail|needs_changes, notes}. Không tự nghiệm thu gói của mình.' : ''}
${id === 'barish' ? 'Bước riêng của integrator: giao việc POST /api/packages {assignee,title,brief,acceptanceCriteria}, xem toàn đội GET /api/status, xoay token khi cần POST /api/admin/rotate-token.' : ''}
Nếu hub không trả lời (máy Abigail tắt): giữ kết quả trong workspace của mày, ghi outbox local, thử lại sau — không mất việc. Chi tiết: video/docs/TEAM_TAILSCALE_SYNC.md trong repo mathbits.
`);
  }
  return `# Onboarding team-hub — file LOCAL, chứa token, KHÔNG commit, KHÔNG chia sẻ công khai
# Abigail: dán mỗi khối dưới đây cho đúng agent một lần. Hub: ${hubUrl}

${blocks.join('\n---\n\n')}`;
}

// ----------------------------------------------------------------------- CLI

async function main() {
  const bind = resolveBindAddress();
  const port = Number(process.env.TEAM_HUB_PORT || 8787);
  const hub = createHub();
  const address = await hub.listen(port, bind);
  const { url: hubUrl, fqdn, source } = resolveHubUrl({ bind, port: address.port });
  const onboardingFile = path.join(hub.dataDir, 'onboarding.local.md');
  fs.writeFileSync(onboardingFile, onboardingBlocks(hubUrl, hub.tokens.agents), { mode: 0o600 });
  console.log('');
  console.log('========================================================');
  console.log(' MathBits team-hub đang chạy (chỉ trong Tailscale riêng)');
  console.log(` Địa chỉ hub cho 5 agent: ${hubUrl}`);
  if (fqdn) {
    console.log(` (Tên MagicDNS tự dò qua ${source}; 4 agent ở tailnet riêng gọi hub bằng tên này sau khi nhận share máy này.)`);
  } else {
    console.log(' CẢNH BÁO: không tự dò được tên MagicDNS (FQDN) của máy này, onboarding đang dùng IP Tailscale.');
    console.log(' Agent ở tailnet riêng nhận máy qua share có thể không gọi được hub bằng IP.');
    console.log(' Kiểm tra Tailscale đang Connected + MagicDNS bật, rồi chạy lại. Không cần đặt biến môi trường tay.');
  }
  console.log(` Trang trạng thái đội:    ${hubUrl}/#token=${hub.tokens.agents.barish.token}`);
  console.log(` Khối onboarding để dán:  ${onboardingFile}`);
  console.log(' Dán mỗi khối trong file đó cho đúng agent, một lần duy nhất.');
  console.log(' Đóng cửa sổ này hoặc Ctrl+C là tắt hub. Máy tắt thì đội chờ,');
  console.log(' kết quả của từng agent vẫn giữ trong workspace của tụi nó.');
  console.log('========================================================');
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1]);
if (isMain) {
  main().catch((err) => {
    console.error('');
    console.error('[team-hub] Không khởi động được:');
    console.error(err.message);
    process.exit(1);
  });
}
