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
// Bảo mật mặc định (chế độ chạy thật qua MO-TEAM-HUB.bat):
// - Hub chỉ bind loopback 127.0.0.1. Tailscale Serve đứng trước hub, cấp
//   HTTPS trên tên MagicDNS đầy đủ và gắn header Tailscale-User-Login sau
//   khi đã gỡ mọi header danh tính client tự gửi. Không token dán qua chat,
//   không credential trong lệnh shell của agent.
// - Lần đầu một tài khoản Tailscale gọi hub, hub ghi claim chờ duyệt;
//   Abigail duyệt gắn tài khoản đó vào đúng agent/lane trên trang local,
//   các lần sau danh tính tự nhận. Barish (integrator) duyệt được claim của
//   4 lane còn lại sau khi claim của chính Barish đã được Abigail duyệt.
// - Chế độ token cũ chỉ còn cho test/dev khi createHub() được gọi trực tiếp;
//   CLI chạy thật luôn dùng authMode 'serve' và từ chối bearer token.
// - Danh tính lấy từ Tailscale Serve; trường from/sender client gửi lên bị
//   bỏ qua, không giả danh nhau được.

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { execFileSync, spawn } from 'node:child_process';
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

// ------------------------------------------------- danh tính Tailscale Serve
//
// Serve chỉ gắn Tailscale-User-Login cho request đi qua Serve (kể cả người
// được share máy từ tailnet khác) và gỡ header client tự gửi. Vì vậy hub
// chỉ tin header này khi backend bind loopback: máy khác không gọi thẳng
// backend được để tự viết header. Mapping login -> agent nằm local trong
// data/identities.local.json (gitignored), không chứa secret.

export function normalizeLogin(value) {
  if (typeof value !== 'string') return null;
  const login = value.trim().toLowerCase();
  if (!login || login.length > 254 || !/^[a-z0-9._%+\-@]+$/.test(login)) return null;
  return login;
}

export function isLoopbackAddress(addr) {
  return addr === '127.0.0.1' || addr === '::1' || addr === '::ffff:127.0.0.1';
}

