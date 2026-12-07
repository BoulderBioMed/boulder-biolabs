// Minimal, dependency-free email transport for form submissions.
//
// Sends via the Resend HTTP API (no npm dependency), the same setup as the
// other Boulder family sites.
//
// Vercel env vars:
//   RESEND_API_KEY   — Resend API key (required; without it the form returns an error)
//   FORM_FROM_EMAIL  — optional override for the sender. Defaults to
//                      "Boulder BioLabs <forms@boulderbiolabs.com>" (domain verified in Resend).
//
// Recipients: the shared brand-standard inbox plus the named team members
// who handle BioLabs submissions (same list as Boulder Package Testing).

export const FORM_RECIPIENT = [
  "info@boulderiq.com",
  "madeline.jones@boulderiq.com",
  "jim.kasic@boulderiq.com",
  "kelly.finnegan@boulderiq.com",
];

const DEFAULT_FROM = "Boulder BioLabs <forms@boulderbiolabs.com>";

type SendArgs = { subject: string; text: string; html?: string; replyTo?: string };
export type SendResult = { sent: boolean; reason?: "not_configured" | "rejected" | "network" };

export async function sendFormEmail({ subject, text, html, replyTo }: SendArgs): Promise<SendResult> {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.FORM_FROM_EMAIL || DEFAULT_FROM;
  if (!key) {
    console.error("[form email] RESEND_API_KEY is not set");
    return { sent: false, reason: "not_configured" };
  }
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from,
        to: FORM_RECIPIENT,
        subject,
        text,
        ...(html ? { html } : {}),
        ...(replyTo ? { reply_to: replyTo } : {}),
      }),
    });
    if (!res.ok) {
      console.error("[form email] send failed:", res.status, await res.text());
      return { sent: false, reason: "rejected" };
    }
    return { sent: true };
  } catch (err) {
    console.error("[form email] network error:", err);
    return { sent: false, reason: "network" };
  }
}
