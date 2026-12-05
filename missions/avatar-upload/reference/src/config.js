// Service configuration. Values can be overridden per environment at startup.
export const config = {
  publicBaseUrl: 'https://profiles.example.com',
  limits: {
    jsonBodyBytes: 1_000_000,
    avatarBytes: 2 * 1024 * 1024,
  },
  uploads: {
    avatarTypes: ['png', 'webp'],
  },
};
