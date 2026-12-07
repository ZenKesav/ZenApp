const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const authConfig = require('../../config/auth.config');

const hashPassword = async (plainPassword) => {
  return await bcrypt.hash(plainPassword, authConfig.bcryptSaltRounds || 10);
};

const comparePassword = async (plainPassword, hashedPassword) => {
  return await bcrypt.compare(plainPassword, hashedPassword);
};

const generateToken = (user) => {
  const payload = {
    userId: user.id,
    employee_id: user.employee_id,
    role: user.role,
    exp: Date.now() + 86400000 // 24 hours
  };
  const str = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', authConfig.jwtSecret).update(str).digest('base64url');
  return `${str}.${sig}`;
};

const verifyToken = (token) => {
  try {
    const [str, sig] = token.split('.');
    const expected = crypto.createHmac('sha256', authConfig.jwtSecret).update(str).digest('base64url');
    if (sig !== expected) return null;
    const payload = JSON.parse(Buffer.from(str, 'base64url').toString('utf8'));
    if (payload.exp < Date.now()) return null;
    return payload;
  } catch (err) {
    return null;
  }
};

const getAes128Key = () => {
  const raw = process.env.DLMS_CONFIG_ENC_KEY || authConfig.jwtSecret || 'zenmeter_dlms_aes128_key';
  if (/^[0-9a-fA-F]{32}$/.test(raw)) {
    return Buffer.from(raw, 'hex');
  }
  return crypto.createHash('sha256').update(String(raw)).digest().subarray(0, 16);
};

const encryptAes128 = (plainText) => {
  if (plainText === undefined || plainText === null) return null;
  const text = String(plainText).trim();
  if (!text) return null;
  if (text.startsWith('aes128:')) return text;

  const key = getAes128Key();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-128-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `aes128:${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
};

const decryptAes128 = (cipherText) => {
  if (cipherText === undefined || cipherText === null) return null;
  const raw = String(cipherText).trim();
  if (!raw) return null;
  if (!raw.startsWith('aes128:')) return raw;

  const parts = raw.split(':');
  if (parts.length !== 4) {
    throw new Error('Invalid AES-128 encrypted payload format.');
  }
  const [, ivHex, tagHex, dataHex] = parts;
  const key = getAes128Key();
  const decipher = crypto.createDecipheriv('aes-128-gcm', key, Buffer.from(ivHex, 'hex'));
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataHex, 'hex')),
    decipher.final()
  ]);
  return decrypted.toString('utf8');
};

module.exports = {
  hashPassword,
  comparePassword,
  generateToken,
  verifyToken,
  encryptAes128,
  decryptAes128
};
