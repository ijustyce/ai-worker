import { useMemo, useState } from 'react'
import { getRouteApi } from '@tanstack/react-router'
import { useTranslation } from '@/i18n'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ConfigDrawer } from '@/components/config-drawer'
import { Header } from '@/components/layout/header'
import { Main } from '@/components/layout/main'
import { ProfileDropdown } from '@/components/profile-dropdown'
import { Search } from '@/components/search'
import { ThemeSwitch } from '@/components/theme-switch'
import { TasksDialogs } from './components/tasks-dialogs'
import { TasksProvider, useTasks } from './components/tasks-provider'
import { TasksTable } from './components/tasks-table'
import { getThisWeekRange } from './lib/week'

const route = getRouteApi('/_authenticated/tasks/')

type TaskTab = 'all' | 'weekly-todo' | 'weekly-done' | 'archived'

function TasksLayout() {
  const { t } = useTranslation('tasks')
  const { tasks } = useTasks()
  const navigate = route.useNavigate()
  const [tab, setTab] = useState<TaskTab>('all')

  const handleTabChange = (value: string) => {
    setTab(value as TaskTab)
    // Reset pagination when switching tabs
    navigate({ search: (prev) => ({ ...prev, page: 1 }) })
  }

  const data = useMemo(() => {
    if (tab === 'all') return tasks
    if (tab === 'archived')
      return tasks.filter((task) => task.status === 'archived')

    const { start, end } = getThisWeekRange()
    const weekly = tasks.filter(
      (task) =>
        task.dueDate !== null && task.dueDate >= start && task.dueDate < end
    )
    return tab === 'weekly-todo'
      ? weekly.filter(
          (task) => task.status !== 'done' && task.status !== 'archived'
        )
      : weekly.filter((task) => task.status === 'done')
  }, [tasks, tab])

  return (
    <Tabs
      value={tab}
      onValueChange={handleTabChange}
      className='flex flex-1 flex-col'
    >
      {/* ===== Top Heading ===== */}
      <Header fixed>
        <TabsList>
          <TabsTrigger value='all'>{t('tabs.all')}</TabsTrigger>
          <TabsTrigger value='weekly-todo'>{t('tabs.weeklyTodo')}</TabsTrigger>
          <TabsTrigger value='weekly-done'>{t('tabs.weeklyDone')}</TabsTrigger>
          <TabsTrigger value='archived'>{t('tabs.archived')}</TabsTrigger>
        </TabsList>
        <Search className='me-auto' />
        <ThemeSwitch />
        <ConfigDrawer />
        <ProfileDropdown />
      </Header>

      {/* ===== Main ===== */}
      <Main className='flex flex-1 flex-col gap-4 pt-2 sm:gap-6'>
        <TasksTable data={data} />
      </Main>
    </Tabs>
  )
}

export function Tasks() {
  return (
    <TasksProvider>
      <TasksLayout />
      <TasksDialogs />
    </TasksProvider>
  )
}
