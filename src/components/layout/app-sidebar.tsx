import { useTranslation } from '@/i18n'
// import { AppTitle } from './app-title'
import { useLayout } from '@/context/layout-provider'
import {
  Sidebar,
  SidebarContent,
  SidebarHeader,
  SidebarRail,
} from '@/components/ui/sidebar'
import { getSidebarData } from './data/sidebar-data'
import { NavGroup } from './nav-group'
import { WorkspaceSwitcher } from './workspace-switcher'

export function AppSidebar() {
  const { t } = useTranslation('layout')
  const { collapsible, variant } = useLayout()
  const sidebarData = getSidebarData(t)
  return (
    <Sidebar collapsible={collapsible} variant={variant}>
      <SidebarHeader>
        <WorkspaceSwitcher />
      </SidebarHeader>
      <SidebarContent>
        {sidebarData.navGroups.map((props) => (
          <NavGroup key={props.title} {...props} />
        ))}
      </SidebarContent>
      <SidebarRail />
    </Sidebar>
  )
}