function loadIdentities(dataDir, seed = {}) {
  fs.mkdirSync(dataDir, { recursive: true });
  const file = path.join(dataDir, 'identities.local.json');
  let stored = { agents: {}, pending: {} };
  if (fs.existsSync(file)) {
    const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
    stored = { agents: parsed.agents || {}, pending: parsed.pending || {} };
  }
  let changed = false;
  for (const [login, agent] of Object.entries(seed || {})) {
    const normalized = normalizeLogin(login);
    if (normalized && AGENTS[agent] && stored.agents[normalized] !== agent) {
      stored.agents[normalized] = agent;
      delete stored.pending[normalized];
      changed = true;
    }
  }
  if (changed) atomicWriteJson(file, stored);
  return { file, agents: stored.agents, pending: stored.pending };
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

  const authMode = options.authMode || 'token';
  if (!['token', 'serve'].includes(authMode)) throw new Error(`authMode không hợp lệ: ${authMode}`);
  const tokens = authMode === 'serve' ? { file: null, agents: {} } : ensureTokens(dataDir);
  const identities = loadIdentities(dataDir, options.identityMap);
  const state = loadState(dataDir);
  const stateFile = path.join(dataDir, 'state.json');
  const auditFile = path.join(dataDir, 'audit.log');

  const save = () => atomicWriteJson(stateFile, state);
  const saveIdentities = () => atomicWriteJson(identities.file,
    { agents: identities.agents, pending: identities.pending });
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

    let me = null;
    if (authMode === 'serve') {
      const login = normalizeLogin(req.headers['tailscale-user-login']);
      const origin = req.headers.origin;
      let originOk = true;
      if (origin) {
        try { originOk = new URL(origin).host === req.headers.host; } catch { originOk = false; }
      }
      // Trang trạng thái mở trực tiếp trên máy Abigail (loopback, không qua
      // Serve nên không có header danh tính) là admin local. Header tùy biến
      // x-team-hub-admin buộc trình duyệt cross-site phải preflight CORS;
      // hub không trả CORS nên trang lạ không gọi được endpoint này.
      const localAdmin = !login && isLoopbackAddress(req.socket.remoteAddress)
        && req.headers['x-team-hub-admin'] === '1' && originOk;
      if (login && AGENTS[identities.agents[login]]) {
        me = identities.agents[login];
      } else if (localAdmin) {
        me = 'barish';
      } else if (login) {
        const requestedAgent = AGENTS[url.searchParams.get('agent')]
          ? url.searchParams.get('agent') : null;
        const existing = identities.pending[login];
        if (!existing && Object.keys(identities.pending).length >= 20) {
          return fail(res, 403, 'Quá nhiều claim danh tính đang chờ. Abigail kiểm tra trang trạng thái local của hub trước.');
        }
        const now = new Date().toISOString();
        identities.pending[login] = {
          login,
          name: String(req.headers['tailscale-user-name'] || '').slice(0, 120),
          requestedAgent: requestedAgent || existing?.requestedAgent || null,
          firstSeen: existing?.firstSeen || now,
          lastSeen: now,
        };
        saveIdentities();
        if (!existing || (requestedAgent && existing.requestedAgent !== requestedAgent)) {
          audit('identity.claimed', 'pending', { login, requestedAgent: identities.pending[login].requestedAgent });
        }
        return sendJson(res, 403, {
          ok: false, code: 'identity_pending', login,
          requestedAgent: identities.pending[login].requestedAgent,
          error: 'Tài khoản Tailscale này chưa được gắn vào agent nào. Claim đã ghi nhận: '
            + 'Abigail duyệt trên trang trạng thái local của hub (hoặc Barish duyệt sau khi đã vào được), rồi gọi lại.',
        });
      } else {
        return fail(res, 401, 'Hub chỉ nhận request qua Tailscale Serve (header danh tính Tailscale-User-Login). '
          + 'Gọi địa chỉ https://<FQDN-hub>:8443 trong khối onboarding, không gọi thẳng backend.');
      }
    } else {
      const auth = /^Bearer\s+(.+)$/i.exec(req.headers.authorization || '');
      me = identifyAgent(tokens.agents, auth?.[1]?.trim());
      if (!me) return fail(res, 401, 'Thiếu hoặc sai token. Dùng Authorization: Bearer <token của chính agent>.');
    }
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
      if (route === '/api/admin/claims' && method === 'GET') {
        if (!isIntegrator(me)) return fail(res, 403, 'Chỉ Barish (integrator) xem claim danh tính.');
        return sendJson(res, 200, {
          ok: true,
          mapped: Object.entries(identities.agents).map(([login, agent]) => ({ login, agent })),
          pending: Object.values(identities.pending),
        });
      }
      if (route === '/api/admin/claims/approve' && method === 'POST') {
        if (!isIntegrator(me)) return fail(res, 403, 'Chỉ Barish (integrator) duyệt claim danh tính.');
        const body = await readJson(req);
        const login = normalizeLogin(body.login);
        const agent = String(body.agent || '');
        if (!login || !AGENTS[agent]) return fail(res, 400, 'Cần login Tailscale hợp lệ và agent thuộc đội 5 Muse.');
        if (!identities.pending[login] && identities.agents[login] !== agent) {
          return fail(res, 404, 'Không có claim đang chờ cho tài khoản này. Agent gọi /api/whoami?agent=<id> trước để tạo claim.');
        }
        const takenBy = Object.entries(identities.agents)
          .find(([otherLogin, mappedAgent]) => mappedAgent === agent && otherLogin !== login);
        if (takenBy) {
          return fail(res, 409, `Agent ${agent} đã gắn với một tài khoản Tailscale khác. Kiểm tra claim trước khi gắn lại.`);
        }
        identities.agents[login] = agent;
        delete identities.pending[login];
        saveIdentities();
        audit('identity.approved', me, { login, agent });
        return sendJson(res, 200, { ok: true, login, agent });
      }
      if (route === '/api/admin/claims/reject' && method === 'POST') {
        if (!isIntegrator(me)) return fail(res, 403, 'Chỉ Barish (integrator) từ chối claim danh tính.');
        const body = await readJson(req);
        const login = normalizeLogin(body.login);
        if (!login || !identities.pending[login]) return fail(res, 404, 'Không có claim đang chờ cho tài khoản này.');
        delete identities.pending[login];
        saveIdentities();
        audit('identity.rejected', me, { login });
        return sendJson(res, 200, { ok: true, login });
      }
      if (route === '/api/admin/rotate-token' && method === 'POST') {
        if (authMode === 'serve') {
          return fail(res, 410, 'Hub đang dùng danh tính Tailscale Serve, không còn token để xoay.');
        }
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
    server, state, tokens, identities, authMode, dataDir,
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
td,th{padding:.4rem .6rem;border-bottom:1px solid #2a2f3a;text-align:left}
button,select{background:#232936;color:#e8eaf0;border:1px solid #39415a;border-radius:8px;padding:.35rem .6rem}
.claim{background:#262019;border:1px solid #6b5320;border-radius:12px;padding:1rem;margin:.6rem 0}</style></head>
<body><h1>MathBits — Đội 5 Muse (team-hub qua Tailscale)</h1>
<div id="app">Đang tải…</div>
<script>
const AGENT_IDS = ['thao','barish','amani','vuong','paul'];
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
async function api(path, options = {}) {
  const res = await fetch(path, { ...options, headers: { 'x-team-hub-admin': '1', ...(options.headers || {}) } });
  return res.json();
}
async function approveClaim(login) {
  const select = document.querySelector('select[data-login="' + CSS.escape(login) + '"]');
  const agent = select ? select.value : '';
  const out = await api('/api/admin/claims/approve', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ login, agent }),
  });
  if (!out.ok) alert(out.error || 'Duyệt claim thất bại');
  load();
}
async function rejectClaim(login) {
  const out = await api('/api/admin/claims/reject', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ login }),
  });
  if (!out.ok) alert(out.error || 'Từ chối claim thất bại');
  load();
}
async function load() {
  const [st, pk, claims] = await Promise.all([
    api('/api/status'), api('/api/packages'), api('/api/admin/claims'),
  ]);
  if (!st.ok) {
    document.getElementById('app').textContent = st.error
      || 'Chưa vào được hub. Mở trang này trực tiếp trên máy Abigail hoặc qua địa chỉ HTTPS Tailscale Serve.';
    return;
  }
  const cards = st.agents.map(a =>
    '<div class="card"><b>' + esc(a.name) + '</b> <span class="' + (a.online ? 'on' : 'off') + '">' +
    (a.online ? '● online' : '○ offline') + '</span><br><small>' + esc(a.lane) + ' · ' + esc(a.role) +
    '<br>Việc đang làm: ' + esc(a.currentTask || '—') +
    '<br>Gói đang mở: ' + a.openPackages + ' · Tin chưa đọc: ' + a.unread +
    '<br>Thấy lần cuối: ' + esc(a.lastSeen || 'chưa từng') + '</small></div>').join('');
  let claimsHtml = '';
  if (claims.ok && claims.pending.length) {
    claimsHtml = '<h2>Claim danh tính chờ duyệt</h2>' + claims.pending.map(c => {
      const options = AGENT_IDS.map(id =>
        '<option value="' + id + '"' + (id === c.requestedAgent ? ' selected' : '') + '>' + id + '</option>').join('');
      return '<div class="claim"><b>' + esc(c.login) + '</b>' +
        (c.name ? ' <small>(' + esc(c.name) + ')</small>' : '') +
        '<br><small>Xin vào lane: ' + esc(c.requestedAgent || 'chưa khai') +
        ' · thấy lần cuối: ' + esc(c.lastSeen) + '</small><br>' +
        '<select data-login="' + esc(c.login) + '">' + options + '</select> ' +
        '<button type="button" data-action="approve-claim" data-login="' + esc(c.login) + '">Duyệt gắn agent</button> ' +
        '<button type="button" data-action="reject-claim" data-login="' + esc(c.login) + '">Từ chối</button></div>';
    }).join('');
  }
  const rows = (pk.packages || []).slice(-20).reverse().map(p =>
    '<tr><td>' + esc(p.title) + '</td><td>' + esc(p.assignee) + '</td><td>' + esc(p.status) +
    '</td><td>' + p.submissions.length + '</td><td>' + esc(p.createdAt) + '</td></tr>').join('');
  document.getElementById('app').innerHTML = claimsHtml + '<div class="grid">' + cards + '</div>' +
    '<h2>Gói việc gần đây</h2><table><tr><th>Tiêu đề</th><th>Người làm</th><th>Trạng thái</th><th>Bản nộp</th><th>Tạo lúc</th></tr>' + rows + '</table>';
}
document.getElementById('app').addEventListener('click', (event) => {
  const button = event.target.closest('button[data-action]');
  if (!button) return;
  const login = button.dataset.login;
  if (button.dataset.action === 'approve-claim') approveClaim(login);
  else if (button.dataset.action === 'reject-claim') rejectClaim(login);
});
load(); setInterval(load, 15000);
</script></body></html>`;
}

// ---------------------------------------------------------- onboarding text

export function onboardingBlocks(hubUrl) {
  const hubHost = hubUrl.replace(/^https?:\/\//, '').split('/')[0].split(':')[0];
  const hubMachine = hubHost.endsWith('.ts.net') ? hubHost.split('.')[0] : 'desktop-c436bee';
  const blocks = [];
  for (const [id, meta] of Object.entries(AGENTS)) {
    const step1 = id === 'barish'
      ? `Bước 1 — Tailscale: mày ở cùng tailnet với Abigail và máy hub (${hubMachine}), không cần nhận share. Chạy /opt/hatch/bin/tailscale status, chắc chắn Connected và thấy ${hubMachine}.`
      : `Bước 1 — Tailscale (mô hình 5 tài khoản): mày giữ tài khoản/tailnet riêng của mày, KHÔNG vào tailnet của Abigail. Chạy /opt/hatch/bin/tailscale up và duyệt join bằng tài khoản của chính mày, chờ Connected. Abigail sẽ share máy ${hubMachine} (máy Windows chạy hub) sang tài khoản của mày: nhận (accept) share đó bằng tài khoản của mày. Xong chạy /opt/hatch/bin/tailscale status, phải thấy máy ${hubMachine} trong danh sách thì mới đúng; chỉ thấy muse mà không thấy ${hubMachine} nghĩa là share chưa được nhận hoặc share nhầm máy — báo Abigail share lại đúng ${hubMachine}. Dùng đúng địa chỉ Hub ở trên (HTTPS + tên MagicDNS đầy đủ), đừng thay bằng IP 100.x hay tên ngắn: máy được share có thể chỉ trả lời theo FQDN, và danh tính Tailscale Serve chỉ gắn trên địa chỉ HTTPS đó.`;
    blocks.push(`## Dán cho ${meta.name} (${id} — lane ${meta.lane})

