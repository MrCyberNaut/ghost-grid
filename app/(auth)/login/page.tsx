"use client";
import { useState, useEffect, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

function LoginContent() {
  const [email, setEmail]       = useState("");
  const [password, setPassword] = useState("");
  const [mode, setMode]         = useState<"signin" | "signup">("signin");
  const [loading, setLoading]   = useState(false);
  const [error, setError]       = useState("");
  const [success, setSuccess]   = useState("");
  const [bootPct, setBootPct]   = useState(0);
  const [booted, setBooted]     = useState(false);
  const router      = useRouter();
  const params      = useSearchParams();
  const supabase    = createClient();

  // Boot sequence animation
  useEffect(() => {
    const iv = setInterval(() => {
      setBootPct(p => {
        if (p >= 100) { clearInterval(iv); setBooted(true); return 100; }
        return p + Math.random() * 14 + 5;
      });
    }, 90);
    return () => clearInterval(iv);
  }, []);

  useEffect(() => {
    const errObj = params.get("error");
    if (errObj) {
      if (errObj === "unauthorized") {
        setError("AUTHENTICATION FAILED OR SESSION EXPIRED.");
      } else {
        setError(errObj.toUpperCase());
      }
    }
  }, [params]);

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true); setError(""); setSuccess("");

    let authError;
    if (mode === "signup") {
      const { error, data } = await supabase.auth.signUp({ email, password });
      authError = error;
      if (!authError && data?.user?.identities?.length === 0) {
        authError = new Error("An account with this email already exists so you can't sign up. Please Sign In instead.");
      } else if (!authError) {
        setSuccess("ACCOUNT SUCCESSFULLY CREATED. YOU MAY NOW SIGN IN.");
        setMode("signin");
        setLoading(false);
        setPassword("");
        return;
      }
    } else {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      authError = error;
      if (authError?.message.includes("Invalid login credentials")) {
        authError = new Error("Invalid email or password. If you don't have an account, click 'SIGN UP' below.");
      }
    }

    if (authError) {
      setError(authError.message.toUpperCase());
      setLoading(false);
      return;
    }

    if (mode === "signin") {
      const next = params.get("next") || "/";
      router.push(next);
      router.refresh();
    }
  };

  const handleGoogleLogin = async () => {
    setLoading(true); setError("");
    const { error: authError } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${window.location.origin}/auth/callback`,
      },
    });
    if (authError) {
      setError(authError.message.toUpperCase());
      setLoading(false);
    }
  };

  const STEPS = ["INITIALIZING GHOST·GRID","CALIBRATING ENCRYPTION","LOADING AUTH MODULE","AWAITING LOGIN CREDENTIALS"];
  const step = Math.min(Math.floor((bootPct / 100) * STEPS.length), STEPS.length - 1);

  return (
    <div style={{
      minHeight: "100vh", background: "var(--bg)", display: "flex",
      alignItems: "center", justifyContent: "center", flexDirection: "column",
      fontFamily: "var(--fb)",
    }}>
      {/* Scanlines via body::after, map grid */}
      <div className="map-grid" />
      <div className="hc tl" /><div className="hc tr" />
      <div className="hc bl" /><div className="hc br" />

      {!booted ? (
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 14 }}>
          <div className="glitch" style={{ fontFamily: "var(--ft)", fontSize: 26, fontWeight: 900,
            letterSpacing: ".15em", color: "var(--cyan)" }}>
            GHOST·GRID
          </div>
          <div style={{ fontFamily: "var(--fm)", fontSize: 10, color: "var(--td)", letterSpacing: ".28em", textTransform: "uppercase" }}>
            {STEPS[step]}
          </div>
          <div style={{ width: 280, height: 2, background: "rgba(0,223,196,.1)" }}>
            <div style={{ height: "100%", width: Math.min(bootPct, 100) + "%", background: "var(--cyan)",
              boxShadow: "0 0 8px var(--cyan)", transition: "width .08s" }} />
          </div>
          <div style={{ fontFamily: "var(--fm)", fontSize: 9, color: "rgba(0,223,196,.4)" }}>
            {Math.floor(Math.min(bootPct, 100))}%
          </div>
        </div>
      ) : (
        <div className="fade-up" style={{
          width: 460, border: "1px solid var(--pb)", padding: 40, background: "var(--panel)",
          boxShadow: "0 0 80px rgba(0,223,196,.1)", position: "relative",
        }}>
          {/* Corner decorations */}
          <span style={{ position: "absolute", top: -1, left: -1, width: 20, height: 20,
            borderTop: "2px solid var(--cyan)", borderLeft: "2px solid var(--cyan)", display: "block" }} />
          <span style={{ position: "absolute", bottom: -1, right: -1, width: 20, height: 20,
            borderBottom: "2px solid var(--cyan)", borderRight: "2px solid var(--cyan)", display: "block" }} />

          <div className="glitch" style={{ fontFamily: "var(--ft)", fontSize: 22, fontWeight: 900,
            letterSpacing: ".15em", color: "var(--cyan)", marginBottom: 4 }}>
            GHOST·GRID
          </div>
          <div style={{ fontFamily: "var(--fm)", fontSize: 9, color: "var(--td)", letterSpacing: ".28em",
            marginBottom: 32 }}>
            // END-TO-END ENCRYPTED SECURE CHANNEL //
          </div>

          {error && (
            <div style={{ fontFamily: "var(--fm)", fontSize: 10, color: "var(--red)",
              background: "rgba(239,68,68,.07)", border: "1px solid rgba(239,68,68,.25)",
              padding: "8px 12px", marginBottom: 16, borderRadius: 2, letterSpacing: ".06em" }}>
              ⚠ {error}
            </div>
          )}

          {success && (
            <div style={{ fontFamily: "var(--fm)", fontSize: 10, color: "#10b981",
              background: "rgba(16,185,129,.07)", border: "1px solid rgba(16,185,129,.25)",
              padding: "8px 12px", marginBottom: 16, borderRadius: 2, letterSpacing: ".06em" }}>
              ✓ {success}
            </div>
          )}

          <form onSubmit={handleAuth} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div>
              <div style={{ fontFamily: "var(--fm)", fontSize: 9, color: "var(--td)", letterSpacing: ".2em",
                marginBottom: 5, textTransform: "uppercase" }}>{mode === "signup" ? "NEW EMAIL ADDRESS" : "EMAIL ADDRESS"}</div>
              <input
                type="email" value={email} onChange={e => setEmail(e.target.value)}
                placeholder="you@domain.com" required autoFocus
                className="ghost-input"
              />
            </div>
            <div>
              <div style={{ fontFamily: "var(--fm)", fontSize: 9, color: "var(--td)", letterSpacing: ".2em",
                marginBottom: 5, textTransform: "uppercase" }}>PASSWORD</div>
              <input
                type="password" value={password} onChange={e => setPassword(e.target.value)}
                placeholder="••••••••••••" required
                className="ghost-input"
              />
            </div>
            <button type="submit" disabled={loading}
              style={{
                fontFamily: "var(--fm)", fontSize: 11, letterSpacing: ".2em", padding: "11px 0",
                border: "1px solid var(--cyan)", background: loading ? "rgba(0,223,196,.06)" : "transparent",
                color: "var(--cyan)", cursor: loading ? "wait" : "pointer",
                textTransform: "uppercase", borderRadius: 2, marginTop: 4,
                boxShadow: "0 0 14px rgba(0,223,196,.18)", transition: "all .2s",
              }}
              onMouseEnter={e => { if (!loading) (e.target as HTMLElement).style.background = "rgba(0,223,196,.1)"; }}
              onMouseLeave={e => { if (!loading) (e.target as HTMLElement).style.background = "transparent"; }}>
              {loading ? (mode === "signup" ? "CREATING ACCOUNT..." : "SIGNING IN...") : (mode === "signup" ? "CREATE ACCOUNT →" : "SIGN IN →")}
            </button>

            <div style={{ marginTop: 2, textAlign: "center" }}>
              <button type="button" onClick={() => { setMode(mode === "signin" ? "signup" : "signin"); setError(""); setSuccess(""); }}
                style={{ background: "transparent", border: "none", color: "var(--td)", fontFamily: "var(--fm)", fontSize: 9, cursor: "pointer", letterSpacing: ".1em", textDecoration: "underline", transition: "color .2s" }}
                onMouseEnter={e => (e.target as HTMLElement).style.color = "var(--cyan)"}
                onMouseLeave={e => (e.target as HTMLElement).style.color = "var(--td)"}>
                {mode === "signup" ? "ALREADY HAVE AN ACCOUNT? SIGN IN" : "DON'T HAVE AN ACCOUNT? SIGN UP"}
              </button>
            </div>

            <button type="button" disabled={loading} onClick={handleGoogleLogin}
              style={{
                fontFamily: "var(--fm)", fontSize: 11, letterSpacing: ".2em", padding: "11px 0",
                border: "1px solid var(--td)", background: "rgba(255,255,255,.05)",
                color: "var(--text)", cursor: loading ? "wait" : "pointer",
                textTransform: "uppercase", borderRadius: 2, marginTop: 4,
                transition: "all .2s",
              }}
              onMouseEnter={e => { if (!loading) (e.target as HTMLElement).style.background = "rgba(255,255,255,.1)"; }}
              onMouseLeave={e => { if (!loading) (e.target as HTMLElement).style.background = "rgba(255,255,255,.05)"; }}>
              SIGN IN WITH GOOGLE
            </button>
          </form>

          <div style={{ marginTop: 20, fontFamily: "var(--fm)", fontSize: 9, color: "var(--td)",
            borderTop: "1px solid var(--pb)", paddingTop: 14, lineHeight: 1.7 }}>
            UNAUTHORIZED ACCESS ATTEMPTS ARE LOGGED AND REPORTED.<br />
            THIS SYSTEM IS MONITORED.
          </div>
        </div>
      )}
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div style={{ minHeight: "100vh", background: "var(--bg)" }} />}>
      <LoginContent />
    </Suspense>
  );
}
