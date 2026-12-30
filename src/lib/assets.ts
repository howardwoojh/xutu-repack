declare global {
  interface Window {
    __XUTU_ASSETS__?: Record<string, string>
  }
}

/** Resolve public assets for GitHub Pages and the self-contained HTML build. */
export function assetUrl(path: string) {
  const clean = path.replace(/^(?:\.\/|\/)+/, '')
  const embedded = typeof window === 'undefined' ? undefined : window.__XUTU_ASSETS__?.[clean]
  return embedded ?? `${import.meta.env.BASE_URL}${clean}`
}
