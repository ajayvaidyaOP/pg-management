import { afterEach, describe, expect, it, vi } from 'vitest';
import { credentialHash, credentialSalt, generatePassword } from './demoCredentials';

afterEach(() => vi.unstubAllGlobals());

describe('demo credential hashing', () => {
  it('matches SHA-256 when Web Crypto is unavailable', async () => {
    vi.stubGlobal('crypto', { getRandomValues: (bytes: Uint8Array) => { bytes.fill(7); return bytes; } });
    expect(await credentialHash('password','salt')).toBe('291e247d155354e48fec2b579637782446821935fc96a5a08a0b7885179c408b');
    expect(await credentialHash('','')).toBe('e7ac0786668e0ff0f02b62bd04f45ff636fd82db63b1104601c975dc005f3a67');
    expect(credentialSalt()).toHaveLength(32); expect(generatePassword()).toHaveLength(16);
  });
  it('uses native Web Crypto when present', async () => {
    expect(await credentialHash('password','salt')).toBe('291e247d155354e48fec2b579637782446821935fc96a5a08a0b7885179c408b');
  });
});
