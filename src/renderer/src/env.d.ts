/// <reference types="vite/client" />

import type { AutomationCenterApi } from '../../shared/types/api'

declare global {
  interface Window {
    api: AutomationCenterApi
  }
}

export {}
