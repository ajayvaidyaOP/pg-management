export const brand = {
  name: 'KirayaBook',
  slug: 'kirayabook',
  platform: 'KirayaBook Platform',
  tagline: 'Good spaces. Better living.',
  creator: 'Invincible Systems',
  credit: 'Powered by Invincible Systems',
  supportEmail: 'support@kirayabook.example',
  demoAdminEmail: 'admin@kirayabook.example',
} as const;

// Keep existing browser data and demo access when upgrading from earlier product names.
export const legacyDemoAdminEmails = ['admin@pgrova.example', 'admin@staywise.example'] as const;
export const isDemoAdminEmail = (email?: string) => !!email && [brand.demoAdminEmail, ...legacyDemoAdminEmails].some(value => value === email.trim().toLowerCase());
export const legacyStoragePrefixes = ['pgrova-demo-', 'staywise-demo-'] as const;
export const legacyStoragePrefix = legacyStoragePrefixes[0];
export const storagePrefix = `${brand.slug}-demo-`;
