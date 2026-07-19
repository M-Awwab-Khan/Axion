import { NextResponse } from "next/server";

const backendUrl =
  process.env.NEXT_PUBLIC_BACKEND_URL ?? "http://localhost:8000";
const widgetOrigin =
  process.env.WIDGET_ORIGIN ?? "http://widgets.localhost:3001";
const parentOrigin =
  process.env.WIDGET_PARENT_ORIGIN ?? "http://localhost:3001";

const csp = [
  "default-src 'none'",
  "script-src 'self' https://cdnjs.cloudflare.com https://cdn.jsdelivr.net https://unpkg.com https://esm.sh 'unsafe-inline'",
  "style-src 'self' https://fonts.googleapis.com 'unsafe-inline'",
  "font-src https://fonts.gstatic.com",
  "img-src 'self' data:",
  "connect-src 'none'",
].join("; ");

const tokens = `:root{--surface-0:transparent;--surface-1:#f5f5f3;--surface-2:#fff;--text-primary:#1e1e1c;--text-secondary:#6b6b66;--text-muted:#9c9c96;--border:#e3e3df;--border-strong:#c4c4be;--radius:8px}@media(prefers-color-scheme:dark){:root{--surface-1:#2a2a28;--surface-2:#323230;--text-primary:#f0efec;--text-secondary:#a8a8a2;--text-muted:#7a7a74;--border:#3f3f3c;--border-strong:#555552}}body{margin:0;padding:1rem;color:var(--text-primary);background:var(--surface-0);font:16px/1.5 system-ui,sans-serif}`;

export async function GET(
  request: Request,
  { params }: { params: Promise<{ widgetId: string }> },
) {
  // Next dev normalizes Request.url to its canonical host; preserve the browser
  // hostname from Host so widgets.localhost works as a separate local origin.
  if (request.headers.get("host") !== new URL(widgetOrigin).host) {
    return new NextResponse("Not found", { status: 404 });
  }
  const { widgetId } = await params;
  const token = new URL(request.url).searchParams.get("token");
  if (!token) return new NextResponse("Missing token", { status: 401 });
  const response = await fetch(
    `${backendUrl}/widgets/${widgetId}/payload?token=${encodeURIComponent(token)}`,
    { cache: "no-store" },
  );
  if (!response.ok)
    return new NextResponse("Widget unavailable", { status: response.status });
  const content = (await response.json()) as { html: string; title: string };
  const bridge = `<script>(function(){const parentOrigin=${JSON.stringify(parentOrigin)};const token=new URLSearchParams(location.search).get('token');function request(type,key,value){return new Promise((resolve,reject)=>{const request_id=crypto.randomUUID();function receive(event){if(event.origin!==parentOrigin||event.data?.token!==token||event.data?.request_id!==request_id)return;window.removeEventListener('message',receive);event.data.type==='widget:storage:result'?resolve(event.data.value):reject(new Error('Widget storage failed'));}window.addEventListener('message',receive);window.parent.postMessage({type,token,key,value,request_id},parentOrigin);});}window.storage={get:key=>request('widget:storage:get',key),set:(key,value)=>request('widget:storage:set',key,value)};window.sendPrompt=text=>window.parent.postMessage({type:'widget:sendPrompt',token,text},parentOrigin);window.addEventListener('message',e=>{if(e.origin===parentOrigin&&e.data?.type==='widget:theme')document.documentElement.dataset.theme=e.data.theme});})();</script>`;
  const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(content.title)}</title><style>${tokens}</style></head><body>${content.html}${bridge}</body></html>`;
  return new NextResponse(html, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Content-Security-Policy": csp,
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
      "Cache-Control": "no-store",
    },
  });
}

function escapeHtml(value: string) {
  return value.replace(
    /[&<>"']/g,
    (character) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        character
      ] ?? character,
  );
}
