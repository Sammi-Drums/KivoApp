// Injects secrets from .env.local (gitignored) into app.json at build time.
// For EAS builds, set MAPS_API_KEY with: eas env:create --name MAPS_API_KEY
export default ({ config }) => ({
  ...config,
  android: {
    ...config.android,
    config: {
      ...config.android?.config,
      googleMaps: { apiKey: process.env.MAPS_API_KEY },
    },
  },
});
