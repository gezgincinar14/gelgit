// Oda deposu. Üretimde Upstash Redis (REST), yerelde bellek.
const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
const TTL = 60 * 60 * 12;

// Sürüm beklenenle aynıysa yazar; iki kişi aynı anda hamle yaparsa biri yeniden dener.
const CAS = `local h = redis.call('GET', KEYS[1])
local v = h and string.match(h, '^%d+') or '0'
if v ~= ARGV[1] then return 0 end
redis.call('SET', KEYS[1], ARGV[2], 'EX', ARGV[4])
redis.call('SET', KEYS[2], ARGV[3], 'EX', ARGV[4])
return 1`;

function redisStore() {
  const run = async (...cmd) => {
    const r = await fetch(url, {
      method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: JSON.stringify(cmd),
    });
    const j = await r.json();
    if (!r.ok || j.error) throw new Error(`Redis: ${j.error || r.status}`);
    return j.result;
  };
  const keys = (code) => [`gelgit2:${code}:h`, `gelgit2:${code}:r`];
  return {
    head: (code) => run('GET', keys(code)[0]),
    read: async (code) => JSON.parse(await run('GET', keys(code)[1])),
    write: async (code, prev, head, room) =>
      (await run('EVAL', CAS, 2, ...keys(code), String(prev), head, JSON.stringify(room), String(TTL))) === 1,
  };
}

export function memoryStore() {
  const m = new Map();
  return {
    head: async (code) => m.get(code)?.head ?? null,
    read: async (code) => JSON.parse(m.get(code)?.room ?? 'null'),
    write: async (code, prev, head, room) => {
      if (parseInt(m.get(code)?.head ?? '0', 10) !== prev) return false;
      m.set(code, { head, room: JSON.stringify(room) });
      return true;
    },
  };
}

export const envStore = () => (url && token ? redisStore() : null);
