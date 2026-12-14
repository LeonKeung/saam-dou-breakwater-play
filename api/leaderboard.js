/**
 * Vercel Serverless: GET/POST /api/leaderboard
 * 密鑰只用 process.env.BLOB_READ_WRITE_TOKEN（唔寫入前端／倉庫明文）
 * 公開回應只有暱稱同分數，唔回傳電郵
 */
const PATHNAME = "pozhen-leaderboard-v1.json";
const TOP_N = 10;
const ALLOW_ORIGIN = [
  "https://leonkeung.github.io",
  "http://127.0.0.1:5173",
  "http://localhost:5173",
  "http://127.0.0.1:4173",
  "http://localhost:4173",
];

function cors(req, res) {
  const origin = req.headers.origin || "";
  if (ALLOW_ORIGIN.includes(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
  } else {
    res.setHeader("Access-Control-Allow-Origin", "https://leonkeung.github.io");
  }
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  res.setHeader("Access-Control-Max-Age", "86400");
  res.setHeader("Cache-Control", "no-store");
}

function normalizeEmail(raw) {
  return String(raw || "").trim().toLowerCase();
}
function normalizeNickname(raw) {
  return String(raw || "").trim().replace(/\s+/g, " ").slice(0, 24);
}
function isValidEmail(e) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) && e.length >= 5 && e.length <= 120;
}

function sortBest(rows) {
  return [...rows].sort((a, b) => (b.score !== a.score ? b.score - a.score : a.updatedAt - b.updatedAt));
}

function publicTop(rows, youEmail) {
  const you = youEmail ? normalizeEmail(youEmail) : "";
  return sortBest(rows)
    .slice(0, TOP_N)
    .map((r, i) => ({
      rank: i + 1,
      nickname: r.nickname,
      score: r.score,
      isYou: !!you && r.email === you,
    }));
}

async function loadRecords(token) {
  const url =
    "https://vercel.com/api/blob?url=" +
    encodeURIComponent("https://blob.vercel-storage.com/" + PATHNAME);
  // Prefer list+download via Blob get by pathname
  const getUrl = "https://blob.vercel-storage.com/" + PATHNAME;
  const res = await fetch(getUrl, {
    method: "GET",
    headers: {
      Authorization: "Bearer " + token,
      "x-api-version": "7",
    },
  });
  if (res.status === 404) return [];
  if (!res.ok) {
    const t = await res.text().catch(() => "");
    throw new Error("blob_get_" + res.status + ":" + t.slice(0, 120));
  }
  const data = await res.json();
  if (!Array.isArray(data.records)) return [];
  return data.records;
}

async function saveRecords(token, records) {
  const body = JSON.stringify({
    updatedAt: Date.now(),
    records,
  });
  const res = await fetch("https://blob.vercel-storage.com/" + PATHNAME, {
    method: "PUT",
    headers: {
      Authorization: "Bearer " + token,
      "x-api-version": "7",
      "x-content-type": "application/json",
      "x-add-random-suffix": "false",
      "x-allow-overwrite": "true",
      "x-access": "private",
    },
    body,
  });
  if (!res.ok) {
    const t = await res.text().catch(() => "");
    throw new Error("blob_put_" + res.status + ":" + t.slice(0, 160));
  }
}

module.exports = async function handler(req, res) {
  cors(req, res);
  if (req.method === "OPTIONS") {
    res.statusCode = 204;
    res.end();
    return;
  }

  const token = process.env.BLOB_READ_WRITE_TOKEN;
  if (!token) {
    res.statusCode = 500;
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.end(JSON.stringify({ ok: false, error: "server_misconfigured" }));
    return;
  }

  try {
    if (req.method === "GET") {
      const you = normalizeEmail((req.query && req.query.you) || "");
      const records = await loadRecords(token);
      res.statusCode = 200;
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.end(
        JSON.stringify({
          ok: true,
          storageScope: "shared",
          rows: publicTop(records, you),
        })
      );
      return;
    }

    if (req.method === "POST") {
      let body = req.body;
      if (typeof body === "string") {
        try {
          body = JSON.parse(body);
        } catch {
          body = {};
        }
      }
      body = body || {};
      const email = normalizeEmail(body.email);
      const nickname = normalizeNickname(body.nickname);
      const score = Math.max(0, Math.round(Number(body.score) || 0));
      if (!isValidEmail(email) || !nickname) {
        res.statusCode = 400;
        res.setHeader("Content-Type", "application/json; charset=utf-8");
        res.end(JSON.stringify({ ok: false, error: "invalid_player" }));
        return;
      }
      const records = await loadRecords(token);
      const now = Date.now();
      const idx = records.findIndex((r) => r.email === email);
      if (idx >= 0) {
        const prev = records[idx];
        records[idx] = {
          email,
          nickname,
          score: Math.max(prev.score || 0, score),
          updatedAt: score >= (prev.score || 0) ? now : prev.updatedAt || now,
        };
      } else {
        records.push({ email, nickname, score, updatedAt: now });
      }
      await saveRecords(token, records);
      const sorted = sortBest(records);
      const best = sorted.find((r) => r.email === email)?.score ?? score;
      const rankIdx = sorted.findIndex((r) => r.email === email);
      const rank = rankIdx >= 0 ? rankIdx + 1 : null;
      const enteredTop10 = rank !== null && rank <= TOP_N;
      res.statusCode = 200;
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.end(
        JSON.stringify({
          ok: true,
          storageScope: "shared",
          enteredTop10,
          rank: enteredTop10 ? rank : null,
          bestScore: best,
          rows: publicTop(records, email),
        })
      );
      return;
    }

    res.statusCode = 405;
    res.end(JSON.stringify({ ok: false, error: "method" }));
  } catch (err) {
    res.statusCode = 500;
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.end(
      JSON.stringify({
        ok: false,
        error: "server_error",
        detail: String(err && err.message ? err.message : err).slice(0, 160),
      })
    );
  }
};
