"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";

type Mode = "login" | "register" | "verify" | "forgot" | "reset";

export default function AccountPage() {
  const [mode, setMode] = useState<Mode>("register");
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [otp, setOtp] = useState("");
  const [adultConfirmed, setAdultConfirmed] = useState(false);
  const [acceptedPolicies, setAcceptedPolicies] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setNotice("");
    setError("");
    let endpoint = "";
    let payload: Record<string, unknown> = { email };
    if (mode === "register") {
      endpoint = "/api/auth/register";
      payload = { email, displayName, password, confirmPassword, adultConfirmed, acceptedPolicies };
    } else if (mode === "verify") {
      endpoint = "/api/auth/verify-email";
      payload = { email, otp };
    } else if (mode === "login") {
      endpoint = "/api/auth/login";
      payload = { email, password };
    } else if (mode === "forgot") {
      endpoint = "/api/auth/forgot-password";
      payload = { email };
    } else {
      endpoint = "/api/auth/reset-password";
      payload = { email, otp, password, confirmPassword };
    }

    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message ?? "Something went wrong.");
      setNotice(result.message ?? "Done.");
      if (mode === "register") setMode("verify");
      if (mode === "verify") { setMode("login"); setOtp(""); setPassword(""); setConfirmPassword(""); }
      if (mode === "forgot") setMode("reset");
      if (mode === "reset") { setMode("login"); setOtp(""); setPassword(""); setConfirmPassword(""); }
      if (mode === "login") window.location.assign("/"+window.location.hash);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Request failed.");
    } finally {
      setBusy(false);
    }
  }

  const title = mode === "register" ? "Create your account" : mode === "verify" ? "Verify your email" : mode === "forgot" ? "Recover your account" : mode === "reset" ? "Set a new password" : "Welcome back";
  const subtitle = mode === "register" ? "Join the BDGRAM universe." : mode === "verify" ? "Enter the six-digit code sent to your email." : mode === "forgot" || mode === "reset" ? "Secure account recovery." : "Sign in with your email and password.";

  return (
    <main className="site">
      <header className="topbar">
        <Link className="brand" href="/"><span className="brand-mark">B</span> BDGRAM</Link>
        <div className="nav-actions"><span className="status"><i/> ACCOUNT SECURITY</span><Link className="switch-note" href="/">Back to preview</Link></div>
      </header>
      <section className="hero" style={{ gridTemplateColumns: "minmax(0,1fr) minmax(320px,440px)" }}>
        <div className="hero-copy">
          <p className="eyebrow">ONE APP. MANY WORLDS.</p>
          <h1>Your world.<br/><span>Your BDGRAM.</span></h1>
          <p className="hero-description">One account for conversations, communities and your digital universe.</p>
          <div className="feature-pills"><span>🔐 Secure account</span><span>🌙 BDGRAM Moon</span><span>💎 Collectibles</span></div>
          <p className="hero-footnote">Registration is restricted to adults 18 and older.</p>
        </div>
        <div className="auth-wrap">
          <div className="auth-card">
            <div className="card-heading"><div className="mini-mark">B</div><div><p className="kicker">BDGRAM ACCOUNT</p><h2>{title}</h2></div></div>
            <p className="hero-description" style={{fontSize:12,marginTop:-12,marginBottom:18}}>{subtitle}</p>
            {(mode === "login" || mode === "register") && (
              <div className="mode-switch">
                <button type="button" className={mode === "login" ? "active" : ""} onClick={() => {setMode("login");setNotice("");setError("");}}>Login</button>
                <button type="button" className={mode === "register" ? "active" : ""} onClick={() => {setMode("register");setNotice("");setError("");}}>Register</button>
              </div>
            )}
            <form onSubmit={submit}>
              {mode === "register" && <label>Display name<input required minLength={2} maxLength={60} value={displayName} onChange={e=>setDisplayName(e.target.value)} placeholder="Your name"/></label>}
              {mode !== "verify" && <label>Email address<input required type="email" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@example.com"/></label>}
              {mode === "verify" && <label>Six-digit email code<input required inputMode="numeric" pattern="[0-9]{6}" maxLength={6} value={otp} onChange={e=>setOtp(e.target.value)} placeholder="000000"/></label>}
              {mode === "reset" && <label>Recovery code<input required inputMode="numeric" pattern="[0-9]{6}" maxLength={6} value={otp} onChange={e=>setOtp(e.target.value)} placeholder="000000"/></label>}
              {(mode === "login" || mode === "register" || mode === "reset") && <label>Password<input required type="password" minLength={mode === "login" ? 1 : 12} maxLength={128} autoComplete={mode === "login" ? "current-password" : "new-password"} value={password} onChange={e=>setPassword(e.target.value)} placeholder={mode === "login" ? "Your password" : "At least 12 characters"}/></label>}
              {(mode === "register" || mode === "reset") && <label>Confirm password<input required type="password" minLength={12} maxLength={128} autoComplete="new-password" value={confirmPassword} onChange={e=>setConfirmPassword(e.target.value)} placeholder="Enter password again"/></label>}
              {mode === "register" && <div className="agreements">
                <p className="agreement-title">Required confirmations</p>
                <label className="check-row"><input type="checkbox" checked={adultConfirmed} onChange={e=>setAdultConfirmed(e.target.checked)}/> I confirm that I am 18 years old or older.</label>
                <label className="check-row"><input type="checkbox" checked={acceptedPolicies} onChange={e=>setAcceptedPolicies(e.target.checked)}/> I have read and accept the <Link href="/legal/terms" target="_blank">Terms</Link>, <Link href="/legal/privacy" target="_blank">Privacy Policy</Link>, <Link href="/legal/community-guidelines" target="_blank">Community Guidelines</Link> and <Link href="/legal/security" target="_blank">Security Notice</Link>.</label>
              </div>}
              {mode === "login" && <div className="login-options"><span className="check-row">No OTP required for login</span><a href="#" onClick={e=>{e.preventDefault();setMode("forgot");setNotice("");setError("");}}>Forgot password?</a></div>}
              {error && <p role="alert" style={{color:"#ff9292",fontSize:11,lineHeight:1.5}}>{error}</p>}
              {notice && <p role="status" style={{color:"#7de0bd",fontSize:11,lineHeight:1.5}}>{notice}</p>}
              <button className="submit-button" type="submit" disabled={busy}>{busy ? "Please wait…" : mode === "register" ? "Create account" : mode === "verify" ? "Verify email" : mode === "forgot" ? "Send recovery code" : mode === "reset" ? "Update password" : "Sign in"} <span>→</span></button>
            </form>
            {mode === "verify" && <p className="switch-note">Already have a code? Enter it above. <button onClick={()=>setMode("login")}>Back to login</button></p>}
            {mode === "forgot" && <p className="switch-note"><button onClick={()=>setMode("login")}>Back to login</button></p>}
            {mode === "reset" && <p className="switch-note"><button onClick={()=>setMode("login")}>Back to login</button></p>}
            <p className="auth-note">Your password is securely hashed. Email codes are single-use and valid for 24 hours. One OTP email per address in any 24-hour period across registration and recovery.</p>
          </div>
          <p className="below-card">BDGRAM · A new way to connect</p>
        </div>
      </section>
      <footer><span>© 2026 BDGRAM</span><span>Privacy · Safety · Security</span></footer>
    </main>
  );
}
