import { createFileRoute } from '@tanstack/react-router'
import { MaintenancePage } from '../app/components/maintenance-page'
import { getMaintenanceEnvConfig } from '../app/maintenance-config'
import { useMaintenanceStore } from '../app/maintenance-store'

export const Route = createFileRoute('/maintenance')({
  component: MaintenancePreviewRoute,
})

function MaintenancePreviewRoute() {
  const envConfig = getMaintenanceEnvConfig()
  const runtime = useMaintenanceStore()

  return (
    <MaintenancePage
      endTimeIso={runtime.runtimeActive && runtime.estimatedEndTime ? runtime.estimatedEndTime : envConfig.endTimeIso}
      step={runtime.runtimeActive && runtime.step !== null ? runtime.step : envConfig.step}
      messageVi={runtime.runtimeActive && runtime.messageVi ? runtime.messageVi : envConfig.messageVi}
      messageEn={runtime.runtimeActive && runtime.messageEn ? runtime.messageEn : envConfig.messageEn}
      supportEmail={envConfig.supportEmail}
      supportUrl={envConfig.supportUrl}
      isBuildLocked={envConfig.enabled}
      onClearRuntime={runtime.clearRuntimeMaintenance}
    />
  )
}
