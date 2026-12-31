import { createFileRoute } from '@tanstack/react-router'
import { SettingsDevices } from '@/features/settings/devices'

export const Route = createFileRoute('/_authenticated/settings/devices')({
  component: SettingsDevices,
})