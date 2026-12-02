'use client'

import { useState } from 'react'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import type { StudySession, StudySubject, Workspace, WorkspaceUpdater } from '@/lib/types'
import { formatDate, parseLocalISODate, todayISO, uid } from '@/lib/workspace-utils'
import { cn } from '@/lib/utils'
import { IconButton, SectionHeading, fieldCls } from '../primitives'

const NOTES_LIMIT = 1000
const TIME_PATTERN = /^(?:[01]\d|2[0-3]):[0-5]\d$/

export function StudyScheduleSection({ workspace, update }: { workspace: Workspace; update: WorkspaceUpdater }) {
  const sessions = workspace.studySessions ?? []
  const subjects = workspace.studySubjects ?? []
  const [adding, setAdding] = useState(false)
  const today = todayISO()

  function save(session: StudySession) {
    update((current) => {
      const currentSessions = current.studySessions ?? []
      const exists = currentSessions.some((item) => item.id === session.id)
      return {
        ...current,
        studySessions: exists
          ? currentSessions.map((item) => item.id === session.id ? session : item)
          : [...currentSessions, session],
      }
    })
  }

  function remove(id: string) {
    update((current) => ({
      ...current,
      studySessions: (current.studySessions ?? []).filter((session) => session.id !== id),
    }))
  }

  const upcoming = sessions
    .filter((session) => session.date >= today)
    .sort(compareSessions)
  const past = sessions
    .filter((session) => session.date < today)
    .sort((left, right) => compareSessions(right, left))

  return (
    <section id="study-schedule" aria-labelledby="study-schedule-heading" className="scroll-mt-28">
      <SectionHeading
        id="study-schedule-heading"
        index="03"
        title="Study Schedule"
        aside={
          !adding && (
            <button
              type="button"
              onClick={() => setAdding(true)}
              disabled={subjects.length === 0}
              title={subjects.length === 0 ? 'Add a subject before scheduling a study session.' : undefined}
              className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Plus className="size-3.5" aria-hidden="true" /> Add session
            </button>
          )
        }
      />

      {subjects.length === 0 && (
        <p className="mb-4 text-sm text-muted-foreground">Add a subject in Subjects &amp; Topics before scheduling a study session.</p>
      )}

      {adding && (
        <div className="mb-6">
          <SessionForm
            subjects={subjects}
            onCancel={() => setAdding(false)}
            onSave={(session) => {
              save(session)
              setAdding(false)
            }}
          />
        </div>
      )}

      {sessions.length === 0 && !adding ? (
        <div className="rounded-lg border border-dashed border-border px-6 py-10 text-center">
          <p className="font-serif text-2xl">No study sessions scheduled.</p>
          <p className="mt-1 text-sm text-muted-foreground">Add a session to plan focused study time for your subjects and topics.</p>
        </div>
      ) : (
        <div className="space-y-8">
          <SessionGroup
            title="Upcoming sessions"
            sessions={upcoming}
            subjects={subjects}
            emptyText="No upcoming study sessions."
            onSave={save}
            onDelete={remove}
          />
          <SessionGroup
            title="Past sessions"
            sessions={past}
            subjects={subjects}
            emptyText="No past study sessions."
            onSave={save}
            onDelete={remove}
            past
          />
        </div>
      )}
    </section>
  )
}

function compareSessions(left: StudySession, right: StudySession) {
  return left.date.localeCompare(right.date) || left.startTime.localeCompare(right.startTime)
}

