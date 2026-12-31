export type NoteVisibility = 'private' | 'team' | 'public'

export type NoteType = 'note' | 'doc' | 'checklist'

export type NoteSource = 'personal' | 'team'

export type NoteLocation = 'linux' | 'personal' | 'workspace'

export type NoteOwner = 'me' | 'lin' | 'chen'

export type NoteTab = 'viewed' | 'edited' | 'favorites'

export type Note = {
  id: string
  title: string
  excerpt: string
  content: string
  visibility: NoteVisibility
  type: NoteType
  source: NoteSource
  location: NoteLocation
  owner: NoteOwner
  lastViewedAt: Date
  lastEditedAt: Date
  favorited: boolean
  favoritedAt: Date | null
}