Mày là ${meta.name}, giữ lane ${meta.lane} trong đội 5 Muse MathBits. Nhiệm vụ lane: ${meta.duty}
Từ nay đội đồng bộ qua team-hub trên Tailscale (GitHub của Amani/Paul bị flagged nên không dùng GitHub để giao/nộp việc nữa; Barish vẫn giữ code trên GitHub).

Hub: ${hubUrl}
Không có token: danh tính của mày là chính tài khoản Tailscale của mày, do Tailscale Serve xác thực. Đừng xin, đừng dán, đừng lưu token/credential nào cho hub.

${step1}
Bước 2 — gọi hub qua proxy Tailscale (mọi request đều theo mẫu này, không header Authorization):
  tunnel_proxy="\${HTTPS_PROXY%:*}:3130"
  curl --proxy "$tunnel_proxy" "${hubUrl}/api/whoami?agent=${id}"
  Lần đầu hub trả 403 identity_pending là đúng quy trình: claim của tài khoản Tailscale của mày đã ghi nhận, chờ Abigail duyệt gắn vào agent ${id} trên trang trạng thái local của hub${id === 'barish' ? '' : ' (hoặc Barish duyệt sau khi Barish đã vào được hub)'}. Báo Abigail/Barish là claim đã sẵn sàng, được duyệt xong gọi lại lệnh trên phải trả agent=${id}.
