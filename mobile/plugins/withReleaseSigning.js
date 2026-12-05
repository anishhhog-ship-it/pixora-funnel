/**
 * Signs Android release builds with the private Pixora Funnel key kept in
 * mobile/credentials/ (git-ignored; see docs/ANDROID-SIGNING.md).
 *
 * This is a config plugin because `expo prebuild` regenerates android/, and the
 * template signs release builds with the public React Native debug key. Without
 * the key file, a release build stops with an error instead of shipping a
 * debug-signed or unsigned APK.
 */
const { withAppBuildGradle } = require('expo/config-plugins');

const MARKER = '// pixora: release signing';

const LOADER = `${MARKER} (mobile/plugins/withReleaseSigning.js)
def pixoraSigningFile = rootProject.file('../credentials/keystore.properties')
def pixoraSigning = new Properties()
if (pixoraSigningFile.exists()) {
    pixoraSigningFile.withInputStream { pixoraSigning.load(it) }
}
tasks.matching { it.name in ['packageRelease', 'bundleRelease'] }.configureEach {
    doFirst {
        if (!pixoraSigningFile.exists()) {
            throw new GradleException('The Pixora Funnel release key is missing. Restore mobile/credentials/ from your backup (docs/ANDROID-SIGNING.md).')
        }
    }
}

`;

const RELEASE_CONFIG = `release {
            if (pixoraSigningFile.exists()) {
                storeFile rootProject.file('../credentials/' + pixoraSigning['storeFile'])
                storePassword pixoraSigning['storePassword']
                keyAlias pixoraSigning['keyAlias']
                keyPassword pixoraSigning['keyPassword']
            }
        }
        `;

const TEMPLATE_CAUTION = /[ \t]*\/\/ Caution! In production, you need to generate your own keystore file\.\r?\n[ \t]*\/\/ see https:\/\/reactnative\.dev\/docs\/signed-apk-android\.\r?\n/;

function fail(what) {
  throw new Error(`withReleaseSigning: ${what} not found in android/app/build.gradle. The Expo template changed; update mobile/plugins/withReleaseSigning.js.`);
}

/** Adds the release signing config to app/build.gradle. Safe to run twice. */
function addReleaseSigning(src) {
  if (src.includes(MARKER)) return src;

  const androidAt = src.search(/^android \{/m);
  if (androidAt < 0) fail('"android {"');
  let out = src.slice(0, androidAt) + LOADER + src.slice(androidAt);

  const configsAt = out.indexOf('signingConfigs {');
  const debugAt = configsAt < 0 ? -1 : out.indexOf('debug {', configsAt);
  if (debugAt < 0) fail('"signingConfigs { debug {"');
  out = out.slice(0, debugAt) + RELEASE_CONFIG + out.slice(debugAt);

  const typesAt = out.indexOf('buildTypes {');
  const releaseAt = typesAt < 0 ? -1 : out.indexOf('release {', typesAt);
  const useDebug = 'signingConfig signingConfigs.debug';
  const useAt = releaseAt < 0 ? -1 : out.indexOf(useDebug, releaseAt);
  if (useAt < 0) fail('"buildTypes { release { signingConfig signingConfigs.debug"');
  out = out.slice(0, useAt) + 'signingConfig signingConfigs.release' + out.slice(useAt + useDebug.length);

  return out.replace(TEMPLATE_CAUTION, '');
}

function withReleaseSigning(config) {
  return withAppBuildGradle(config, (cfg) => {
    if (cfg.modResults.language !== 'groovy') {
      throw new Error('withReleaseSigning: expected a Groovy android/app/build.gradle.');
    }
    cfg.modResults.contents = addReleaseSigning(cfg.modResults.contents);
    return cfg;
  });
}

module.exports = withReleaseSigning;
module.exports.addReleaseSigning = addReleaseSigning;
