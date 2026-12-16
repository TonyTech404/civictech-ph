import { useEffect, useRef, useState } from 'react';

interface TurnstileApi {
  render(container: HTMLElement, options: Record<string, unknown>): string;
  remove(id: string): void;
}
declare global { interface Window { turnstile?: TurnstileApi } }
let loading: Promise<TurnstileApi> | undefined;
function loadWidget(): Promise<TurnstileApi> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  if (!loading) loading = new Promise<TurnstileApi>((resolve, reject) => {
    const script = document.createElement('script');
    const timer = window.setTimeout(() => { script.remove(); reject(new Error('Verification unavailable')); }, 15_000);
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    script.async = true;
    script.onload = () => { clearTimeout(timer); window.turnstile ? resolve(window.turnstile) : reject(new Error('Verification unavailable')); };
    script.onerror = () => { clearTimeout(timer); script.remove(); reject(new Error('Verification unavailable')); };
    document.head.appendChild(script);
  }).catch(error => { loading = undefined; throw error; });
  return loading;
}

export function Turnstile({ action, onToken, resetKey = 0 }: { action: 'contact' | 'newsletter' | 'directory_submit' | 'volunteer'; onToken: (token: string) => void; resetKey?: number }) {
  const container = useRef<HTMLDivElement>(null);
  const callback = useRef(onToken);
  callback.current = onToken;
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let canceled = false;
    let widget: string | undefined;
    let api: TurnstileApi | undefined;
    callback.current('');
    setFailed(false);
    const sitekey = import.meta.env.VITE_TURNSTILE_SITE_KEY;
    if (!sitekey) { setFailed(true); return; }
    loadWidget().then(loaded => {
      if (canceled || !container.current) return;
      api = loaded;
      widget = api.render(container.current, { sitekey, action, theme: 'light', size: 'flexible',
        callback: (token: string) => { callback.current(token); setFailed(false); },
        'expired-callback': () => callback.current(''),
        'error-callback': () => { callback.current(''); setFailed(true); },
        'timeout-callback': () => { callback.current(''); setFailed(true); },
      });
    }).catch(() => { if (!canceled) setFailed(true); });
    return () => { canceled = true; if (widget !== undefined) api?.remove(widget); };
  }, [action, resetKey, retry]);
  return <div style={{ maxWidth: 520, margin: '12px auto', width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center' }}>
    <div ref={container} style={{ width: '100%', display: 'flex', justifyContent: 'center' }} />
    {failed && <p role="alert" style={{ fontSize: 13 }}>Verification could not load. <button type="button" onClick={() => setRetry(value => value + 1)}>Try again</button></p>}
  </div>;
}
