import { hashPassword } from '../server/auth.js';

const password = process.argv[2];
if (!password) {
  console.error('Uso: node scripts/hash-password.js <senha>');
  process.exit(1);
}

console.log(hashPassword(password));
