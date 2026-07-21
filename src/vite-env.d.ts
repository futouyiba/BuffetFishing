/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_V7_RUNTIME_TELEMETRY_ENDPOINT?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