function SessionGroup({
  title,
  sessions,
  subjects,
  emptyText,
  onSave,
  onDelete,
  past = false,
}: {
  title: string
  sessions: StudySession[]
  subjects: StudySubject[]
  emptyText: string
  onSave: (session: StudySession) => void
  onDelete: (id: string) => void
  past?: boolean
}) {
  return (
    <section aria-label={title}>
      <h3 className={cn('mb-3 text-xs font-medium uppercase tracking-[0.15em]', past ? 'text-muted-foreground' : 'text-accent')}>
        {title} <span className="opacity-60">{sessions.length}</span>
      </h3>
      {sessions.length === 0 ? (
        <p className="text-sm text-muted-foreground">{emptyText}</p>
      ) : (
        <ul className="divide-y divide-border rounded-lg border border-border bg-paper px-4">
          {sessions.map((session) => (
            <li key={session.id} className="py-4">
              <SessionRow
                session={session}
                subjects={subjects}
                onSave={onSave}
                onDelete={() => onDelete(session.id)}
                past={past}
              />
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function SessionRow({
  session,
  subjects,
  onSave,
  onDelete,
  past,
}: {
  session: StudySession
  subjects: StudySubject[]
  onSave: (session: StudySession) => void
  onDelete: () => void
  past: boolean
}) {
  const [editing, setEditing] = useState(false)
  const subject = subjects.find((item) => item.id === session.subjectId)
  const topic = subject?.topics.find((item) => item.id === session.topicId)

  return (
    <div className="flex items-start justify-between gap-4">
      {editing ? (
        <SessionForm
          initial={session}
          subjects={subjects}
          onCancel={() => setEditing(false)}
          onSave={(updated) => {
            onSave(updated)
            setEditing(false)
          }}
        />
      ) : (
        <>
          <div className="min-w-0">
            <h4 className={cn('font-serif text-xl leading-snug', past && 'text-muted-foreground')}>
              {subject?.name ?? 'Unknown subject'}
              {topic ? <span className="text-muted-foreground"> · {topic.title}</span> : null}
            </h4>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
              <time dateTime={session.date} className="text-muted-foreground">{formatDate(session.date)}</time>
              <span className="rounded-full bg-secondary px-2 py-0.5 text-muted-foreground">
                {session.startTime}–{session.endTime}
              </span>
              {past && <span className="rounded-full bg-secondary px-2 py-0.5 text-muted-foreground">Past</span>}
            </div>
            {session.notes && <p className="mt-2 whitespace-pre-wrap text-sm text-muted-foreground">{session.notes}</p>}
          </div>
          <div className="flex shrink-0 gap-0.5">
            <IconButton label={`Edit study session for ${subject?.name ?? 'subject'}`} onClick={() => setEditing(true)}>
              <Pencil className="size-3.5" />
            </IconButton>
            <IconButton label={`Delete study session for ${subject?.name ?? 'subject'}`} onClick={onDelete} className="hover:text-destructive">
              <Trash2 className="size-3.5" />
            </IconButton>
          </div>
        </>
      )}
    </div>
  )
}

function SessionForm({
  initial,
  subjects,
  onSave,
  onCancel,
}: {
  initial?: StudySession
  subjects: StudySubject[]
  onSave: (session: StudySession) => void
  onCancel: () => void
}) {
  const [subjectId, setSubjectId] = useState(initial?.subjectId ?? subjects[0]?.id ?? '')
  const [topicId, setTopicId] = useState(initial?.topicId ?? '')
  const [date, setDate] = useState(initial?.date ?? todayISO())
  const [startTime, setStartTime] = useState(initial?.startTime ?? '')
  const [endTime, setEndTime] = useState(initial?.endTime ?? '')
  const [notes, setNotes] = useState(initial?.notes ?? '')
  const [error, setError] = useState('')
  const selectedSubject = subjects.find((subject) => subject.id === subjectId)
  const topics = selectedSubject?.topics ?? []

  function submit(event: React.FormEvent) {
    event.preventDefault()
    const trimmedNotes = notes.trim()
    if (!selectedSubject) return setError('Choose a valid subject.')
    if (topicId && !topics.some((topic) => topic.id === topicId)) return setError('Choose a topic from the selected subject.')
    if (!parseLocalISODate(date)) return setError('Choose a valid session date.')
    if (!TIME_PATTERN.test(startTime) || !TIME_PATTERN.test(endTime)) return setError('Choose valid start and end times.')
    if (endTime <= startTime) return setError('The end time must be later than the start time.')
    if (trimmedNotes.length > NOTES_LIMIT) return setError(`Keep notes under ${NOTES_LIMIT} characters.`)

    onSave({
      id: initial?.id ?? uid(),
      subjectId,
      topicId: topicId || undefined,
      date,
      startTime,
      endTime,
      notes: trimmedNotes || undefined,
    })
  }

  return (
    <form onSubmit={submit} className="grid w-full gap-3 rounded-lg border border-border bg-paper p-4 sm:grid-cols-2">
      <div>
        <label htmlFor={`session-subject-${initial?.id ?? 'new'}`} className="mb-1.5 block text-xs text-muted-foreground">Subject</label>
        <select
          id={`session-subject-${initial?.id ?? 'new'}`}
          required
          value={subjectId}
          onChange={(event) => {
            setSubjectId(event.target.value)
            setTopicId('')
            if (error) setError('')
          }}
          className={fieldCls}
        >
          <option value="">Choose a subject</option>
          {subjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.name}</option>)}
        </select>
      </div>

      <div>
        <label htmlFor={`session-topic-${initial?.id ?? 'new'}`} className="mb-1.5 block text-xs text-muted-foreground">
          Topic <span className="text-muted-foreground/70">Optional</span>
        </label>
        <select
          id={`session-topic-${initial?.id ?? 'new'}`}
          value={topicId}
          onChange={(event) => {
            setTopicId(event.target.value)
            if (error) setError('')
          }}
          disabled={!selectedSubject || topics.length === 0}
          className={fieldCls}
        >
          <option value="">No topic</option>
          {topics.map((topic) => <option key={topic.id} value={topic.id}>{topic.title}</option>)}
        </select>
      </div>

      <div>
        <label htmlFor={`session-date-${initial?.id ?? 'new'}`} className="mb-1.5 block text-xs text-muted-foreground">Date</label>
        <input
          id={`session-date-${initial?.id ?? 'new'}`}
          type="date"
          required
          value={date}
          onChange={(event) => {
            setDate(event.target.value)
            if (error) setError('')
          }}
          className={fieldCls}
        />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor={`session-start-${initial?.id ?? 'new'}`} className="mb-1.5 block text-xs text-muted-foreground">Start time</label>
          <input
            id={`session-start-${initial?.id ?? 'new'}`}
            type="time"
            required
            value={startTime}
            onChange={(event) => {
              setStartTime(event.target.value)
              if (error) setError('')
            }}
            className={fieldCls}
          />
        </div>
        <div>
          <label htmlFor={`session-end-${initial?.id ?? 'new'}`} className="mb-1.5 block text-xs text-muted-foreground">End time</label>
          <input
            id={`session-end-${initial?.id ?? 'new'}`}
            type="time"
            required
            value={endTime}
            onChange={(event) => {
              setEndTime(event.target.value)
              if (error) setError('')
            }}
            className={fieldCls}
          />
        </div>
      </div>

      <div className="sm:col-span-2">
        <label htmlFor={`session-notes-${initial?.id ?? 'new'}`} className="mb-1.5 block text-xs text-muted-foreground">
          Notes <span className="text-muted-foreground/70">Optional</span>
        </label>
        <textarea
          id={`session-notes-${initial?.id ?? 'new'}`}
          maxLength={NOTES_LIMIT}
          rows={2}
          value={notes}
          onChange={(event) => {
            setNotes(event.target.value)
            if (error) setError('')
          }}
          placeholder="What will you focus on?"
          className={cn(fieldCls, 'resize-y')}
        />
      </div>

      {error && <p role="alert" className="text-sm text-destructive sm:col-span-2">{error}</p>}
      <div className="flex justify-end gap-2 sm:col-span-2">
        <button type="button" onClick={onCancel} className="rounded-md px-3 py-2 text-sm text-muted-foreground hover:bg-secondary">
          Cancel
        </button>
        <button type="submit" className="rounded-md bg-primary px-4 py-2 text-sm text-primary-foreground hover:opacity-90">
          {initial ? 'Save session' : 'Add session'}
        </button>
      </div>
    </form>
  )
}
