import nodemailer from "nodemailer";
import { env } from "../config/env.js";

type MailPayload = { to: string; subject: string; text: string; html: string };

export class SmtpError extends Error {
  code: "SMTP_NOT_CONFIGURED" | "SMTP_AUTH_FAILED" | "SMTP_DELIVERY_FAILED";
  constructor(
    code: "SMTP_NOT_CONFIGURED" | "SMTP_AUTH_FAILED" | "SMTP_DELIVERY_FAILED",
    message: string,
  ) {
    super(message);
    this.name = "SmtpError";
    this.code = code;
  }
}

const PLACEHOLDER_PASS_PATTERNS = [
  /^your[_-]?smtp[_-]?password$/i,
  /^your[_-]?app[_-]?password$/i,
  /^changeme$/i,
  /^replace[_-]?me$/i,
];

export function validateSmtpConfig(): { valid: true } | { valid: false; reason: string } {
  const missing: string[] = [];
  if (!env.SMTP_HOST) missing.push("SMTP_HOST");
  if (!env.SMTP_PORT) missing.push("SMTP_PORT");
  if (!env.SMTP_USER) missing.push("SMTP_USER");
  if (!env.SMTP_PASS) missing.push("SMTP_PASS");
  if (!env.SMTP_FROM) missing.push("SMTP_FROM");
  if (missing.length > 0) {
    return {
      valid: false,
      reason: `Missing required SMTP environment variable(s) in server/.env: ${missing.join(", ")}.`,
    };
  }
  if (PLACEHOLDER_PASS_PATTERNS.some((re) => re.test(env.SMTP_PASS))) {
    return {
      valid: false,
      reason:
        "SMTP_PASS in server/.env is still a placeholder value. Set a valid Gmail App Password (16 characters) in server/.env.",
    };
  }
  if (env.SMTP_PORT === 587 && env.SMTP_SECURE) {
    return {
      valid: false,
      reason:
        "Invalid SMTP TLS configuration: port 587 uses STARTTLS and requires SMTP_SECURE=false.",
    };
  }
  return { valid: true };
}

let transporter: nodemailer.Transporter | null = null;
let transporterSignature = "";

function getTransporter(): nodemailer.Transporter {
  const check = validateSmtpConfig();
  if (!check.valid) {
    throw new SmtpError("SMTP_NOT_CONFIGURED", check.reason);
  }

  const sig = `${env.SMTP_HOST}:${env.SMTP_PORT}:${env.SMTP_SECURE}:${env.SMTP_USER}:${env.SMTP_PASS}`;
  if (transporter && transporterSignature === sig) {
    return transporter;
  }

  transporter = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_SECURE, // false for Gmail port 587 (STARTTLS)
    requireTLS: !env.SMTP_SECURE,
    auth: {
      user: env.SMTP_USER,
      pass: env.SMTP_PASS,
    },
  });
  transporterSignature = sig;
  return transporter;
}

function classifySmtpError(err: any): SmtpError {
  if (err instanceof SmtpError) return err;
  const responseCode = err?.responseCode;
  const code = err?.code;
  if (code === "EAUTH" || responseCode === 535 || responseCode === 534) {
    return new SmtpError(
      "SMTP_AUTH_FAILED",
      "Gmail SMTP authentication failed (535). Verify SMTP_USER and use a Gmail App Password in server/.env -> SMTP_PASS.",
    );
  }
  return new SmtpError(
    "SMTP_DELIVERY_FAILED",
    `SMTP error (${code || responseCode || "UNKNOWN"}): ${err?.message || "Failed to communicate with SMTP server."}`,
  );
}

export async function verifySmtpConnection(): Promise<void> {
  const t = getTransporter();
  try {
    await t.verify();
  } catch (err) {
    const classified = classifySmtpError(err);
    console.error(`[email] ${classified.message}`);
    throw classified;
  }
}

export async function sendMail(payload: MailPayload): Promise<void> {
  const t = getTransporter();
  try {
    await t.sendMail({
      from: env.SMTP_FROM,
      to: payload.to,
      subject: payload.subject,
      text: payload.text,
      html: payload.html,
    });
  } catch (err) {
    const classified = classifySmtpError(err);
    console.error(`[email] Failed to send email to ${payload.to}: ${classified.message}`);
    throw classified;
  }
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function buildPasswordResetEmail(input: {
  displayName: string;
  resetUrl: string;
  expiresMinutes: number;
}) {
  const safeName = escapeHtml(input.displayName || "there");
  const safeUrl = escapeHtml(input.resetUrl);
  const subject = "Reset your Walang Takas ni Clyvs password";
  const text = [
    `Hi ${input.displayName || "there"},`,
    "",
    "We received a request to reset your password for Walang Takas ni Clyvs.",
    `Open the link below to choose a new password (valid for ${input.expiresMinutes} minutes, single-use):`,
    "",
    input.resetUrl,
    "",
    "If you did not request a password reset, you can safely ignore this email. Your password will not be changed.",
    "",
    "— Walang Takas ni Clyvs",
  ].join("\n");

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:24px;background-color:#0b120f;font-family:Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#eef5f0;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;margin:0 auto;background-color:#16221c;border:1px solid rgba(199,163,74,0.28);border-radius:16px;overflow:hidden;">
    <tr>
      <td style="padding:28px 32px 18px;border-bottom:1px solid rgba(255,255,255,0.08);">
        <div style="font-size:11px;font-weight:700;letter-spacing:0.16em;text-transform:uppercase;color:#e2c46f;margin-bottom:6px;">
          Walang Takas ni Clyvs
        </div>
        <h1 style="margin:0;font-size:22px;line-height:1.3;color:#eef5f0;">Password Reset Request</h1>
      </td>
    </tr>
    <tr>
      <td style="padding:24px 32px;font-size:15px;line-height:1.6;color:#d5e0da;">
        <p style="margin:0 0 16px;">Hi ${safeName},</p>
        <p style="margin:0 0 22px;">
          We received a request to reset the password for your <strong>Walang Takas ni Clyvs</strong> account.
          Click the button below to set a new password.
        </p>
        <p style="margin:0 0 24px;text-align:center;">
          <a href="${safeUrl}" style="display:inline-block;padding:13px 24px;background-color:#c7a34a;color:#182112;font-weight:700;font-size:15px;text-decoration:none;border-radius:10px;">
            Reset Password
          </a>
        </p>
        <p style="margin:0 0 12px;font-size:13px;color:#a8b8ae;">
          This link expires in <strong>${input.expiresMinutes} minutes</strong> and can only be used once.
        </p>
        <p style="margin:0 0 18px;font-size:13px;color:#a8b8ae;word-break:break-all;">
          If the button does not work, copy and paste this link into your browser:<br />
          <a href="${safeUrl}" style="color:#e2c46f;">${safeUrl}</a>
        </p>
        <p style="margin:0;font-size:13px;color:#a8b8ae;">
          If you did not request a password reset, you can safely ignore this email—your password will remain unchanged.
        </p>
      </td>
    </tr>
    <tr>
      <td style="padding:16px 32px;background-color:#101914;border-top:1px solid rgba(255,255,255,0.06);font-size:12px;color:#7f9188;">
        &copy; ${new Date().getFullYear()} Walang Takas ni Clyvs. Automated security email.
      </td>
    </tr>
  </table>
</body>
</html>`;

  return { subject, text, html };
}
