import { useTranslation } from '@/i18n'
import { Separator } from '@/components/ui/separator'
import { ChangePasswordForm } from '../account/change-password-form'

export function SettingsChangePassword() {
  const { t } = useTranslation('settings')
  return (
    <div className='flex w-full flex-col overflow-y-auto pe-4 pb-12'>
      <section>
        <h3 className='text-lg font-medium'>
          {t('account.changePassword.title')}
        </h3>
        <p className='text-sm text-muted-foreground'>
          {t('account.changePassword.desc')}
        </p>
        <Separator className='my-4' />
        <div className='lg:max-w-xl'>
          <ChangePasswordForm />
        </div>
      </section>
    </div>
  )
}