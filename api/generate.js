// JBR GLOBAL AI - server function (runs on Vercel). The Gemini key is read from
// Vercel Environment Variables and never appears in this file.
const FIREBASE_WEB_API_KEY = "AIzaSyDYuIgroNl0WqGmxrmxRhEoYbmXR-vVR1U"; // public web key
const ALLOWED = [/^https:\/\/hedaytulla20\.github\.io$/, /^https:\/\/[a-z0-9-]+\.vercel\.app$/];
const hits = new Map(); // simple per-user limit (best effort)
const SYSTEM = "You are a web developer inside a code editor. The user gives you their current single-file HTML page and an instruction. Return ONLY the complete updated HTML document, with inline CSS and JavaScript, no explanations and no markdown fences. Keep all existing content, design and behaviour unless the instruction asks to change it. Make it mobile-friendly.";

function cors(req, res) {
  const o = req.headers.origin || "";
  if (ALLOWED.some((r) => r.test(o))) { res.setHeader("Access-Control-Allow-Origin", o); res.setHeader("Vary", "Origin"); }
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
}

async function verify(token) {
  const r = await fetch("https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=" + FIREBASE_WEB_API_KEY, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ idToken: token })
  });
  if (!r.ok) return null;
  const d = await r.json();
  return d.users && d.users[0] ? d.users[0].localId : null;
}

module.exports = async (req, res) => {
  cors(req, res);
  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "POST") return res.status(405).json({ error: "Use POST." });

  const m = /^Bearer (.+)$/.exec(req.headers.authorization || "");
  const uid = m ? await verify(m[1]) : null;
  if (!uid) return res.status(401).json({ error: "Please log in again." });

  const now = Date.now();
  const list = (hits.get(uid) || []).filter((t) => now - t < 3600000);
  if (list.length >= 20) return res.status(429).json({ error: "Limit reached: 20 AI requests per hour." });
  list.push(now); hits.set(uid, list);

  let b = req.body; if (typeof b === "string") { try { b = JSON.parse(b); } catch (e) { b = {}; } }
  b = b || {};
  const ins = String(b.instruction || "").trim(), code = String(b.code || "");
  if (!ins || ins.length > 1500) return res.status(400).json({ error: "Instruction must be 1 to 1500 characters." });
  if (code.length > 120000) return res.status(400).json({ error: "Project file is too large for AI." });

  const key = process.env.GEMINI_API_KEY, model = process.env.GEMINI_MODEL;
  if (!key || !model) return res.status(500).json({ error: "Server is missing GEMINI_API_KEY or GEMINI_MODEL." });

  const kind = b.type === "android" ? "This is a mobile app screen that will run inside an Android WebView." : "This is a website.";
  const text = kind + "\n\nINSTRUCTION:\n" + ins + "\n\nCURRENT FILE:\n" + code;
  let r;
  try {
    r = await fetch("https://generativelanguage.googleapis.com/v1beta/models/" + encodeURIComponent(model) + ":generateContent", {
      method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({ systemInstruction: { parts: [{ text: SYSTEM }] }, contents: [{ role: "user", parts: [{ text }] }], generationConfig: { maxOutputTokens: 16000 } })
    });
  } catch (e) { return res.status(502).json({ error: "Could not reach the AI service." }); }
  if (r.status === 429) return res.status(429).json({ error: "Free AI limit reached. Try again later." });
  if (r.status === 404) return res.status(502).json({ error: "AI model not found. Check GEMINI_MODEL in Vercel." });
  if (!r.ok) return res.status(502).json({ error: "AI service error " + r.status + ". Check GEMINI_MODEL." });

  const d = await r.json();
  let out = ((d.candidates && d.candidates[0] && d.candidates[0].content && d.candidates[0].content.parts) || []).map((p) => p.text || "").join("");
  out = out.replace(/^\s*```(?:html)?\s*/i, "").replace(/\s*```\s*$/, "").trim();
  if (!/<html|<!doctype/i.test(out)) return res.status(502).json({ error: "AI did not return a web page. Try again." });
  return res.status(200).json({ code: out });
};