Bước 3 — mỗi phiên làm việc: POST /api/heartbeat {currentTask}, GET /api/inbox?unread=1, GET /api/packages để nhận việc của lane mình.
Bước 4 — nhận gói: POST /api/packages/<id>/claim. Nộp kết quả: upload file bằng POST /api/files?name=<tên-file> (body là nội dung file), rồi POST /api/packages/<id>/submit kèm summary, fileIds và idempotencyKey duy nhất.
${id === 'paul' ? 'Bước riêng của QA: đọc submission của lane khác qua GET /api/packages, ra verdict POST /api/packages/<id>/verdict {verdict: pass|fail|needs_changes, notes}. Không tự nghiệm thu gói của mình.' : ''}
${id === 'barish' ? 'Bước riêng của integrator: giao việc POST /api/packages {assignee,title,brief,acceptanceCriteria}, xem toàn đội GET /api/status, duyệt claim danh tính của 4 lane còn lại qua GET /api/admin/claims rồi POST /api/admin/claims/approve {login, agent} sau khi đối chiếu đúng tài khoản của từng đứa với Abigail.' : ''}
Nếu hub không trả lời (máy Abigail tắt): giữ kết quả trong workspace của mày, ghi outbox local, thử lại sau — không mất việc. Chi tiết: video/docs/TEAM_TAILSCALE_SYNC.md trong repo mathbits.
`);
  }
  return `# Onboarding team-hub — không chứa token/secret
