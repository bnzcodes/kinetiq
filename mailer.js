import crypto from 'node:crypto';

const APP_URL = process.env.APP_URL || 'http://localhost:3000';
const FROM_ADDRESS = process.env.MAIL_FROM || 'no-reply@kinetiq.local';

let transporterPromise = null;
function getTransporter() {
  if (!process.env.SMTP_HOST) return Promise.resolve(null);
  if (!transporterPromise) {
    transporterPromise = import('nodemailer').then((m) =>
      m.createTransport({
        host: process.env.SMTP_HOST,
        port: Number(process.env.SMTP_PORT || 587),
        secure: process.env.SMTP_SECURE === 'true',
        auth: process.env.SMTP_USER
          ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
          : undefined,
        connectionTimeout: 10000,
        greetingTimeout: 10000,
        socketTimeout: 10000,
      })
    );
  }
  return transporterPromise;
}

export function buildVerificationUrl(token, origin) {
  const base = origin || APP_URL;
  return `${base}/verify?token=${encodeURIComponent(token)}`;
}

export async function sendVerificationEmail(email, token, origin) {
  const url = buildVerificationUrl(token, origin);
  console.log(`[mail] Sending verification email to: ${email}`);
  const transporter = await getTransporter();

  if (!transporter) {
    console.log(`[mail] DEV MODE — SMTP_HOST not set, no email sent. Link: ${url}`);
    return { dev: true, url };
  }

  try {
    await transporter.sendMail({
      from: FROM_ADDRESS,
      to: email,
      subject: 'Verify your KinetiQ account',
      text: `Welcome to KinetiQ! Confirm your email by opening this link: ${url}`,
      html: `<p>Welcome to KinetiQ!</p><p>Confirm your email by clicking <a href="${url}">this link</a>.</p>`,
    });
    console.log(`[mail] Sent successfully to ${email}`);
    return { dev: false, url };
  } catch (err) {
    console.error(`[mail] FAILED to send to ${email}:`, err);
    throw err;
  }
}

export function randomToken() {
  return crypto.randomBytes(32).toString('hex');
}
