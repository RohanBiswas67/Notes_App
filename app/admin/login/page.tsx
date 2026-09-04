"use client";

import { useState, FormEvent } from "react";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { IconBook } from "@/components/Icons";

export default function AdminLoginPage() {
  const router = useRouter();
  const [email, setEmail]       = useState("");
  const [password, setPassword] = useState("");
  const [error, setError]       = useState("");
  const [loading, setLoading]   = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    const result = await signIn("credentials", { email, password, redirect: false });
    setLoading(false);
    if (result?.error) setError("Invalid email or password.");
    else router.push("/admin/editor");
  }

  return (
    <div style={{
      minHeight: "100vh",
      background: "var(--ink)",
      display: "flex", alignItems: "center", justifyContent: "center",
      padding: "24px",
    }}>
      <div style={{
        width: "100%", maxWidth: "320px",
        background: "#fff",
        borderRadius: "10px",
        padding: "30px 26px",
        boxShadow: "0 20px 60px rgba(0,0,0,0.35)",
      }}>
        {/* Logo */}
        <div style={{ textAlign: "center", marginBottom: "26px" }}>
          <div style={{ marginBottom: "8px", display: "flex", justifyContent: "center" }}>
            <IconBook size={32} color="var(--gold)" />
          </div>
          <h1 style={{ margin: "0 0 4px", fontSize: "1.25rem", fontWeight: 700 }}>Notes Studio</h1>
          <p style={{ margin: 0, fontSize: "0.82rem", color: "var(--ink-soft)" }}>Admin login</p>
        </div>

        <form onSubmit={handleSubmit}>
          <label style={{ fontSize: "0.8rem", fontWeight: 500, display: "block", marginBottom: "5px" }}>Email</label>
          <div style={{ border: "1px solid var(--line)", borderRadius: "6px", padding: "10px 12px", marginBottom: "12px", fontSize: "0.78rem", color: "var(--ink-soft)", background: "var(--paper)" }}>
            <input
              id="login-email"
              type="email"
              required
              value={email}
              onChange={e => setEmail(e.target.value)}
              placeholder="admin@example.com"
              style={{ border: "none", outline: "none", background: "transparent", width: "100%", fontSize: "0.9rem", color: "var(--ink)", fontFamily: "inherit" }}
            />
          </div>

          <label style={{ fontSize: "0.8rem", fontWeight: 500, display: "block", marginBottom: "5px" }}>Password</label>
          <div style={{ border: "1px solid var(--line)", borderRadius: "6px", padding: "10px 12px", marginBottom: "16px", background: "var(--paper)" }}>
            <input
              id="login-password"
              type="password"
              required
              value={password}
              onChange={e => setPassword(e.target.value)}
              placeholder="Password"
              style={{ border: "none", outline: "none", background: "transparent", width: "100%", fontSize: "0.9rem", color: "var(--ink)", fontFamily: "inherit" }}
            />
          </div>

          {error && (
            <div style={{
              background: "#fdf0ef", border: "1px solid #f0c0bd",
              borderRadius: "6px", padding: "8px 12px",
              fontSize: "0.8rem", color: "var(--danger)", marginBottom: "14px",
            }}>{error}</div>
          )}

          <button
            id="login-submit"
            type="submit"
            disabled={loading}
            style={{
              width: "100%", padding: "11px",
              background: loading ? "#888" : "var(--ink)",
              color: "#fff", border: "none",
              borderRadius: "6px", fontSize: "0.9rem",
              fontWeight: 600, cursor: loading ? "not-allowed" : "pointer",
              fontFamily: "inherit", transition: "background 0.15s",
            }}
          >
            {loading ? "Signing in..." : "Sign in"}
          </button>
        </form>

        <div style={{ marginTop: "18px", textAlign: "center" }}>
          <Link href="/" style={{ fontSize: "0.76rem", color: "var(--ink-soft)", textDecoration: "none" }}>
            Back to notes
          </Link>
        </div>
      </div>
    </div>
  );
}

