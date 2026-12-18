import { create } from 'zustand'
import { clampMaintenanceStep, sanitizeIsoTimestamp } from './maintenance-config'

export interface RuntimeMaintenancePayload {
  estimatedEndTime?: string | null
  step?: number | null
  messageVi?: string | null
  messageEn?: string | null
  retryAfterSeconds?: number | null
}

interface MaintenanceStoreState {
  runtimeActive: boolean
  estimatedEndTime: string | null
  step: number | null
  messageVi: string | null
  messageEn: string | null
  retryAfterSeconds: number | null
  detectedAt: number | null
  activateRuntimeMaintenance: (payload?: RuntimeMaintenancePayload) => void
  clearRuntimeMaintenance: () => void
}

const INITIAL_STATE = {
  runtimeActive: false,
  estimatedEndTime: null,
  step: null,
  messageVi: null,
  messageEn: null,
  retryAfterSeconds: null,
  detectedAt: null,
}

function sanitizeOptionalMessage(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  return trimmed.length > 0 ? trimmed.slice(0, 500) : null
}

function sanitizeRetryAfter(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) return null
  return Math.round(value)
}

export const useMaintenanceStore = create<MaintenanceStoreState>((set) => ({
  ...INITIAL_STATE,
  activateRuntimeMaintenance: (payload) => {
    const rawStep = payload?.step
    const nextStep =
      rawStep !== null && rawStep !== undefined && Number.isFinite(Number(rawStep))
        ? clampMaintenanceStep(rawStep)
        : null

    set({
      runtimeActive: true,
      estimatedEndTime: sanitizeIsoTimestamp(payload?.estimatedEndTime),
      step: nextStep,
      messageVi: sanitizeOptionalMessage(payload?.messageVi),
      messageEn: sanitizeOptionalMessage(payload?.messageEn),
      retryAfterSeconds: sanitizeRetryAfter(payload?.retryAfterSeconds),
      detectedAt: Date.now(),
    })
  },
  clearRuntimeMaintenance: () => set({ ...INITIAL_STATE }),
}))
