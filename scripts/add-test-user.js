import bcrypt from 'bcryptjs';
import db from '../db.js';

const TEST_USER = {
  username: 'testuser',
  email: 'test@kinetiq.dev',
  password: 'testpass123',
};

const existing =
  db.prepare(`SELECT * FROM users WHERE username = ? OR email = ?`).get(
    TEST_USER.username,
    TEST_USER.email
  );

if (existing) {
  if (!existing.verified) {
    db.prepare(`UPDATE users SET verified = 1, verification_token = NULL WHERE id = ?`).run(
      existing.id
    );
    console.log(`Marked existing test user "${existing.username}" as verified.`);
  } else {
    console.log(`Test user "${existing.username}" already exists and is verified.`);
  }
} else {
  const passwordHash = await bcrypt.hash(TEST_USER.password, 10);
  db.prepare(
    `INSERT INTO users (username, email, password_hash, verified, verification_token)
     VALUES (?, ?, ?, 1, NULL)`
  ).run(TEST_USER.username, TEST_USER.email, passwordHash);
  console.log(`Created verified test user "${TEST_USER.username}".`);
}

console.log('\nLogin credentials:');
console.log(`  Username: ${TEST_USER.username}`);
console.log(`  Password: ${TEST_USER.password}`);
