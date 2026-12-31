import { Logo } from '@/assets/logo'
import { useTranslation } from '@/i18n'

type AuthLayoutProps = {
  children: React.ReactNode
}

export function AuthLayout({ children }: AuthLayoutProps) {
  const { t } = useTranslation('auth')
  return (
    <div className='container grid h-svh w-full max-w-none grid-cols-1 items-center justify-center'>
      <div className='mx-auto flex w-full flex-col justify-center space-y-2 py-8 sm:p-8'>
        <div className='mb-4 flex items-center justify-center'>
          <Logo className='me-2' />
          <h1 className='text-xl font-medium'>{t('brand')}</h1>
        </div>
        {children}
      </div>
    </div>
  )
}
