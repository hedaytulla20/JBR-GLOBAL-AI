// JBR GLOBAL AI - serves a published customer website at /site/{name}.
// Pages are stored in Firestore (collection "sites", public read). The page is sent
// inside a CSP sandbox so customer scripts cannot touch the app's login or storage.
const PROJECT = "jbr-global-ai";
const WEB_KEY = "AIzaSyDYuIgroNl0WqGmxrmxRhEoYbmXR-vVR1U"; // public Firebase web key

function page(res, code, title, text) {
  res.status(code).setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  return res.send('<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + title + '</title></head><body style="font-family:system-ui,sans-serif;text-align:center;padding:64px 20px;background:#f4f7fa;color:#0b1b2e"><h1>' + title + '</h1><p>' + text + '</p><p><a href="https://jbr-global-ai.vercel.app/" style="color:#0f9d9a">JBR GLOBAL AI</a></p></body></html>');
}

module.exports = async (req, res) => {
  const name = String((req.query && req.query.u) || "").toLowerCase();
  if (!/^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$/.test(name)) return page(res, 404, "Website not found", "This website address is not valid.");
  let r;
  try {
    r = await fetch("https://firestore.googleapis.com/v1/projects/" + PROJECT + "/databases/(default)/documents/sites/" + encodeURIComponent(name) + "?key=" + WEB_KEY);
  } catch (e) { return page(res, 502, "Temporarily unavailable", "Please try again in a moment."); }
  if (r.status === 404) return page(res, 404, "Website not found", "This website does not exist or was unpublished.");
  if (!r.ok) return page(res, 502, "Temporarily unavailable", "Please try again in a moment.");
  const d = await r.json();
  const html = d && d.fields && d.fields.html && d.fields.html.stringValue;
  if (!html) return page(res, 404, "Website not found", "This website has no content.");
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Content-Security-Policy", "sandbox allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox allow-modals allow-top-navigation-to-custom-protocols");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("Cache-Control", "public, s-maxage=60, stale-while-revalidate=300");
  return res.status(200).send(html);
};
