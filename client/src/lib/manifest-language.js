export function setManifestLanguage(language) {
  document
    .querySelector('link[rel="manifest"]')
    ?.setAttribute(
      'href',
      language === 'ar' ? '/manifest.ar.webmanifest' : '/manifest.webmanifest'
    );
}
