/** Minimal translation function shape accepted by the factories below. */
export type TranslateFn = (key: string) => string

export const getStatuses = (t: TranslateFn) => [
  {
    label: t('status.toSchedule'),
    value: 'to schedule' as const,
  },
  {
    label: t('status.scheduled'),
    value: 'scheduled' as const,
  },
  {
    label: t('status.inProgress'),
    value: 'in progress' as const,
  },
  {
    label: t('status.done'),
    value: 'done' as const,
  },
  {
    label: t('status.archived'),
    value: 'archived' as const,
  },
]

// Eisenhower matrix ordering: neither urgent nor important first,
// urgent + important last.
export const getPriorities = (t: TranslateFn) => [
  {
    label: t('priority.low'),
    value: 'low' as const,
  },
  {
    label: t('priority.medium'),
    value: 'medium' as const,
  },
  {
    label: t('priority.high'),
    value: 'high' as const,
  },
  {
    label: t('priority.critical'),
    value: 'critical' as const,
  },
]

export const getLabels = (t: TranslateFn) => [
  {
    value: 'bug',
    label: t('label.bug'),
  },
  {
    value: 'feature',
    label: t('label.feature'),
  },
  {
    value: 'documentation',
    label: t('label.documentation'),
  },
]

// Value-only exports for non-UI consumers (e.g. route search-param
// validation). Labels are never rendered from these, so identity t is safe.
export const statuses = getStatuses((key) => key)
export const priorities = getPriorities((key) => key)