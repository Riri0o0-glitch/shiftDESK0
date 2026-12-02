'use client'

import { useState } from 'react'
import { Check, ChevronDown, Pencil, Plus, Trash2 } from 'lucide-react'
import type { DocumentItem, StudySession, StudySubject, StudyTopic, Workspace, WorkspaceUpdater } from '@/lib/types'
import { uid } from '@/lib/workspace-utils'
import { cn } from '@/lib/utils'
import { IconButton, SectionHeading, fieldCls } from '../primitives'

const SUBJECT_NAME_LIMIT = 100
const TOPIC_TITLE_LIMIT = 200

export function SubjectsTopicsSection({ workspace, update }: { workspace: Workspace; update: WorkspaceUpdater }) {
  const subjects = workspace.studySubjects ?? []
  const topicCount = subjects.reduce((total, subject) => total + subject.topics.length, 0)
  const completedCount = subjects.reduce(
    (total, subject) => total + subject.topics.filter((topic) => topic.completed).length,
    0,
  )
  const overallProgress = topicCount === 0 ? 0 : Math.round((completedCount / topicCount) * 100)
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set(subjects.map((subject) => subject.id)))
  const [addingSubject, setAddingSubject] = useState(false)
  const [subjectName, setSubjectName] = useState('')
  const [error, setError] = useState('')

  const updateSubjects = (change: (current: StudySubject[]) => StudySubject[]) =>
    update((current) => ({ ...current, studySubjects: change(current.studySubjects ?? []) }))

  function addSubject(event: React.FormEvent) {
    event.preventDefault()
    const name = subjectName.trim()
    if (!name) return setError('Enter a subject name.')
    if (name.length > SUBJECT_NAME_LIMIT) return setError(`Keep subject names under ${SUBJECT_NAME_LIMIT} characters.`)

    const subject: StudySubject = { id: uid(), name, topics: [] }
    updateSubjects((current) => [...current, subject])
    setExpanded((current) => new Set(current).add(subject.id))
    setSubjectName('')
    setAddingSubject(false)
    setError('')
  }

  function toggleExpanded(id: string) {
    setExpanded((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  return (
    <section id="subjects-topics" aria-labelledby="subjects-topics-heading" className="scroll-mt-28">
      <SectionHeading
        id="subjects-topics-heading"
        index="01"
        title="Subjects & Topics"
        aside={
          !addingSubject && (
            <button type="button" onClick={() => setAddingSubject(true)} className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground">
              <Plus className="size-3.5" aria-hidden="true" /> Add subject
            </button>
          )
        }
      />

      <div className="mb-6 rounded-lg border border-border bg-paper p-4">
        <div className="flex items-center justify-between gap-3 text-sm">
          <span className="font-medium">Overall study progress</span>
          <span className="text-muted-foreground">{completedCount} of {topicCount} topics · {overallProgress}%</span>
        </div>
        <div
          className="mt-3 h-2 overflow-hidden rounded-full bg-secondary"
          role="progressbar"
          aria-label="Overall study progress"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={overallProgress}
        >
          <div className="h-full rounded-full bg-accent transition-[width]" style={{ width: `${overallProgress}%` }} />
        </div>
      </div>

      {addingSubject && (
        <form onSubmit={addSubject} className="mb-5 grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto_auto]">
          <label htmlFor="new-study-subject" className="sr-only">Subject name</label>
          <input
            id="new-study-subject"
            autoFocus
            maxLength={SUBJECT_NAME_LIMIT}
            value={subjectName}
            onChange={(event) => {
              setSubjectName(event.target.value)
              if (error) setError('')
            }}
            placeholder="e.g. Data Structures"
            className={fieldCls}
            aria-invalid={Boolean(error)}
          />
          <button type="button" onClick={() => { setAddingSubject(false); setSubjectName(''); setError('') }} className="rounded-md px-3 py-2 text-sm text-muted-foreground hover:bg-secondary">
            Cancel
          </button>
          <button type="submit" className="inline-flex items-center justify-center gap-1.5 rounded-md bg-primary px-4 py-2 text-sm text-primary-foreground hover:opacity-90">
            <Plus className="size-4" aria-hidden="true" /> Save subject
          </button>
          {error && <p role="alert" className="text-sm text-destructive sm:col-span-3">{error}</p>}
        </form>
      )}

      {subjects.length === 0 && !addingSubject ? (
        <div className="rounded-lg border border-dashed border-border px-6 py-10 text-center">
          <p className="font-serif text-2xl">No subjects yet.</p>
          <p className="mt-1 text-sm text-muted-foreground">Add a subject to start organizing your study topics.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {subjects.map((subject) => (
            <SubjectCard
              key={subject.id}
              subject={subject}
              expanded={expanded.has(subject.id)}
              linkedResources={workspace.documents.filter((document) => document.studyResource)}
              linkedSessions={workspace.studySessions ?? []}
              linkedExamCount={(workspace.studyExams ?? []).filter((exam) => exam.subjectId === subject.id).length}
              linkedSessionCount={(workspace.studySessions ?? []).filter((session) => session.subjectId === subject.id).length}
              linkedResourceCount={workspace.documents.filter((document) => document.studyResource?.subjectId === subject.id).length}
              onToggleExpanded={() => toggleExpanded(subject.id)}
              onRename={(name) => updateSubjects((current) => current.map((item) => item.id === subject.id ? { ...item, name } : item))}
              onDelete={() => {
                update((current) => ({
                  ...current,
                  studySubjects: (current.studySubjects ?? []).filter((item) => item.id !== subject.id),
                  studyExams: (current.studyExams ?? []).filter((exam) => exam.subjectId !== subject.id),
                  studySessions: (current.studySessions ?? []).filter((session) => session.subjectId !== subject.id),
                  documents: current.documents.map((document) => {
                    if (document.studyResource?.subjectId !== subject.id) return document
                    const unassociated = { ...document }
                    delete unassociated.studyResource
                    return unassociated
                  }),
                }))
                setExpanded((current) => {
                  const next = new Set(current)
                  next.delete(subject.id)
                  return next
                })
              }}
              onAddTopic={(topic) => updateSubjects((current) => current.map((item) => item.id === subject.id ? { ...item, topics: [...item.topics, topic] } : item))}
              onUpdateTopic={(topicId, change) => updateSubjects((current) => current.map((item) => item.id === subject.id
                ? { ...item, topics: item.topics.map((topic) => topic.id === topicId ? { ...topic, ...change } : topic) }
                : item))}
              onDeleteTopic={(topicId) => {
                update((current) => ({
                  ...current,
                  studySubjects: (current.studySubjects ?? []).map((item) => item.id === subject.id
                    ? { ...item, topics: item.topics.filter((topic) => topic.id !== topicId) }
                    : item),
                  studySessions: (current.studySessions ?? []).filter(
                    (session) => session.subjectId !== subject.id || session.topicId !== topicId,
                  ),
                  documents: current.documents.map((document) => {
                    const resource = document.studyResource
                    if (!resource || resource.subjectId !== subject.id || resource.topicId !== topicId) return document
                    const studyResource = { ...resource }
                    delete studyResource.topicId
                    return { ...document, studyResource }
                  }),
                }))
              }}
            />
          ))}
        </div>
      )}
    </section>
  )
}

function SubjectCard({
  subject,
  expanded,
  linkedResources,
  linkedSessions,
  linkedExamCount,
  linkedSessionCount,
  linkedResourceCount,
  onToggleExpanded,
  onRename,
  onDelete,
  onAddTopic,
  onUpdateTopic,
  onDeleteTopic,
}: {
  subject: StudySubject
  expanded: boolean
  linkedResources: DocumentItem[]
  linkedSessions: StudySession[]
  linkedExamCount: number
  linkedSessionCount: number
  linkedResourceCount: number
  onToggleExpanded: () => void
  onRename: (name: string) => void
  onDelete: () => void
  onAddTopic: (topic: StudyTopic) => void
  onUpdateTopic: (id: string, change: Partial<StudyTopic>) => void
  onDeleteTopic: (id: string) => void
}) {
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState(subject.name)
  const [nameError, setNameError] = useState('')
  const [addingTopic, setAddingTopic] = useState(false)
  const [topicTitle, setTopicTitle] = useState('')
  const [topicError, setTopicError] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)
  const complete = subject.topics.filter((topic) => topic.completed).length
  const progress = subject.topics.length === 0 ? 0 : Math.round((complete / subject.topics.length) * 100)

  function saveName(event: React.FormEvent) {
    event.preventDefault()
    const trimmed = name.trim()
    if (!trimmed) return setNameError('Enter a subject name.')
    if (trimmed.length > SUBJECT_NAME_LIMIT) return setNameError(`Keep subject names under ${SUBJECT_NAME_LIMIT} characters.`)
    onRename(trimmed)
    setEditing(false)
    setNameError('')
  }

  function addTopic(event: React.FormEvent) {
    event.preventDefault()
    const title = topicTitle.trim()
    if (!title) return setTopicError('Enter a topic name.')
    if (title.length > TOPIC_TITLE_LIMIT) return setTopicError(`Keep topic names under ${TOPIC_TITLE_LIMIT} characters.`)
    onAddTopic({ id: uid(), title, completed: false })
    setTopicTitle('')
    setAddingTopic(false)
    setTopicError('')
  }

  return (
    <article className="overflow-hidden rounded-lg border border-border bg-paper">
      <div className="flex items-start gap-3 p-4">
        <button
          type="button"
          aria-label={`${expanded ? 'Collapse' : 'Expand'} ${subject.name}`}
          aria-expanded={expanded}
          aria-controls={`topics-${subject.id}`}
          onClick={onToggleExpanded}
          className="mt-0.5 inline-flex size-8 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground"
        >
          <ChevronDown className={cn('size-4 transition-transform', !expanded && '-rotate-90')} aria-hidden="true" />
        </button>

        <div className="min-w-0 flex-1">
          {editing ? (
            <form onSubmit={saveName} className="flex flex-wrap gap-2">
              <label htmlFor={`subject-name-${subject.id}`} className="sr-only">Rename subject</label>
              <input
                id={`subject-name-${subject.id}`}
                autoFocus
                maxLength={SUBJECT_NAME_LIMIT}
                value={name}
                onChange={(event) => {
                  setName(event.target.value)
                  if (nameError) setNameError('')
                }}
                className={cn(fieldCls, 'min-w-40 flex-1')}
                aria-invalid={Boolean(nameError)}
              />
              <button type="button" onClick={() => { setEditing(false); setName(subject.name); setNameError('') }} className="rounded-md px-3 py-2 text-sm text-muted-foreground hover:bg-secondary">
                Cancel
              </button>
              <button type="submit" className="rounded-md bg-primary px-3 py-2 text-sm text-primary-foreground">Save</button>
              {nameError && <p role="alert" className="w-full text-sm text-destructive">{nameError}</p>}
            </form>
          ) : (
            <>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="font-serif text-xl leading-snug">{subject.name}</h3>
                <p className="text-xs text-muted-foreground">{complete}/{subject.topics.length} topics · {progress}%</p>
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-secondary" aria-hidden="true">
                <div className="h-full rounded-full bg-accent transition-[width]" style={{ width: `${progress}%` }} />
              </div>
            </>
          )}
        </div>

        {!editing && (
          <div className="flex shrink-0 gap-0.5">
            <IconButton label={`Rename ${subject.name}`} onClick={() => { setName(subject.name); setEditing(true) }}>
              <Pencil className="size-3.5" />
            </IconButton>
            <IconButton
              label={`Delete ${subject.name}`}
              onClick={() => linkedExamCount > 0 || linkedSessionCount > 0 || linkedResourceCount > 0 ? setConfirmDelete(true) : onDelete()}
              className="hover:text-destructive"
            >
              <Trash2 className="size-3.5" />
            </IconButton>
          </div>
        )}
      </div>

      {confirmDelete && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 border-t border-destructive/20 bg-destructive/5 px-4 py-3">
          <p className="text-sm text-destructive">
            Deleting this subject will also delete {linkedExamCount} linked exam{linkedExamCount === 1 ? '' : 's'} and {linkedSessionCount} linked study session{linkedSessionCount === 1 ? '' : 's'}, and remove {linkedResourceCount} resource association{linkedResourceCount === 1 ? '' : 's'}. Uploaded files will remain in Documents.
          </p>
          <div className="flex gap-2">
            <button type="button" onClick={() => setConfirmDelete(false)} className="rounded-md px-3 py-1.5 text-sm text-muted-foreground hover:bg-secondary">
              Cancel
            </button>
            <button type="button" onClick={onDelete} className="rounded-md bg-destructive px-3 py-1.5 text-sm text-destructive-foreground">
              Delete subject and linked items
            </button>
          </div>
        </div>
      )}

      <div id={`topics-${subject.id}`} hidden={!expanded} className="border-t border-border px-4 pb-4 pl-14">
        {subject.topics.length === 0 && !addingTopic ? (
          <p className="py-4 text-sm text-muted-foreground">No topics yet. Add the first topic for this subject.</p>
        ) : (
          <ul className="divide-y divide-border">
            {subject.topics.map((topic) => (
              <TopicRow
                key={topic.id}
                topic={topic}
                linkedSessionCount={linkedSessions.filter(
                  (session) => session.subjectId === subject.id && session.topicId === topic.id,
                ).length}
                linkedResourceCount={linkedResources.filter(
                  (document) => document.studyResource?.subjectId === subject.id && document.studyResource.topicId === topic.id,
                ).length}
                onUpdate={(change) => onUpdateTopic(topic.id, change)}
                onDelete={() => onDeleteTopic(topic.id)}
              />
            ))}
          </ul>
        )}

        {addingTopic ? (
          <form onSubmit={addTopic} className="mt-3 grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto_auto]">
            <label htmlFor={`new-topic-${subject.id}`} className="sr-only">Topic name</label>
            <input
              id={`new-topic-${subject.id}`}
              autoFocus
              maxLength={TOPIC_TITLE_LIMIT}
              value={topicTitle}
              onChange={(event) => {
                setTopicTitle(event.target.value)
                if (topicError) setTopicError('')
              }}
              placeholder="Topic name"
              className={fieldCls}
              aria-invalid={Boolean(topicError)}
            />
            <button type="button" onClick={() => { setAddingTopic(false); setTopicTitle(''); setTopicError('') }} className="rounded-md px-3 py-2 text-sm text-muted-foreground hover:bg-secondary">
              Cancel
            </button>
            <button type="submit" className="rounded-md bg-primary px-3 py-2 text-sm text-primary-foreground">Save topic</button>
            {topicError && <p role="alert" className="text-sm text-destructive sm:col-span-3">{topicError}</p>}
          </form>
        ) : (
          <button type="button" onClick={() => setAddingTopic(true)} className="mt-3 inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground">
            <Plus className="size-3.5" aria-hidden="true" /> Add topic
          </button>
        )}
      </div>
    </article>
  )
}

