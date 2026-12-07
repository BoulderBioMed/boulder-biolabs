import { NextRequest, NextResponse } from "next/server";
import { sendFormEmail } from "@/lib/email";

// Field labels in the order they appear on the form. Anything else submitted
// (e.g. the weekly health check's "message") is appended after these.
const LABELS: [string, string][] = [
  ["name", "Name"],
  ["company", "Company"],
  ["email", "Work Email"],
  ["phone", "Phone"],
  ["device", "Device Type / Description"],
  ["sterilization", "Sterilization Method"],
  ["tests", "Tests Needed"],
  ["quantity", "Quantity per Test / Lot"],
  ["turnaround", "Turnaround Requirement"],
  ["notes", "Project Timeline / Notes"],
];

const clean = (v: unknown, max = 5000) =>
  (Array.isArray(v) ? v.join(", ") : String(v ?? "")).trim().slice(0, max);

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

export async function POST(request: NextRequest) {
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid request" }, { status: 400 });
  }

  // Bot trap: the hidden _honey field is only ever filled by bots.
  if (clean(body._honey)) return NextResponse.json({ ok: true });

  const name = clean(body.name, 200);
  const company = clean(body.company, 200);
  const email = clean(body.email, 254);

  if (!name || !company || !email) {
    return NextResponse.json({ ok: false, error: "Missing required fields" }, { status: 400 });
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ ok: false, error: "Invalid email" }, { status: 400 });
  }

  // Full submission goes to the Vercel runtime logs so it can be recovered even if the email is lost.
  console.log("[quote request] received:", JSON.stringify(body, null, 2));

  const known = new Set(LABELS.map(([k]) => k).concat("_honey"));
  const fields: [string, string][] = [
    ...LABELS.map(([k, label]) => [label, clean(body[k]) || "(not provided)"] as [string, string]),
    ...Object.keys(body)
      .filter((k) => !known.has(k))
      .map((k) => [k, clean(body[k])] as [string, string]),
  ];

  const text = fields.map(([k, v]) => `${k}: ${v}`).join("\n");
  const html = `<h2>New Quote Request — Boulder BioLabs</h2>
<table cellpadding="6" cellspacing="0">
${fields
  .map(([k, v]) => `<tr><td valign="top"><strong>${escapeHtml(k)}</strong></td><td>${escapeHtml(v).replace(/\n/g, "<br>")}</td></tr>`)
  .join("\n")}
</table>`;

  const result = await sendFormEmail({
    subject: `New Quote Request from ${company}`,
    text,
    html,
    replyTo: email,
  });

  if (!result.sent) {
    const status = result.reason === "not_configured" ? 500 : 502;
    const error = result.reason === "not_configured" ? "Email not configured" : "Email delivery failed";
    return NextResponse.json({ ok: false, error }, { status });
  }

  return NextResponse.json({ ok: true, message: "Quote request received" });
}
