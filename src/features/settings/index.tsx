import { Outlet } from '@tanstack/react-router'
import { useTranslation } from '@/i18n'
import { Monitor, Laptop, KeyRound, Palette, Wrench } from 'lucide-react'
import { Separator } from '@/components/ui/separator'
import { ConfigDrawer } from '@/components/config-drawer'
import { Header } from '@/components/layout/header'
import { Main } from '@/components/layout/main'
import { ProfileDropdown } from '@/components/profile-dropdown'
import { Search } from '@/components/search'
import { ThemeSwitch } from '@/components/theme-switch'
import { SidebarNav } from './components/sidebar-nav'

export function Settings() {
  const { t } = useTranslation('settings')

  const sidebarNavItems = [
    {
      title: t('sidebar.account'),
      href: '/settings/account',
      icon: <Wrench size={18} />,
    },
    {
      title: t('sidebar.changePassword'),
      href: '/settings/password',
      icon: <KeyRound size={18} />,
    },
    {
      title: t('sidebar.devices'),
      href: '/settings/devices',
      icon: <Laptop size={18} />,
    },
    {
      title: t('sidebar.appearance'),
      href: '/settings/appearance',
      icon: <Palette size={18} />,
    },
    {
      title: t('sidebar.display'),
      href: '/settings/display',
      icon: <Monitor size={18} />,
    },
  ]

  return (
    <>
      {/* ===== Top Heading ===== */}
      <Header>
        <Search className='me-auto' />
        <ThemeSwitch />
        <ConfigDrawer />
        <ProfileDropdown />
      </Header>

      <Main fixed>
        <div className='space-y-0.5'>
          <h1 className='text-2xl font-bold tracking-tight md:text-3xl'>
            {t('pageTitle')}
          </h1>
          <p className='text-muted-foreground'>{t('pageDesc')}</p>
        </div>
        <Separator className='my-4 lg:my-6' />
        <div className='flex flex-1 flex-col space-y-2 overflow-hidden md:space-y-2 lg:flex-row lg:space-y-0 lg:space-x-12'>
          <aside className='top-0 lg:sticky lg:w-1/5'>
            <SidebarNav items={sidebarNavItems} />
          </aside>
          <div className='flex w-full overflow-y-hidden p-1'>
            <Outlet />
          </div>
        </div>
      </Main>
    </>
  )
}
