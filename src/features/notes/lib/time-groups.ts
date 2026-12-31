import { differenceInCalendarDays } from 'date-fns'
import { type Note, type NoteTab } from '../data/schema'

export const RECENT_WINDOW_DAYS = 30
export const DAYS_PER_GROUP = 7

export type NoteTimeGroupKey = 'week1' | 'week2' | 'week3' | 'week4' | 'older'

export type NoteTimeGroup = {
  key: NoteTimeGroupKey
  notes: Note[]
}

export const noteTimeGroupOrder: NoteTimeGroupKey[] = [
  'week1',
  'week2',
  'week3',
  'week4',
  'older',
]

export function getNoteTabDate(note: Note, tab: NoteTab): Date | null {
  if (tab === 'viewed') return note.lastViewedAt
  if (tab === 'edited') return note.lastEditedAt
  return note.favoritedAt
}

export function isWithinRecentMonth(date: Date, now: Date = new Date()) {
  const days = differenceInCalendarDays(now, date)
  return days >= 0 && days < RECENT_WINDOW_DAYS
}

export function getNoteTimeGroupKey(
  date: Date,
  now: Date = new Date()
): NoteTimeGroupKey {
  const days = differenceInCalendarDays(now, date)

  if (days < DAYS_PER_GROUP) return 'week1'
  if (days < DAYS_PER_GROUP * 2) return 'week2'
  if (days < DAYS_PER_GROUP * 3) return 'week3'
  if (days < RECENT_WINDOW_DAYS) return 'week4'
  return 'older'
}

/** Filters a tab's notes to the applicable time window. */
export function getNotesForTab(
  notes: Note[],
  tab: NoteTab,
  now: Date = new Date()
): Note[] {
  if (tab === 'favorites') {
    return notes.filter((note) => note.favorited && note.favoritedAt)
  }

  return notes.filter((note) => {
    const date = getNoteTabDate(note, tab)
    return date ? isWithinRecentMonth(date, now) : false
  })
}

/** Sorts notes for a tab by its relevant timestamp. */
export function sortNotesForTab(
  notes: Note[],
  tab: NoteTab,
  order: 'newest' | 'oldest'
) {
  const direction = order === 'newest' ? -1 : 1

  return [...notes].sort((a, b) => {
    const aTime = getNoteTabDate(a, tab)?.getTime() ?? 0
    const bTime = getNoteTabDate(b, tab)?.getTime() ?? 0
    return (aTime - bTime) * direction
  })
}

/** Splits notes into consecutive 7-day blocks, omitting empty blocks. */
export function groupNotesByTime(
  notes: Note[],
  tab: NoteTab,
  now: Date = new Date()
): NoteTimeGroup[] {
  const groups = new Map<NoteTimeGroupKey, Note[]>(
    noteTimeGroupOrder.map((key) => [key, []])
  )

  for (const note of notes) {
    const date = getNoteTabDate(note, tab)
    if (!date) continue
    const key = getNoteTimeGroupKey(date, now)
    groups.get(key)!.push(note)
  }

  return noteTimeGroupOrder
    .map((key) => ({ key, notes: groups.get(key)! }))
    .filter((group) => group.notes.length > 0)
}
