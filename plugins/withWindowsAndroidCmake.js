const { AndroidConfig, withGradleProperties } = require('expo/config-plugins');

module.exports = function withWindowsAndroidCmake(config) {
  if (process.platform !== 'win32') {
    return config;
  }

  return withGradleProperties(config, (config) => {
    const { updateAndroidBuildProperty } = AndroidConfig.BuildProperties;
    // This SDK package bundles a Ninja version that handles long Windows paths.
    updateAndroidBuildProperty(config.modResults, 'android.cmakeVersion', '3.31.6');
    return config;
  });
};
