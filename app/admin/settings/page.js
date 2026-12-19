"use client";

import { useState, useEffect } from "react";
import { useCMS } from "@/lib/useCMS";

const FIELD_GROUPS = [
  {
    label: "Brand & Identity",
    icon: "fa-id-card",
    fields: [
      { key: "site_name", label: "Site Name", type: "text" },
      { key: "site_tagline", label: "Site Tagline", type: "text" },
      { key: "site_logo_text", label: "Logo Text", type: "text" },
      { key: "expert_name", label: "Expert Name", type: "text" },
      { key: "expert_title", label: "Expert Title", type: "text" },
      { key: "expert_bio", label: "Expert Bio", type: "textarea" },
      { key: "profile_photo", label: "Profile Photo URL", type: "text" },
    ],
  },
  {
    label: "Contact Information",
    icon: "fa-envelope",
    fields: [
      { key: "contact_email", label: "Email", type: "email" },
      { key: "contact_phone", label: "Phone", type: "text" },
      { key: "whatsapp_number", label: "WhatsApp Number", type: "text" },
      { key: "office_address", label: "Office Address", type: "text" },
      { key: "working_hours", label: "Working Hours", type: "text" },
    ],
  },
  {
    label: "Social Media",
    icon: "fa-share-nodes",
    fields: [
      { key: "social_linkedin", label: "LinkedIn URL", type: "url" },
      { key: "social_twitter", label: "Twitter/X URL", type: "url" },
      { key: "social_github", label: "GitHub URL", type: "url" },
      { key: "social_youtube", label: "YouTube URL", type: "url" },
    ],
  },
  {
    label: "SEO & Meta",
    icon: "fa-magnifying-glass",
    fields: [
      { key: "default_meta_title", label: "Default Meta Title", type: "text" },
      { key: "default_meta_description", label: "Default Meta Description", type: "textarea" },
      { key: "default_meta_keywords", label: "Default Meta Keywords", type: "textarea" },
    ],
  },
  {
    label: "bKash & Crypto Payments",
    icon: "fa-wallet",
    fields: [
      { key: "bkash_number", label: "bKash Account Number", type: "text" },
      { key: "bkash_type", label: "bKash Account Type (e.g. Personal / Merchant)", type: "text" },
      { key: "bkash_rate", label: "Exchange Rate (1 USD to BDT)", type: "number" },
      { key: "usdt_trc20_address", label: "USDT (TRC-20) Deposit Address", type: "text" },
      { key: "btc_address", label: "Bitcoin (BTC) Deposit Address", type: "text" },
      { key: "eth_address", label: "Ethereum (ETH) Deposit Address", type: "text" },
      { key: "bkash_instructions", label: "bKash Checkout Instructions", type: "textarea" },
    ],
  },
  {
    label: "Instant Notifications & Telegram Webhooks",
    icon: "fa-paper-plane",
    fields: [
      { key: "telegram_bot_token", label: "Telegram Bot Token", type: "text" },
      { key: "telegram_chat_id", label: "Telegram Admin Chat ID", type: "text" },
      { key: "admin_whatsapp_alert_number", label: "WhatsApp Direct Alert Number (e.g. 8801700000000)", type: "text" },
    ],
  },
];

