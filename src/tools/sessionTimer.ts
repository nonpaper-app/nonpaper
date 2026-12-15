import { useCallback, useEffect, useRef, useState } from "react";

/** A writing session against the clock. It measures real time, so a sleeping computer or a hidden tab does not stop it. */
export interface Session {
  minutes: number;
  /** When it runs out (ms); null while paused. */
  until: number | null;
  /** What was left when paused (ms). */
  left: number;
  /** Words of the manuscript when it started. */
  words: number;
}

export const leftOf = (s: Session, now: number) => Math.max(0, s.until === null ? s.left : s.until - now);
export const clock = (ms: number) => {
  const s = Math.ceil(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

export interface SessionTimer {
  session: Session | null;
  left: number;
  done: boolean;
  /** Words added since it started (less than zero after cutting). */
  written: number;
  start: (minutes: number) => void;
  pause: () => void;
  resume: () => void;
  stop: () => void;
}

export function useSessionTimer(words: number): SessionTimer {
  const [session, setSession] = useState<Session | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const count = useRef(words);
  count.current = words;
  const left = session ? leftOf(session, now) : 0;
  const ticking = !!session && session.until !== null && left > 0;
  useEffect(() => {
    if (!ticking) return;
    const id = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(id);
  }, [ticking]);
  // Words are counted up to the bell: what comes after is not part of the session.
  const done = !!session && left === 0;
  const final = useRef(0);
  if (session && !done) final.current = words - session.words;
  const at = () => {
    const t = Date.now();
    setNow(t);
    return t;
  };
  return {
    session,
    left,
    done,
    written: session ? final.current : 0,
    start: useCallback((minutes: number) => {
      const t = at();
      setSession({ minutes, until: t + minutes * 60_000, left: minutes * 60_000, words: count.current });
    }, []),
    pause: useCallback(() => {
      const t = at();
      setSession((s) => s && { ...s, left: leftOf(s, t), until: null });
    }, []),
    resume: useCallback(() => {
      const t = at();
      setSession((s) => s && { ...s, until: t + s.left });
    }, []),
    stop: useCallback(() => setSession(null), []),
  };
}
