// بيكسل فيسبوك وتيك توك. بيتحمّل في صفحة المتجر العامة بس، ومعرّفاته متحقق منها في السيرفر (حروف وأرقام).
/* eslint-disable @typescript-eslint/no-explicit-any */
declare global {
  interface Window { fbq?: any; _fbq?: any; ttq?: any; TiktokAnalyticsObject?: string }
}

let started = "";

function loadFacebook(id: string) {
  const w: any = window;
  if (w.fbq) return;
  const n: any = function (...a: any[]) { n.callMethod ? n.callMethod(...a) : n.queue.push(a); };
  w.fbq = n; w._fbq = n; n.push = n; n.loaded = true; n.version = "2.0"; n.queue = [];
  const s = document.createElement("script");
  s.async = true; s.src = "https://connect.facebook.net/en_US/fbevents.js";
  document.head.appendChild(s);
  n("init", id);
  n("track", "PageView");
}

function loadTikTok(id: string) {
  const w: any = window;
  if (w.ttq && w.ttq._i) return;
  const t = "ttq";
  w.TiktokAnalyticsObject = t;
  const q: any = (w[t] = w[t] || []);
  q.methods = ["page", "track", "identify", "instances", "debug", "on", "off", "once", "ready", "alias", "group", "enableCookie", "disableCookie"];
  q.setAndDefer = (o: any, m: string) => { o[m] = (...a: any[]) => o.push([m, ...a]); };
  q.methods.forEach((m: string) => q.setAndDefer(q, m));
  q.instance = (i: string) => { const e = q._i[i] || []; q.methods.forEach((m: string) => q.setAndDefer(e, m)); return e; };
  q.load = (pid: string, opts?: any) => {
    const src = "https://analytics.tiktok.com/i18n/pixel/events.js";
    q._i = q._i || {}; q._i[pid] = []; q._i[pid]._u = src;
    q._t = q._t || {}; q._t[pid] = +new Date();
    q._o = q._o || {}; q._o[pid] = opts || {};
    const s = document.createElement("script");
    s.async = true; s.src = `${src}?sdkid=${encodeURIComponent(pid)}&lib=${t}`;
    document.head.appendChild(s);
  };
  q.load(id);
  q.page();
}

export function initPixels(fb?: string, tt?: string) {
  const key = `${fb ?? ""}|${tt ?? ""}`;
  if (started === key) return;
  started = key;
  if (fb) loadFacebook(fb);
  if (tt) loadTikTok(tt);
}

type Data = { id?: number; name?: string; value?: number; currency?: string; items?: number };

export function track(event: "ViewContent" | "AddToCart" | "InitiateCheckout" | "Purchase", d: Data = {}) {
  const w: any = window;
  try {
    if (w.fbq) {
      w.fbq("track", event, {
        value: d.value, currency: d.currency, content_name: d.name,
        content_ids: d.id ? [String(d.id)] : undefined, content_type: d.id ? "product" : undefined, num_items: d.items,
      });
    }
    if (w.ttq) {
      // تيك توك بيسمي الشراء CompletePayment
      const name = event === "Purchase" ? "CompletePayment" : event;
      w.ttq.track(name, { value: d.value, currency: d.currency, content_name: d.name, content_id: d.id ? String(d.id) : undefined, content_type: "product" });
    }
  } catch { /* الإعلانات ماينفعش تبوّظ المتجر */ }
}
