// Service configuration. Values can be overridden per environment at startup.
export const config = {
  publicBaseUrl: 'https://profiles.example.com',
  limits: {
    jsonBodyBytes: 1_000_000,
  },
};