# Abigail: dán mỗi khối dưới đây cho đúng agent một lần. Hub: ${hubUrl}
# Danh tính do Tailscale Serve xác thực; claim lần đầu chờ duyệt gắn agent.

${blocks.join('\n---\n\n')}`;
}

export function resolveServeHubUrl({ fqdn, httpsPort = 8443 }) {
  const normalized = normalizeFqdn(fqdn || '');
  if (!normalized) return null;
  return `https://${normalized}:${httpsPort}`;
}

export function tailscaleServeArgs({ httpsPort = 8443, backendPort = 8787 } = {}) {
  return ['serve', `--https=${httpsPort}`, `http://127.0.0.1:${backendPort}`];
}

function tailscaleBinCandidates() {
  return process.platform === 'win32'
    ? ['tailscale', 'C:\\Program Files\\Tailscale\\tailscale.exe']
    : ['tailscale'];
}

function startTailscaleServe({ httpsPort, backendPort }) {
  const args = tailscaleServeArgs({ httpsPort, backendPort });
  return new Promise((resolve, reject) => {
    let settled = false;
    const tryBin = (index) => {
      const bin = tailscaleBinCandidates()[index];
      if (!bin) {
        if (!settled) { settled = true; reject(new Error('Không chạy được Tailscale CLI để bật Serve HTTPS. Kiểm tra Tailscale đã cài và Connected trên máy Abigail.')); }
        return;
      }
      const child = spawn(bin, args, { windowsHide: true });
      child.stdout?.on('data', (chunk) => process.stdout.write(`[tailscale serve] ${chunk}`));
      child.stderr?.on('data', (chunk) => process.stderr.write(`[tailscale serve] ${chunk}`));
      child.once('error', () => { if (!settled) tryBin(index + 1); });
      child.once('spawn', () => { if (!settled) { settled = true; resolve(child); } });
    };
    tryBin(0);
  });
}

