import {
  NotebookPen,
  ListTodo,
  FolderKanban,
  Workflow,
  Paperclip,
} from 'lucide-react'
import { type SidebarData } from '../types'

/** Builds the sidebar navigation data with translated group/item titles. */
export const getSidebarData = (t: (key: string) => string): SidebarData => ({
  user: {
    name: 'satnaing',
    email: 'satnaingdev@gmail.com',
    avatar: '/avatars/shadcn.jpg',
  },
  navGroups: [
    {
      title: t('general'),
      items: [
        {
          title: t('notes'),
          url: '/notes',
          icon: NotebookPen,
        },
        {
          title: t('tasks'),
          url: '/tasks',
          icon: ListTodo,
        },
        {
          title: t('projects'),
          url: '/projects',
          icon: FolderKanban,
        },
        {
          title: t('flowchart'),
          url: '/flowchart',
          icon: Workflow,
        },
      ],
    },
    {
      title: t('other'),
      items: [
        {
          title: t('attachments'),
          url: '/attachments',
          icon: Paperclip,
        },
      ],
    },
  ],
})
