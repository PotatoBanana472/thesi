// Share page: GET /s/:id (rewritten here by vercel.json). Server-rendered so link previews get real OG tags.
// Env: SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY (the same public values the app ships with).
// ponytail: formatRule is a copy of src/rules.ts (this deploys alone from web/); s.test.js fails if they drift.

const DAY = ['', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const TYPE_LABEL = {
  timed: '', metered: 'Meter', permit: 'Permit zone', loading: 'Loading zone', disabled: 'Disabled only',
  no_parking: 'No parking', no_stopping: 'No stopping', clearway: 'Clearway',
};

function formatDays(days) {
  if (days.includes(8)) return `${formatDays(days.filter((x) => x !== 8))} & public hols`;
  const d = [...new Set(days)].sort((a, b) => a - b);
  if (d.length === 7) return 'Every day';
  const contiguous = d.length > 2 && d.every((x, i) => i === 0 || x === d[i - 1] + 1);
  return contiguous ? `${DAY[d[0]]}–${DAY[d[d.length - 1]]}` : d.map((x) => DAY[x]).join(' ');
}

// 12-hour, like the app's default: "7am", "6:30pm", sign end "24:00" = 12am.
function clock(s) {
  const h = Number(s.slice(0, 2)), m = Number(s.slice(3, 5));
  return `${h % 12 || 12}${m ? `:${String(m).padStart(2, '0')}` : ''}${h % 24 < 12 ? 'am' : 'pm'}`;
}

export function formatRule(r) {
  const stay = r.max_stay_min === null ? '' : r.max_stay_min % 60 === 0 ? `${r.max_stay_min / 60}P` : `${r.max_stay_min}min`;
  const time = r.start_time === r.end_time ? 'Anytime' : `${clock(r.start_time)}–${clock(r.end_time)}`;
  return [stay, TYPE_LABEL[r.type], time, formatDays(r.days), r.public_holidays_excepted ? '(not public hols)' : '']
    .filter(Boolean).join(' ');
}

export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const CSS = `
:root{--bg:#F2F1EC;--surface:#FFFFFF;--text:#16181A;--muted:#5C6166;--border:#C9C8C2;--accent:#0B6E75;--no:#B3261E}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--text);font:15px/1.45 -apple-system,system-ui,sans-serif;font-variant-numeric:tabular-nums}
main{max-width:560px;margin:0 auto;padding:16px;display:grid;gap:16px}h1{font-size:28px;margin:8px 0 0;font-weight:600}
.muted{color:var(--muted);font-size:13px}.card{background:var(--surface);border:1px solid var(--border);border-radius:12px;padding:16px;display:grid;gap:8px}
ul{margin:0;padding:0;list-style:none;display:grid;gap:8px}li.no{color:var(--no)}img{width:100%;border-radius:8px}
a.btn{display:block;text-align:center;min-height:48px;line-height:48px;border-radius:12px;background:var(--accent);color:#fff;text-decoration:none;font-weight:600}
a.link{color:var(--accent);display:inline-block;min-height:44px;line-height:44px}`;

function page({ title, body, desc = 'Street parking rules, read off the sign.', image }) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><meta name="description" content="${esc(desc)}">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}">
${image ? `<meta property="og:image" content="${esc(image)}">` : ''}<style>${CSS}</style></head><body><main>${body}</main></body></html>`;
}

export default async function handler(req, res) {
  const id = Number(req.query.id);
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');

  const notFound = () => res.status(404).send(page({ title: 'Spot not found', body: '<h1>Spot not found</h1><p class="muted">It may have been removed.</p>' }));
  if (!Number.isInteger(id) || id <= 0) return notFound();

  let sp;
  try {
    const r = await fetch(`${url}/rest/v1/rpc/get_spot`, {
      method: 'POST', headers: { apikey: key, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_id: id }),
    });
    if (!r.ok) throw new Error(String(r.status));
    sp = await r.json();
  } catch {
    return res.status(502).send(page({ title: 'Try again', body: "<h1>Couldn't load this spot</h1><p class=\"muted\">Try again in a moment.</p>" }));
  }
  if (!sp) return notFound();

  const rules = sp.rules.map((r) => `<li class="${['no_stopping', 'clearway'].includes(r.type) ? 'no' : ''}">${esc(formatRule(r))}</li>`).join('');
  const photo = sp.sign_photo_path ? `${url}/storage/v1/object/public/sign-photos/${sp.sign_photo_path}` : null;
  const desc = sp.rules.map(formatRule).join(' · ') || 'No rules posted yet.';

  res.setHeader('Cache-Control', 's-maxage=60, stale-while-revalidate=300');
  return res.status(200).send(page({
    title: sp.label, desc, image: photo,
    body: `<div><h1>${esc(sp.label)}</h1><div class="muted">~${Number(sp.approx_bays)} bays</div></div>
<section class="card"><strong>Rules on the sign</strong>${rules ? `<ul>${rules}</ul>` : '<p class="muted">No rules posted yet.</p>'}
${photo ? `<img src="${esc(photo)}" alt="Photo of the parking sign">` : ''}</section>
<a class="btn" href="thesi://spot/${id}">Open in the app</a>
<a class="link" href="https://maps.apple.com/?daddr=${Number(sp.lat)},${Number(sp.lng)}">Directions</a>
<p class="muted">${sp.official ? 'Contains City of Melbourne open data (CC BY 4.0). May be out of date.' : 'Posted by drivers.'} Always check the sign on the street; it is the rule that counts.</p>`,
  }));
}
