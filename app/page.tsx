"use client";

import { useState } from "react";

type Mode = "login" | "register";

export default function Home() {
  const [mode, setMode] = useState<Mode>("register");
  const [showPassword, setShowPassword] = useState(false);
  const [accepted, setAccepted] = useState({ terms: false, privacy: false, community: false, age: false });
  const [theme, setTheme] = useState<"light" | "dark">("dark");

  const ready = mode === "login" || Object.values(accepted).every(Boolean);

  return (
    <main className={theme === "dark" ? "site dark" : "site light"}>
      <nav className="topbar">
        <a className="brand" href="#" aria-label="BDGRAM home">
          <span className="brand-mark">B</span><span>BDGRAM</span>
        </a>
        <div className="nav-actions">
          <span className="status"><i /> Your space to connect</span>
          <button className="theme-toggle" onClick={() => setTheme(theme === "dark" ? "light" : "dark")} aria-label="Toggle theme">
            {theme === "dark" ? "☼" : "☾"}
          </button>
        </div>
      </nav>

      <section className="hero">
        <div className="hero-copy">
          <div className="eyebrow"><span className="eyebrow-dot" /> A NEW DIGITAL UNIVERSE</div>
          <h1>One app.<br /><span>Many worlds.</span></h1>
          <p className="hero-description">Your conversations, communities, creativity and discoveries — all in one connected place.</p>
          <div className="feature-pills">
            <span>✦ Private conversations</span><span>◈ Your communities</span><span>⌘ Creative spaces</span>
          </div>
          <div className="orbit-art" aria-hidden="true">
            <div className="orbit orbit-one" /><div className="orbit orbit-two" /><div className="orbit-core">B</div>
            <span className="orbit-node node-one">✦</span><span className="orbit-node node-two">⌘</span><span className="orbit-node node-three">◈</span>
          </div>
          <p className="hero-footnote">A world built around people, not algorithms.</p>
        </div>

        <div className="auth-wrap">
          <div className="auth-card">
            <div className="card-heading">
              <div className="mini-mark">B</div>
              <div><p className="kicker">WELCOME TO BDGRAM</p><h2>{mode === "register" ? "Create your account" : "Welcome back"}</h2></div>
            </div>
            <div className="mode-switch" role="tablist" aria-label="Account access">
              <button className={mode === "register" ? "active" : ""} onClick={() => setMode("register")} role="tab" aria-selected={mode === "register"}>Create account</button>
              <button className={mode === "login" ? "active" : ""} onClick={() => setMode("login")} role="tab" aria-selected={mode === "login"}>Log in</button>
            </div>
            <form onSubmit={(event) => event.preventDefault()}>
              {mode === "register" && <label>Display name<input required autoComplete="name" placeholder="How should we call you?" /></label>}
              <label>Email address<input required type="email" autoComplete="email" placeholder="you@example.com" /></label>
              <label>Password
                <div className="password-field"><input required type={showPassword ? "text" : "password"} autoComplete={mode === "register" ? "new-password" : "current-password"} minLength={8} placeholder="At least 8 characters" /><button type="button" onClick={() => setShowPassword(!showPassword)}>{showPassword ? "Hide" : "Show"}</button></div>
              </label>
              {mode === "register" && <label>Confirm password<input required type="password" autoComplete="new-password" minLength={8} placeholder="Enter your password again" /></label>}

              {mode === "register" ? (
                <div className="agreements">
                  <p className="agreement-title">Before you join</p>
                  <label className="check-row"><input type="checkbox" checked={accepted.age} onChange={e => setAccepted({...accepted, age: e.target.checked})} /><span>I confirm that I am 18 years old or above.</span></label>
                  <label className="check-row"><input type="checkbox" checked={accepted.terms} onChange={e => setAccepted({...accepted, terms: e.target.checked})} /><span>I agree to the <a href="/terms">Terms of Service</a>.</span></label>
                  <label className="check-row"><input type="checkbox" checked={accepted.privacy} onChange={e => setAccepted({...accepted, privacy: e.target.checked})} /><span>I have read the <a href="/privacy">Privacy Policy</a>.</span></label>
                  <label className="check-row"><input type="checkbox" checked={accepted.community} onChange={e => setAccepted({...accepted, community: e.target.checked})} /><span>I agree to the <a href="/community-guidelines">Community Guidelines</a>.</span></label>
                </div>
              ) : (
                <div className="login-options"><label className="check-row"><input type="checkbox" /><span>Remember me</span></label><a href="/forgot-password">Forgot password?</a></div>
              )}
              <button className="submit-button" type="submit" disabled={!ready}>{mode === "register" ? "Create BDGRAM account" : "Log in to BDGRAM"} <span>→</span></button>
            </form>
            <p className="auth-note">Email verification is used for registration and account recovery. Normal login uses your email and password.</p>
            <p className="switch-note">{mode === "register" ? "Already have an account?" : "New to BDGRAM?"} <button onClick={() => setMode(mode === "register" ? "login" : "register")}>{mode === "register" ? "Log in" : "Create account"}</button></p>
          </div>
          <p className="below-card">By continuing, you agree to use BDGRAM respectfully and safely.</p>
        </div>
      </section>
      <footer><span>© {new Date().getFullYear()} BDGRAM</span><span>Connect · Create · Explore</span><span>Built for everyone, everywhere.</span></footer>
    </main>
  );
}
