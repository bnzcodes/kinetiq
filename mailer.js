import crypto from 'node:crypto';

const APP_URL = process.env.APP_URL || 'http://localhost:3000';
const FROM_ADDRESS = process.env.MAIL_FROM || 'no-reply@kinetiq.local';

const GMAIL_USER = process.env.GMAIL_USER || FROM_ADDRESS;
const GMAIL_CLIENT_ID = process.env.GMAIL_CLIENT_ID;
const GMAIL_CLIENT_SECRET = process.env.GMAIL_CLIENT_SECRET;
const GMAIL_REFRESH_TOKEN = process.env.GMAIL_REFRESH_TOKEN;

let cachedAccessToken = null;
let tokenExpiresAt = 0;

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

async function getGmailAccessToken() {
  const now = Date.now();
  if (cachedAccessToken && now < tokenExpiresAt - 5 * 60 * 1000) {
    return cachedAccessToken;
  }
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: GMAIL_CLIENT_ID,
      client_secret: GMAIL_CLIENT_SECRET,
      refresh_token: GMAIL_REFRESH_TOKEN,
      grant_type: 'refresh_token',
    }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(`OAuth token error: ${JSON.stringify(data)}`);
  cachedAccessToken = data.access_token;
  const expiresIn = Number(data.expires_in) || 3600;
  tokenExpiresAt = Date.now() + expiresIn * 1000;
  return cachedAccessToken;
}

function buildRawMessage({ from, to, subject, text, html }) {
  const boundary = `kinetiq-${crypto.randomBytes(8).toString('hex')}`;
  const parts = [
    `From: ${from}`,
    `To: ${to}`,
    `Subject: ${subject}`,
    'MIME-Version: 1.0',
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
    '',
    `--${boundary}`,
    'Content-Type: text/plain; charset=utf-8',
    '',
    text,
    '',
    `--${boundary}`,
    'Content-Type: text/html; charset=utf-8',
    '',
    html,
    '',
    `--${boundary}--`,
  ];
  return Buffer.from(parts.join('\n')).toString('base64url');
}

async function sendViaGmailApi(to, subject, text, html) {
  const accessToken = await getGmailAccessToken();
  const raw = buildRawMessage({ from: GMAIL_USER, to, subject, text, html });
  const res = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ raw }),
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Gmail API error ${res.status}: ${body}`);
  }
  return res.json();
}

export async function sendVerificationEmail(email, token, origin) {
  const url = buildVerificationUrl(token, origin);
  console.log(`[mail] Sending verification email to: ${email}`);

  const useGmailApi =
    GMAIL_CLIENT_ID && GMAIL_CLIENT_SECRET && GMAIL_REFRESH_TOKEN && GMAIL_USER;
  if (useGmailApi) {
    try {
      await sendViaGmailApi(
        email,
        'Verify your KinetiQ account',
        `Welcome to KinetiQ! Confirm your email by opening this link: ${url}`,
        `<p>Welcome to KinetiQ!</p><p>Confirm your email by clicking <a href="${url}">this link</a>.</p>`
      );
      console.log(`[mail] Sent successfully to ${email} (Gmail API)`);
      return { dev: false, url };
    } catch (err) {
      console.error(`[mail] FAILED (Gmail API) to send to ${email}:`, err);
      throw err;
    }
  }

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
