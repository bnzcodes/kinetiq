import 'dotenv/config';
import process from 'node:process';

const CLIENT_ID = process.env.GMAIL_CLIENT_ID;
const CLIENT_SECRET = process.env.GMAIL_CLIENT_SECRET;
const REDIRECT_URI = 'urn:ietf:wg:oauth:2.0:oob';

if (!CLIENT_ID || !CLIENT_SECRET) {
  console.error('Set GMAIL_CLIENT_ID and GMAIL_CLIENT_SECRET in your .env first.');
  process.exit(1);
}

const authUrl =
  'https://accounts.google.com/o/oauth2/v2/auth?' +
  new URLSearchParams({
    client_id: CLIENT_ID,
    redirect_uri: REDIRECT_URI,
    response_type: 'code',
    scope: 'https://www.googleapis.com/auth/gmail.send',
    access_type: 'offline',
    prompt: 'consent',
  }).toString();

console.log('\n1) Open this URL in your browser and sign in as kinetiqauthkey@gmail.com:\n');
console.log(authUrl);
console.log(
  '\n2) On the success page, copy the "code" (or the code from the URL) and paste it here, then press Enter:\n'
);

let input = '';
process.stdin.resume();
process.stdin.setEncoding('utf-8');
process.stdin.on('data', (d) => (input += d));
process.stdin.on('end', async () => {
  const code = input.trim();
  if (!code) {
    console.error('No code provided.');
    process.exit(1);
  }
  try {
    const res = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: CLIENT_ID,
        client_secret: CLIENT_SECRET,
        code,
        grant_type: 'authorization_code',
        redirect_uri: REDIRECT_URI,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      console.error('Token exchange failed:', JSON.stringify(data));
      process.exit(1);
    }
    console.log('\n=== Add this to your .env and to Render (GMAIL_REFRESH_TOKEN) ===\n');
    console.log(data.refresh_token);
    console.log('\n==============================================================\n');
  } catch (err) {
    console.error('Error exchanging code:', err);
    process.exit(1);
  }
});