function TopicRow({
  topic,
  linkedSessionCount,
  linkedResourceCount,
  onUpdate,
  onDelete,
}: {
  topic: StudyTopic
  linkedSessionCount: number
  linkedResourceCount: number
  onUpdate: (change: Partial<StudyTopic>) => void
  onDelete: () => void
}) {
  const [editing, setEditing] = useState(false)
  const [title, setTitle] = useState(topic.title)
  const [error, setError] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)

  function save(event: React.FormEvent) {
    event.preventDefault()
    const trimmed = title.trim()
    if (!trimmed) return setError('Enter a topic name.')
    if (trimmed.length > TOPIC_TITLE_LIMIT) return setError(`Keep topic names under ${TOPIC_TITLE_LIMIT} characters.`)
    onUpdate({ title: trimmed })
    setEditing(false)
    setError('')
  }

  return (
    <li className="flex min-h-12 items-center gap-2 py-2">
      <button
        type="button"
        role="checkbox"
        aria-checked={topic.completed}
        aria-label={topic.completed ? `Mark "${topic.title}" as pending` : `Mark "${topic.title}" as completed`}
        onClick={() => onUpdate({ completed: !topic.completed })}
        className={cn(
          'inline-flex size-5 shrink-0 items-center justify-center rounded-[5px] border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2',
          topic.completed ? 'border-accent bg-accent text-accent-foreground' : 'border-foreground/30 hover:border-accent',
        )}
      >
        {topic.completed && <Check className="size-3.5" strokeWidth={3} aria-hidden="true" />}
      </button>

      {editing ? (
        <form onSubmit={save} className="min-w-0 flex-1">
          <label htmlFor={`edit-topic-${topic.id}`} className="sr-only">Edit topic</label>
          <input
            id={`edit-topic-${topic.id}`}
            autoFocus
            maxLength={TOPIC_TITLE_LIMIT}
            value={title}
            onChange={(event) => {
              setTitle(event.target.value)
              if (error) setError('')
            }}
            className={cn(fieldCls, 'py-1.5')}
            aria-invalid={Boolean(error)}
          />
          {error && <p role="alert" className="mt-1 text-xs text-destructive">{error}</p>}
          <div className="mt-1 flex justify-end gap-2">
            <button type="button" onClick={() => { setEditing(false); setTitle(topic.title); setError('') }} className="rounded-md px-2 py-1 text-xs text-muted-foreground hover:bg-secondary">
              Cancel
            </button>
            <button type="submit" className="rounded-md bg-primary px-2 py-1 text-xs text-primary-foreground">Save</button>
          </div>
        </form>
      ) : (
        <span className={cn('min-w-0 flex-1 text-sm', topic.completed && 'text-muted-foreground line-through decoration-foreground/30')}>
          {topic.title}
        </span>
      )}

      {!editing && (
        <div className="flex shrink-0">
          <IconButton label={`Rename ${topic.title}`} onClick={() => { setTitle(topic.title); setEditing(true) }}>
            <Pencil className="size-3.5" />
          </IconButton>
          <IconButton
            label={`Delete ${topic.title}`}
            onClick={() => linkedSessionCount > 0 || linkedResourceCount > 0 ? setConfirmDelete(true) : onDelete()}
            className="hover:text-destructive"
          >
            <Trash2 className="size-3.5" />
          </IconButton>
        </div>
      )}
      {confirmDelete && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-destructive/5 p-2 sm:ml-7">
          <p className="text-xs text-destructive">
            Deleting this topic will also delete {linkedSessionCount} linked study session{linkedSessionCount === 1 ? '' : 's'} and remove this topic from {linkedResourceCount} resource{linkedResourceCount === 1 ? '' : 's'}.
          </p>
          <div className="flex gap-2">
            <button type="button" onClick={() => setConfirmDelete(false)} className="rounded-md px-2 py-1 text-xs text-muted-foreground hover:bg-secondary">
              Cancel
            </button>
            <button type="button" onClick={onDelete} className="rounded-md bg-destructive px-2 py-1 text-xs text-destructive-foreground">
              Delete topic and sessions
            </button>
          </div>
        </div>
      )}
    </li>
  )
}
