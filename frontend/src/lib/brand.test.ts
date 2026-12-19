import { describe, expect, it } from 'vitest';
import { brand, isDemoAdminEmail, legacyStoragePrefixes, storagePrefix } from './brand';

describe('KirayaBook branding', () => {
  it('identifies the CRM and its creator', () => {
    expect(brand.name).toBe('KirayaBook');
    expect(brand.platform).toBe('KirayaBook Platform');
    expect(brand.creator).toBe('Invincible Systems');
    expect(brand.credit).toBe('Powered by Invincible Systems');
    expect(brand.supportEmail).toBe('support@kirayabook.example');
  });

  it('recognizes demo admin aliases without treating arbitrary emails as demo accounts', () => {
    expect(isDemoAdminEmail(brand.demoAdminEmail)).toBe(true);
    expect(isDemoAdminEmail(' ADMIN@PGROVA.EXAMPLE ')).toBe(true);
    expect(isDemoAdminEmail('admin@staywise.example')).toBe(true);
    expect(isDemoAdminEmail('someone@kirayabook.example')).toBe(false);
    expect(isDemoAdminEmail()).toBe(false);
    expect(storagePrefix).toBe('kirayabook-demo-');
    expect(legacyStoragePrefixes).toEqual(['pgrova-demo-', 'staywise-demo-']);
  });
});
