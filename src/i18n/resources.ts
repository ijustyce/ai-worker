import enAuth from './locales/en/auth.json'
import enAttachments from './locales/en/attachments.json'
import enComingSoon from './locales/en/coming-soon.json'
import enCommon from './locales/en/common.json'
import enConfig from './locales/en/config.json'
import enErrors from './locales/en/errors.json'
import enFlowchart from './locales/en/flowchart.json'
import enLayout from './locales/en/layout.json'
import enNotes from './locales/en/notes.json'
import enProjects from './locales/en/projects.json'
import enSettings from './locales/en/settings.json'
import enTasks from './locales/en/tasks.json'
import zhAuth from './locales/zh/auth.json'
import zhAttachments from './locales/zh/attachments.json'
import zhComingSoon from './locales/zh/coming-soon.json'
import zhCommon from './locales/zh/common.json'
import zhConfig from './locales/zh/config.json'
import zhErrors from './locales/zh/errors.json'
import zhFlowchart from './locales/zh/flowchart.json'
import zhLayout from './locales/zh/layout.json'
import zhNotes from './locales/zh/notes.json'
import zhProjects from './locales/zh/projects.json'
import zhSettings from './locales/zh/settings.json'
import zhTasks from './locales/zh/tasks.json'

export const resources = {
  en: {
    common: enCommon,
    layout: enLayout,
    attachments: enAttachments,
    config: enConfig,
    settings: enSettings,
    notes: enNotes,
    tasks: enTasks,
    projects: enProjects,
    flowchart: enFlowchart,
    auth: enAuth,
    errors: enErrors,
    'coming-soon': enComingSoon,
  },
  zh: {
    common: zhCommon,
    layout: zhLayout,
    attachments: zhAttachments,
    config: zhConfig,
    settings: zhSettings,
    notes: zhNotes,
    tasks: zhTasks,
    projects: zhProjects,
    flowchart: zhFlowchart,
    auth: zhAuth,
    errors: zhErrors,
    'coming-soon': zhComingSoon,
  },
} as const
