import { useEffect, useRef, useState } from "react";
import { api } from "./api";

/* eslint-disable @typescript-eslint/no-explicit-any */
declare global { interface Window { google?: any } }

// زرار "المتابعة بجوجل". مابيظهرش لو GOOGLE_CLIENT_ID مش مضبوط في السيرفر.
export default function GoogleButton({ onToken, text = "continue_with" }: { onToken: (credential: string) => void; text?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const cb = useRef(onToken);
  cb.current = onToken;
  const [clientId, setClientId] = useState("");

  useEffect(() => { api<{ google_client_id: string }>("/auth/config/").then((c) => setClientId(c.google_client_id)).catch(() => setClientId("")); }, []);

  useEffect(() => {
    if (!clientId) return;
    const init = () => {
      if (!box.current || !window.google?.accounts?.id) return;
      window.google.accounts.id.initialize({ client_id: clientId, callback: (r: any) => cb.current(r.credential) });
      window.google.accounts.id.renderButton(box.current, { theme: "outline", size: "large", text, locale: "ar", width: 320 });
    };
    if (window.google?.accounts?.id) { init(); return; }
    const s = document.createElement("script");
    s.src = "https://accounts.google.com/gsi/client";
    s.async = true;
    s.onload = init;
    document.head.appendChild(s);
  }, [clientId, text]);

  if (!clientId) return null;
  return <div ref={box} style={{ display: "flex", justifyContent: "center", margin: ".5rem 0" }} />;
}