export default function AdminSettingsPage() {
  const { data, loading, saving, error, saveMsg, saveSection } = useCMS();
  const [form, setForm] = useState(null);

  // Security & Credentials States (Both Username and Password)
  const [currentUsername, setCurrentUsername] = useState("admin@seoservice.local");
  const [newUsername, setNewUsername] = useState("");
  const [currentPass, setCurrentPass] = useState("");
  const [newPass, setNewPass] = useState("");
  const [confirmPass, setConfirmPass] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [credMsg, setCredMsg] = useState(null);
  const [credErr, setCredErr] = useState(null);

  const [updatingCreds, setUpdatingCreds] = useState(false);
  const [testingNotif, setTestingNotif] = useState(false);
  const [testNotifMsg, setTestNotifMsg] = useState(null);

  const handleTestTelegram = async () => {
    setTestingNotif(true);
    setTestNotifMsg(null);
    try {
      const res = await fetch("/api/admin/notifications/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          botToken: form?.telegram_bot_token || "",
          chatId: form?.telegram_chat_id || "",
        }),
      });
      const json = await res.json();
      if (json.success) {
        setTestNotifMsg({ type: "success", text: json.message });
      } else {
        setTestNotifMsg({ type: "error", text: json.error || "Failed to send test alert." });
      }
    } catch (err) {
      setTestNotifMsg({ type: "error", text: err.message || "Network error occurred." });
    } finally {
      setTestingNotif(false);
    }
  };

  useEffect(() => {
    if (data?.siteSettings) {
      setForm({ ...data.siteSettings });
    }
    // Fetch active admin username from backend
    const authToken = typeof window !== "undefined" ? localStorage.getItem("admin_token") : null;
    fetch("/api/admin/auth", {
      headers: authToken ? { Authorization: `Bearer ${authToken}` } : {}
    })
      .then((res) => res.json())
      .then((resData) => {
        if (resData.success && resData.username) {
          setCurrentUsername(resData.username);
          setNewUsername(resData.username);
        } else if (typeof window !== "undefined") {
          const savedUser = localStorage.getItem("admin_custom_username") || "admin@seoservice.local";
          setCurrentUsername(savedUser);
          setNewUsername(savedUser);
        }
      })
      .catch(() => {
        if (typeof window !== "undefined") {
          const savedUser = localStorage.getItem("admin_custom_username") || "admin@seoservice.local";
          setCurrentUsername(savedUser);
          setNewUsername(savedUser);
        }
      });
  }, [data]);

  const handleChange = (key, val) => {
    setForm((prev) => ({ ...prev, [key]: val }));
  };

  const handleSave = async () => {
    await saveSection("siteSettings", form);
  };

  const handleCredentialsUpdate = async (e) => {
    e.preventDefault();
    setCredMsg(null);
    setCredErr(null);

    // 1. Validate Username
    const cleanUser = newUsername.trim().toLowerCase();
    if (!cleanUser || cleanUser.length < 3) {
      setCredErr("Username or Email must be at least 3 characters long.");
      return;
    }

    // 2. Validate Password confirmation if changing
    if (newPass || confirmPass) {
      if (newPass.length < 5) {
        setCredErr("New password must be at least 5 characters long.");
        return;
      }
      if (newPass !== confirmPass) {
        setCredErr("New password and confirm password do not match.");
        return;
      }
    }

    setUpdatingCreds(true);

    try {
      const authToken = typeof window !== "undefined" ? localStorage.getItem("admin_token") : null;
      const res = await fetch("/api/admin/auth", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {})
        },
        body: JSON.stringify({
          action: "update_credentials",
          currentPassword: currentPass,
          newUsername: cleanUser,
          newPassword: newPass || undefined
        })
      });

      const resData = await res.json();

      if (res.ok && resData.success) {
        // Update local session
        if (typeof window !== "undefined") {
          localStorage.setItem("admin_custom_username", cleanUser);
          localStorage.removeItem("admin_custom_password");
          const existingUser = localStorage.getItem("admin_user");
          let parsed = { name: "Abdullah Saleh", role: "Master Administrator" };
          if (existingUser) {
            try { parsed = JSON.parse(existingUser); } catch(err) {}
          }
          parsed.email = cleanUser;
          localStorage.setItem("admin_user", JSON.stringify(parsed));
        }

        setCurrentUsername(cleanUser);
        setCredMsg(resData.message || "Admin credentials updated successfully! You can now log in with these credentials from any device.");
        setCurrentPass("");
        setNewPass("");
        setConfirmPass("");
      } else {
        setCredErr(resData.error || "Failed to update credentials. Please check your current password.");
      }
    } catch (err) {
      setCredErr("Network error while connecting to server. Please try again.");
    } finally {
      setUpdatingCreds(false);
    }
  };

  if (loading) return <div style={{ textAlign: "center", padding: "60px 20px", color: "#64748b" }}><i className="fa-solid fa-spinner fa-spin mr-2"></i>Loading settings...</div>;
  if (!form) return <div style={{ textAlign: "center", padding: "60px 20px", color: "#64748b" }}>Failed to load settings.</div>;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
      {/* Header */}
      <div className="admin-page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1 className="admin-page-title">Site Settings & Admin Security</h1>
          <p className="admin-page-desc">Manage brand details, contact info, SEO defaults, and admin login credentials</p>
        </div>
        <button
          onClick={handleSave}
          disabled={saving}
          className="btn-admin btn-admin-primary"
        >
          {saving ? <><i className="fa-solid fa-spinner fa-spin mr-2"></i>Saving...</> : <><i className="fa-solid fa-floppy-disk mr-2"></i>Save Changes</>}
        </button>
      </div>

      {/* Status messages */}
      {saveMsg && (
        <div style={{ background: "#ecfdf5", border: "1px solid #a7f3d0", color: "#059669", padding: "10px 16px", borderRadius: "8px", fontSize: "13px", display: "flex", alignItems: "center", gap: "8px" }}>
          <i className="fa-solid fa-circle-check"></i>
          <span>{saveMsg}</span>
        </div>
      )}
      {error && (
        <div style={{ background: "#fff1f2", border: "1px solid #fecdd3", color: "#e11d48", padding: "10px 16px", borderRadius: "8px", fontSize: "13px", display: "flex", alignItems: "center", gap: "8px" }}>
          <i className="fa-solid fa-triangle-exclamation"></i>
          <span>{error}</span>
        </div>
      )}

      {/* SECURITY: CHANGE ADMIN USERNAME & PASSWORD */}
      <div className="admin-table-card" style={{ marginBottom: 0 }}>
        <div className="admin-table-header" style={{ background: "#f8fafc" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <div style={{ width: "34px", height: "34px", borderRadius: "8px", background: "#eff6ff", color: "#2563eb", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "16px" }}>
              <i className="fa-solid fa-shield-halved"></i>
            </div>
            <div>
              <h2 className="admin-table-title" style={{ fontSize: "15px" }}>Change Admin Username & Password</h2>
              <p style={{ margin: 0, fontSize: "12px", color: "#64748b" }}>
                Current Active ID: <strong style={{ color: "#2563eb" }}>{currentUsername}</strong>
              </p>
            </div>
          </div>
        </div>

        <div style={{ padding: "20px" }}>
          {credMsg && (
            <div style={{ background: "#ecfdf5", border: "1px solid #a7f3d0", color: "#059669", padding: "10px 14px", borderRadius: "8px", fontSize: "13px", marginBottom: "16px", display: "flex", alignItems: "center", gap: "8px" }}>
              <i className="fa-solid fa-circle-check"></i>
              <span>{credMsg}</span>
            </div>
          )}

          {credErr && (
            <div style={{ background: "#fff1f2", border: "1px solid #fecdd3", color: "#e11d48", padding: "10px 14px", borderRadius: "8px", fontSize: "13px", marginBottom: "16px", display: "flex", alignItems: "center", gap: "8px" }}>
              <i className="fa-solid fa-triangle-exclamation"></i>
              <span>{credErr}</span>
            </div>
          )}

          <form onSubmit={handleCredentialsUpdate} style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: "16px" }}>
              {/* NEW USERNAME / EMAIL */}
              <div>
                <label style={{ display: "block", fontSize: "12px", fontWeight: 700, color: "#475569", marginBottom: "6px" }}>
                  Admin Username or Email *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. admin@seoservice.local or abdullah"
                  value={newUsername}
                  onChange={(e) => setNewUsername(e.target.value)}
                  style={{ width: "100%", background: "#ffffff", border: "1px solid #cbd5e1", borderRadius: "8px", padding: "9px 12px", fontSize: "13.5px", color: "#0f172a", outline: "none", boxSizing: "border-box" }}
                />
                <span style={{ fontSize: "11px", color: "#64748b", marginTop: "4px", display: "block" }}>
                  This username or email will be required at login.
                </span>
              </div>

              {/* CURRENT PASSWORD */}
              <div>
                <label style={{ display: "block", fontSize: "12px", fontWeight: 700, color: "#475569", marginBottom: "6px" }}>
                  Current Password (for authorization) *
                </label>
                <input
                  type={showPass ? "text" : "password"}
                  required
                  placeholder="Enter current password"
                  value={currentPass}
                  onChange={(e) => setCurrentPass(e.target.value)}
                  style={{ width: "100%", background: "#ffffff", border: "1px solid #cbd5e1", borderRadius: "8px", padding: "9px 12px", fontSize: "13.5px", color: "#0f172a", outline: "none", boxSizing: "border-box" }}
                />
                <span style={{ fontSize: "11px", color: "#64748b", marginTop: "4px", display: "block" }}>
                  Default is <code>admin123</code> if never changed.
                </span>
              </div>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: "16px" }}>
              {/* NEW PASSWORD */}
              <div>
                <label style={{ display: "block", fontSize: "12px", fontWeight: 700, color: "#475569", marginBottom: "6px" }}>
                  New Password (leave blank to keep current)
                </label>
                <input
                  type={showPass ? "text" : "password"}
                  placeholder="Enter new password (optional)"
                  value={newPass}
                  onChange={(e) => setNewPass(e.target.value)}
                  style={{ width: "100%", background: "#ffffff", border: "1px solid #cbd5e1", borderRadius: "8px", padding: "9px 12px", fontSize: "13.5px", color: "#0f172a", outline: "none", boxSizing: "border-box" }}
                />
              </div>

              {/* CONFIRM NEW PASSWORD */}
              <div>
                <label style={{ display: "block", fontSize: "12px", fontWeight: 700, color: "#475569", marginBottom: "6px" }}>
                  Confirm New Password
                </label>
                <input
                  type={showPass ? "text" : "password"}
                  placeholder="Repeat new password"
                  value={confirmPass}
                  onChange={(e) => setConfirmPass(e.target.value)}
                  style={{ width: "100%", background: "#ffffff", border: "1px solid #cbd5e1", borderRadius: "8px", padding: "9px 12px", fontSize: "13.5px", color: "#0f172a", outline: "none", boxSizing: "border-box" }}
                />
              </div>
            </div>

            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "8px", flexWrap: "wrap", gap: "10px" }}>
              <button
                type="button"
                onClick={() => setShowPass(!showPass)}
                className="btn-admin btn-admin-outline"
                style={{ padding: "8px 12px", fontSize: "12px" }}
              >
                <i className={`fa-solid ${showPass ? "fa-eye-slash" : "fa-eye"}`}></i>
                <span>{showPass ? "Hide Passwords" : "Show Passwords"}</span>
              </button>

              <button
                type="submit"
                disabled={updatingCreds}
                className="btn-admin btn-admin-primary"
                style={{ padding: "9px 20px" }}
              >
                {updatingCreds ? (
                  <>
                    <i className="fa-solid fa-spinner fa-spin mr-2"></i>
                    <span>Updating Credentials...</span>
                  </>
                ) : (
                  <>
                    <i className="fa-solid fa-user-shield mr-2"></i>
                    <span>Save Admin Credentials</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* Field Groups */}
      {FIELD_GROUPS.map((group) => (
        <div key={group.label} className="admin-table-card" style={{ marginBottom: 0 }}>
          <div className="admin-table-header" style={{ background: "#f8fafc" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
              <i className={`fa-solid ${group.icon}`} style={{ color: "#2563eb" }}></i>
              <h2 className="admin-table-title" style={{ fontSize: "15px" }}>{group.label}</h2>
            </div>
          </div>
          <div style={{ padding: "20px", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: "16px" }}>
            {group.fields.map((field) => (
              <div key={field.key} style={field.type === "textarea" ? { gridColumn: "1 / -1" } : {}}>
                <label style={{ display: "block", fontSize: "12px", fontWeight: 700, color: "#475569", marginBottom: "6px" }}>
                  {field.label}
                </label>
                {field.type === "textarea" ? (
                  <textarea
                    rows={3}
                    value={form[field.key] || ""}
                    onChange={(e) => handleChange(field.key, e.target.value)}
                    style={{ width: "100%", background: "#ffffff", border: "1px solid #cbd5e1", borderRadius: "8px", padding: "10px 12px", fontSize: "13.5px", color: "#0f172a", outline: "none", boxSizing: "border-box", resize: "vertical" }}
                  />
                ) : (
                  <input
                    type={field.type}
                    value={form[field.key] || ""}
                    onChange={(e) =>
                      handleChange(field.key, field.type === "number" ? Number(e.target.value) : e.target.value)
                    }
                    style={{ width: "100%", background: "#ffffff", border: "1px solid #cbd5e1", borderRadius: "8px", padding: "9px 12px", fontSize: "13.5px", color: "#0f172a", outline: "none", boxSizing: "border-box" }}
                  />
                )}
              </div>
            ))}

            {group.label === "Instant Notifications & Telegram Webhooks" && (
              <div style={{ gridColumn: "1 / -1", paddingTop: "8px", borderTop: "1px dashed #e2e8f0" }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "10px" }}>
                  <div style={{ fontSize: "12px", color: "#64748b" }}>
                    <i className="fa-solid fa-circle-info" style={{ color: "#3b82f6", marginRight: "6px" }}></i>
                    Test your Telegram webhook configuration to receive instant lead, audit, and client order alerts.
                  </div>
                  <button
                    type="button"
                    onClick={handleTestTelegram}
                    disabled={testingNotif}
                    className="btn-admin btn-admin-outline"
                    style={{ borderRadius: "4px", fontSize: "12.5px", padding: "7px 14px" }}
                  >
                    <i className={`fa-solid ${testingNotif ? "fa-spinner fa-spin" : "fa-paper-plane"}`} style={{ color: "#2563eb" }}></i>
                    <span>{testingNotif ? "Sending Test Alert..." : "Send Test Telegram Alert"}</span>
                  </button>
                </div>

                {testNotifMsg && (
                  <div
                    style={{
                      marginTop: "12px",
                      padding: "10px 14px",
                      borderRadius: "4px",
                      fontSize: "12.5px",
                      fontWeight: 600,
                      background: testNotifMsg.type === "success" ? "#ecfdf5" : "#fff1f2",
                      border: `1px solid ${testNotifMsg.type === "success" ? "#a7f3d0" : "#fecdd3"}`,
                      color: testNotifMsg.type === "success" ? "#059669" : "#e11d48",
                      display: "flex",
                      alignItems: "center",
                      gap: "8px",
                    }}
                  >
                    <i className={`fa-solid ${testNotifMsg.type === "success" ? "fa-circle-check" : "fa-triangle-exclamation"}`}></i>
                    <span>{testNotifMsg.text}</span>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      ))}

      {/* Bottom save */}
      <div style={{ display: "flex", justifyContent: "flex-end", paddingBottom: "24px" }}>
        <button
          onClick={handleSave}
          disabled={saving}
          className="btn-admin btn-admin-primary"
          style={{ padding: "12px 24px", fontSize: "14px" }}
        >
          {saving ? <><i className="fa-solid fa-spinner fa-spin mr-2"></i>Saving All Settings...</> : <><i className="fa-solid fa-floppy-disk mr-2"></i>Save All Settings</>}
        </button>
      </div>
    </div>
  );
}
