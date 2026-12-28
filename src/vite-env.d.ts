/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_ALPHA_VANTAGE_KEY: string;
  /** Puts the scene on `window` in a build that is recorded or measured */
  readonly VITE_TOWER_ON_WINDOW?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

