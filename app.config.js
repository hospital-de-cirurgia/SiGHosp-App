const fs = require('node:fs')

module.exports = ({ config }) => {
  const file = process.env.GOOGLE_SERVICES_JSON || './google-services.json'
  const configured = fs.existsSync(file)
  return {
    ...config,
    android: { ...config.android, ...(configured && { googleServicesFile: file }) },
    extra: { ...config.extra, androidPush: configured },
    plugins: [
      ...config.plugins,
      ...(configured ? [['expo-notifications', { defaultChannel: 'events', color: '#D4AF37', icon: './assets/notification-icon.png' }]] : []),
    ],
  }
}
