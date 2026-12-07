// Reads app.json and checks release builds before they are made.
// A store build must talk to the public HTTPS backend: without
// EXPO_PUBLIC_API_URL the app would look for a server on the phone itself.
module.exports = ({ config }) => {
  const profile = process.env.EAS_BUILD_PROFILE;
  if (profile === 'production' || profile === 'preview') {
    const url = process.env.EXPO_PUBLIC_API_URL ?? '';
    if (!/^https:\/\/[^/\s]+/.test(url)) {
      throw new Error(
        `The ${profile} build needs EXPO_PUBLIC_API_URL set to the HTTPS address of the FinMind backend ` +
          `(for example with: eas env:create --environment ${profile} --name EXPO_PUBLIC_API_URL --value https://…).`,
      );
    }
  }
  return config;
};
