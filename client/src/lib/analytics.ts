/* Beacon self-hosted Umami (Dec 20, 2026). Cookieless. Queues events until the tracker script is ready. */
type Umami = { track: (name: string, data?: Record<string, unknown>) => unknown };
declare global { interface Window { umami?: Umami } }

export function trackEvent(name: string, data?: Record<string, unknown>) {
  if (typeof window === "undefined") return;
  const send = () => {
    try { window.umami?.track(name, data); } catch { /* analytics must never break checkout */ }
  };
  if (window.umami?.track) { send(); return; }
  let tries = 0;
  const timer = window.setInterval(() => {
    if (window.umami?.track) { window.clearInterval(timer); send(); }
    else if (++tries > 40) window.clearInterval(timer);
  }, 250);
}
