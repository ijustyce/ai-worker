/**
 * Returns the current week range: Monday 00:00 (inclusive) to the next
 * Monday 00:00 (exclusive).
 */
export function getThisWeekRange(now: Date = new Date()) {
  const day = now.getDay() // 0 = Sunday
  const start = new Date(now)
  start.setDate(now.getDate() - ((day + 6) % 7))
  start.setHours(0, 0, 0, 0)
  const end = new Date(start)
  end.setDate(start.getDate() + 7)
  return { start, end }
}
