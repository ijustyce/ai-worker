import { useTranslation } from '@/i18n'
import { Separator } from '@/components/ui/separator'
import { AccountForm } from './account-form'

export function SettingsAccount() {
  const { t } = useTranslation('settings')
  return (
    <div className='flex w-full flex-col gap-10 overflow-y-auto pe-4 pb-12'>
      <section>
        <h3 className='text-lg font-medium'>{t('account.title')}</h3>
        <p className='text-sm text-muted-foreground'>{t('account.desc')}</p>
        <Separator className='my-4' />
        <div className='lg:max-w-xl'>
          <AccountForm />
        </div>
      </section>
    </div>
  )
}
