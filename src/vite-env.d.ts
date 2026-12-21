/// <reference types="vite/client" />

import type { PicortexApi } from '../electron/preload/index';

declare global {
  interface Window {
    picortex?: PicortexApi;
  }
}
