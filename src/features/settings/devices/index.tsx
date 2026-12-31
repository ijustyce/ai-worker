import { useTranslation } from '@/i18n'
import { Separator } from '@/components/ui/separator'
import { DevicesList } from '../account/devices-list'

export function SettingsDevices() {
  const { t } = useTranslation('settings')
  return (
    <div className='flex w-full flex-col'>
      <div className='flex-none'>
        <h3 className='text-lg font-medium'>{t('devices.title')}</h3>
        <p className='text-sm text-muted-foreground'>{t('devices.desc')}</p>
      </div>
      <Separator className='my-4 flex-none' />
      <div className='faded-bottom h-full w-full overflow-y-auto scroll-smooth pe-4 pb-12'>
        <DevicesList />
      </div>
    </div>
  )
}