import { describe, expect, it } from 'vitest'
import type { Note } from '../data/schema'
import {
  getNoteTimeGroupKey,
  getNotesForTab,
  groupNotesByTime,
  isWithinRecentMonth,
  sortNotesForTab,
} from './time-groups'

const NOW = new Date(2026, 11, 27, 12, 0, 0)

const daysBefore = (days: number) => {
  const date = new Date(NOW)
  date.setDate(date.getDate() - days)
  date.setHours(0, 0, 0, 0)
  return date
}

// 覆盖各周分组、越界笔记与收藏场景的最小数据集：[浏览于几天前, 是否收藏]。
const SEEDS: Array<[number, boolean]> = [
  [0, true],
  [1, true],
  [2, false],
  [4, true],
  [6, false],
  [8, true],
  [10, false],
  [12, true],
  [13, false],
  [15, true],
  [17, false],
  [20, false],
  [22, true],
  [25, false],
  [28, true],
  [45, false],
]

function getNotes(): Note[] {
  return SEEDS.map(([viewedDaysAgo, favorited], index) => ({
    id: `note-${index}`,
    title: `note-${viewedDaysAgo}`,
    excerpt: '',
    content: '',
    visibility: 'private' as const,
    type: 'note' as const,
    source: 'personal' as const,
    location: 'workspace' as const,
    owner: 'me' as const,
    lastViewedAt: daysBefore(viewedDaysAgo),
    lastEditedAt: daysBefore(viewedDaysAgo),
    favorited,
    favoritedAt: favorited ? daysBefore(viewedDaysAgo) : null,
  }))
}

describe('notes time groups', () => {
  it('treats the recent window as 30 calendar days', () => {
    expect(isWithinRecentMonth(daysBefore(0), NOW)).toBe(true)
    expect(isWithinRecentMonth(daysBefore(29), NOW)).toBe(true)
    expect(isWithinRecentMonth(daysBefore(30), NOW)).toBe(false)
    expect(isWithinRecentMonth(daysBefore(45), NOW)).toBe(false)
  })

  it('maps dates into consecutive 7-day blocks', () => {
    expect(getNoteTimeGroupKey(daysBefore(0), NOW)).toBe('week1')
    expect(getNoteTimeGroupKey(daysBefore(6), NOW)).toBe('week1')
    expect(getNoteTimeGroupKey(daysBefore(7), NOW)).toBe('week2')
    expect(getNoteTimeGroupKey(daysBefore(13), NOW)).toBe('week2')
    expect(getNoteTimeGroupKey(daysBefore(14), NOW)).toBe('week3')
    expect(getNoteTimeGroupKey(daysBefore(20), NOW)).toBe('week3')
    expect(getNoteTimeGroupKey(daysBefore(21), NOW)).toBe('week4')
    expect(getNoteTimeGroupKey(daysBefore(29), NOW)).toBe('week4')
    expect(getNoteTimeGroupKey(daysBefore(30), NOW)).toBe('older')
  })

  it('shows only notes from the last month in recent tabs', () => {
    const notes = getNotes()

    expect(getNotesForTab(notes, 'viewed', NOW)).toHaveLength(15)
    expect(getNotesForTab(notes, 'edited', NOW)).toHaveLength(15)
    expect(
      getNotesForTab(notes, 'viewed', NOW).some(
        (note) => note.title === 'note-45'
      )
    ).toBe(false)
  })

  it('sorts notes newest or oldest first for the active tab', () => {
    const notes = getNotes()
    const viewed = getNotesForTab(notes, 'viewed', NOW)

    const newest = sortNotesForTab(viewed, 'viewed', 'newest')
    const oldest = sortNotesForTab(viewed, 'viewed', 'oldest')

    expect(newest[0].title).toBe('note-0')
    expect(oldest[0].title).toBe('note-28')
  })

  it('groups notes into four 7-day blocks and omits empty blocks', () => {
    const notes = getNotes()
    const viewedGroups = groupNotesByTime(
      sortNotesForTab(getNotesForTab(notes, 'viewed', NOW), 'viewed', 'newest'),
      'viewed',
      NOW
    )

    expect(viewedGroups.map((group) => group.key)).toEqual([
      'week1',
      'week2',
      'week3',
      'week4',
    ])
    expect(viewedGroups.map((group) => group.notes.length)).toEqual([
      5, 4, 3, 3,
    ])
  })

  it('returns favourites regardless of when they were viewed', () => {
    const notes = getNotes()
    const favorites = getNotesForTab(notes, 'favorites', NOW)

    expect(favorites).toHaveLength(8)
    expect(favorites.every((note) => note.favorited)).toBe(true)
  })
})
