// GET /pay/return — where the bank sends the buyer after the payment page, paid or not (08-payments). Proves
// nothing and changes nothing: only the way back to Telegram.
import type { Context } from "hono";
import { miniAppLink, type Env } from "../../env";
import { escapeHtml, t, type Lang } from "../i18n";

export function payReturnPage(c: Context<{ Bindings: Env }>): Response {
  const lang: Lang = c.req.query("l") === "en" ? "en" : "uk";
  const id = c.req.query("o") ?? "";
  const href = miniAppLink(c.env, /^[A-Za-z0-9-]{1,61}$/.test(id) ? `o_${id}` : undefined);
  const html = `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${t(lang, "pay.return.title")}</title>
<style>
:root{color-scheme:light dark;--bg:#f5f3ee;--text:#1c1f1d;--muted:#5e625e;--cta:#2d4a43;--on-cta:#fff}
@media(prefers-color-scheme:dark){:root{--bg:#0f1a17;--text:#eaf2ee;--muted:#9db1a8;--cta:#a8d5c2;--on-cta:#0d1f18}}
body{margin:0;min-height:100vh;min-height:100dvh;display:flex;align-items:center;justify-content:center;background:var(--bg);color:var(--text);font:17px/1.45 system-ui,sans-serif}
main{max-width:22rem;padding:2rem 1.5rem;text-align:center}
h1{font-size:1.5rem;line-height:1.25;margin:0 0 .75rem}
p{margin:0 0 1.75rem;color:var(--muted)}
a{display:block;padding:1rem 1.5rem;border-radius:12px;background:var(--cta);color:var(--on-cta);font-weight:600;text-decoration:none}
</style>
</head>
<body><main>
<h1>${t(lang, "pay.return.title")}</h1>
<p>${t(lang, "pay.return.text")}</p>
<a href="${escapeHtml(href)}">${t(lang, "pay.return.button")}</a>
</main></body>
</html>`;
  return c.html(html, 200, {
    "Cache-Control": "no-store",
    "Referrer-Policy": "no-referrer",
    "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  });
}
