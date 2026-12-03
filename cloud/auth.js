// Passwords with scrypt, sessions as random bearer tokens stored in the database.
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

export const hashPassword = (password) => {
  const salt = randomBytes(16).toString('hex');
  return { salt, hash: scryptSync(String(password), salt, 64).toString('hex') };
};

export const checkPassword = (password, salt, hash) => {
  const got = scryptSync(String(password), salt, 64);
  const want = Buffer.from(hash, 'hex');
  return got.length === want.length && timingSafeEqual(got, want);
};

export const newToken = () => randomBytes(32).toString('hex');
export const SESSION_DAYS = 30;
