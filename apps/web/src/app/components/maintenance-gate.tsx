import { useEffect, useState, type ReactNode } from 'react'
import {
  applyMaintenanceBypassEffect,
  getMaintenanceEnvConfig,
  readMaintenanceBypass,
  type MaintenanceBypassRuntime,
  type MaintenanceEnvConfig,
} from '../maintenance-config'
import { useMaintenanceStore } from '../maintenance-store'
import { MaintenancePage } from './maintenance-page'

export interface MaintenanceGateProps {
  children: ReactNode
  envConfigOverride?: MaintenanceEnvConfig
  bypassOverride?: boolean
  bypassRuntimeOverride?: MaintenanceBypassRuntime
}

export function MaintenanceGate({
  children,
  envConfigOverride,
  bypassOverride,
  bypassRuntimeOverride,
}: MaintenanceGateProps) {
  const envConfig = envConfigOverride ?? getMaintenanceEnvConfig()
  const runtimeActive = useMaintenanceStore((state) => state.runtimeActive)
  const runtimeEndTime = useMaintenanceStore((state) => state.estimatedEndTime)
  const runtimeStep = useMaintenanceStore((state) => state.step)
  const runtimeMessageVi = useMaintenanceStore((state) => state.messageVi)
  const runtimeMessageEn = useMaintenanceStore((state) => state.messageEn)
  const clearRuntimeMaintenance = useMaintenanceStore((state) => state.clearRuntimeMaintenance)

  const [bypassState] = useState(() =>
    bypassOverride !== undefined
      ? { active: bypassOverride, action: 'none' as const }
      : readMaintenanceBypass(envConfig, bypassRuntimeOverride),
  )

  useEffect(() => {
    if (bypassOverride !== undefined || bypassState.action === 'none') return
    applyMaintenanceBypassEffect({ bypassKey: envConfig.bypassKey }, bypassState.action, bypassRuntimeOverride)
  }, [bypassOverride, bypassRuntimeOverride, bypassState.action, envConfig.bypassKey])

  const bypassActive = bypassOverride !== undefined ? bypassOverride : bypassState.active
  if (bypassActive || (!envConfig.enabled && !runtimeActive)) {
    return <>{children}</>
  }

  return (
    <MaintenancePage
      endTimeIso={runtimeActive && runtimeEndTime ? runtimeEndTime : envConfig.endTimeIso}
      step={runtimeActive && runtimeStep !== null ? runtimeStep : envConfig.step}
      messageVi={runtimeActive && runtimeMessageVi ? runtimeMessageVi : envConfig.messageVi}
      messageEn={runtimeActive && runtimeMessageEn ? runtimeMessageEn : envConfig.messageEn}
      supportEmail={envConfig.supportEmail}
      supportUrl={envConfig.supportUrl}
      isBuildLocked={envConfig.enabled}
      onClearRuntime={clearRuntimeMaintenance}
    />
  )
}