// ----------------------------------------------------------------------- CLI

async function main() {
  const backendPort = Number(process.env.TEAM_HUB_PORT || 8787);
  const httpsPort = Number(process.env.TEAM_HUB_HTTPS_PORT || 8443);
  if (!Number.isInteger(backendPort) || backendPort < 1 || backendPort > 65535
      || !Number.isInteger(httpsPort) || httpsPort < 1 || httpsPort > 65535) {
    throw new Error('TEAM_HUB_PORT / TEAM_HUB_HTTPS_PORT phải là cổng TCP hợp lệ.');
  }
  const { fqdn, source } = detectMagicDnsFqdn();
  const hubUrl = resolveServeHubUrl({ fqdn, httpsPort });
  if (!hubUrl) {
    throw new Error('Không dò được tên MagicDNS đầy đủ (FQDN) của máy này nên không bật được Tailscale Serve HTTPS. '
      + 'Kiểm tra Tailscale đang Connected bằng tài khoản của Abigail và MagicDNS đang bật, rồi chạy lại MO-TEAM-HUB.bat. '
      + 'Hub cố ý không rơi về HTTP/token.');
  }
  const hub = createHub({ authMode: 'serve' });
  await hub.listen(backendPort, '127.0.0.1');
  let serveChild;
  try {
    serveChild = await startTailscaleServe({ httpsPort, backendPort });
  } catch (err) {
    await hub.close();
    throw err;
  }
  const onboardingFile = path.join(hub.dataDir, 'onboarding.local.md');
  fs.writeFileSync(onboardingFile, onboardingBlocks(hubUrl), { mode: 0o600 });
  console.log('');
  console.log('========================================================');
  console.log(' MathBits team-hub đang chạy qua Tailscale Serve HTTPS');
  console.log(` Địa chỉ hub cho 5 agent: ${hubUrl}`);
  console.log(` (Tên MagicDNS tự dò qua ${source}; backend chỉ nghe 127.0.0.1:${backendPort} trên máy này.)`);
  console.log(` Trang trạng thái + duyệt claim trên máy Abigail: http://127.0.0.1:${backendPort}/`);
  console.log(` Khối onboarding để dán (không chứa token): ${onboardingFile}`);
  console.log(' Lần đầu bật HTTPS, Tailscale có thể in link yêu cầu bật HTTPS certificates');
  console.log(' cho tailnet: mở link đó, duyệt bằng tài khoản của Abigail, Serve sẽ chạy tiếp.');
  console.log(' Mỗi agent gọi /api/whoami?agent=<id> một lần để tạo claim; Abigail duyệt');
  console.log(' claim của Barish trên trang local, Barish duyệt tiếp 4 lane còn lại.');
  console.log(' Đóng cửa sổ này hoặc Ctrl+C là tắt hub và Serve. Máy tắt thì đội chờ,');
  console.log(' kết quả của từng agent vẫn giữ trong workspace của tụi nó.');
  console.log('========================================================');

  let shuttingDown = false;
  const shutdown = async (code = 0) => {
    if (shuttingDown) return;
    shuttingDown = true;
    try { serveChild.kill(); } catch { /* Serve đã dừng */ }
    await hub.close();
    process.exit(code);
  };
  process.once('SIGINT', () => shutdown(0));
  process.once('SIGTERM', () => shutdown(0));
  serveChild.once('exit', (code) => {
    if (!shuttingDown) {
      console.error(`[team-hub] Tailscale Serve đã dừng (mã ${code ?? 'không rõ'}), hub tắt theo để không báo sẵn sàng giả.`);
      shutdown(code || 1);
    }
  });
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
