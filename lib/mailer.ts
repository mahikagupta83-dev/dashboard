// Sends the daily email through Resend (the same email service as the finance app).
export function mailerConfigured() {
  return Boolean(process.env.RESEND_API_KEY && process.env.ALLOWED_EMAIL);
}

export async function sendEmail(subject: string, html: string) {
  const key = process.env.RESEND_API_KEY;
  const to = process.env.ALLOWED_EMAIL;
  if (!key || !to) throw new Error("Email isn't set up yet: RESEND_API_KEY is missing in Vercel.");
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: process.env.EMAIL_FROM || "Dashboard <onboarding@resend.dev>", to: [to], subject, html }),
  });
  if (!res.ok) throw new Error(`The email service said no (${res.status}).`);
}
