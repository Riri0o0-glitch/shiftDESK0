'use client'

import { useState } from 'react'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import type { StudyExam, Workspace, WorkspaceUpdater } from '@/lib/types'
import { daysUntil, formatDate, parseLocalISODate, uid } from '@/lib/workspace-utils'
import { cn } from '@/lib/utils'
import { IconButton, SectionHeading, fieldCls } from '../primitives'

const EXAM_NAME_LIMIT = 200
const EXAM_DESCRIPTION_LIMIT = 1000

export function ExamsSection({ workspace, update }: { workspace: Workspace; update: WorkspaceUpdater }) {
  const exams = workspace.studyExams ?? []
  const subjects = workspace.studySubjects ?? []
  const [adding, setAdding] = useState(false)

  function save(exam: StudyExam) {
    update((current) => {
      const currentExams = current.studyExams ?? []
      const exists = currentExams.some((item) => item.id === exam.id)
      return {
        ...current,
        studyExams: exists
          ? currentExams.map((item) => item.id === exam.id ? exam : item)
          : [...currentExams, exam],
      }
    })
  }

  function remove(id: string) {
    update((current) => ({
      ...current,
      studyExams: (current.studyExams ?? []).filter((exam) => exam.id !== id),
    }))
  }

  const upcoming = exams
    .filter((exam) => daysUntil(exam.date) >= 0)
    .sort((left, right) => left.date.localeCompare(right.date))
  const past = exams
    .filter((exam) => daysUntil(exam.date) < 0)
    .sort((left, right) => right.date.localeCompare(left.date))

  return (
    <section id="exams" aria-labelledby="exams-heading" className="scroll-mt-28">
      <SectionHeading
        id="exams-heading"
        index="02"
        title="Exams"
        aside={
          !adding && (
            <button
              type="button"
              onClick={() => setAdding(true)}
              disabled={subjects.length === 0}
              title={subjects.length === 0 ? 'Add a subject before scheduling an exam.' : undefined}
              className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Plus className="size-3.5" aria-hidden="true" /> Add exam
            </button>
          )
        }
      />

      {subjects.length === 0 && (
        <p className="mb-4 text-sm text-muted-foreground">Add a subject in Subjects &amp; Topics before scheduling an exam.</p>
      )}

      {adding && (
        <div className="mb-6">
          <ExamForm
            subjects={subjects}
            onCancel={() => setAdding(false)}
            onSave={(exam) => {
              save(exam)
              setAdding(false)
            }}
          />
        </div>
      )}

      {exams.length === 0 && !adding ? (
        <div className="rounded-lg border border-dashed border-border px-6 py-10 text-center">
          <p className="font-serif text-2xl">No exams scheduled.</p>
          <p className="mt-1 text-sm text-muted-foreground">Add an exam to keep its date and countdown alongside your study plan.</p>
        </div>
      ) : (
        <div className="space-y-8">
          <ExamGroup
            title="Upcoming exams"
            exams={upcoming}
            subjects={subjects}
            emptyText="No upcoming exams."
            onSave={save}
            onDelete={remove}
          />
          <ExamGroup
            title="Past exams"
            exams={past}
            subjects={subjects}
            emptyText="No past exams."
            onSave={save}
            onDelete={remove}
            past
          />
        </div>
      )}
    </section>
  )
}

function ExamGroup({
  title,
  exams,
  subjects,
  emptyText,
  onSave,
  onDelete,
  past = false,
}: {
  title: string
  exams: StudyExam[]
  subjects: Workspace['studySubjects']
  emptyText: string
  onSave: (exam: StudyExam) => void
  onDelete: (id: string) => void
  past?: boolean
}) {
  return (
    <section aria-label={title}>
      <h3 className={cn('mb-3 text-xs font-medium uppercase tracking-[0.15em]', past ? 'text-muted-foreground' : 'text-accent')}>
        {title} <span className="opacity-60">{exams.length}</span>
      </h3>
      {exams.length === 0 ? (
        <p className="text-sm text-muted-foreground">{emptyText}</p>
      ) : (
        <ul className="divide-y divide-border rounded-lg border border-border bg-paper px-4">
          {exams.map((exam) => (
            <li key={exam.id} className="py-4">
              <ExamRow
                exam={exam}
                subjects={subjects ?? []}
                onSave={onSave}
                onDelete={() => onDelete(exam.id)}
                past={past}
              />
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function ExamRow({
  exam,
  subjects,
  onSave,
  onDelete,
  past,
}: {
  exam: StudyExam
  subjects: NonNullable<Workspace['studySubjects']>
  onSave: (exam: StudyExam) => void
  onDelete: () => void
  past: boolean
}) {
  const [editing, setEditing] = useState(false)
  const subjectName = subjects.find((subject) => subject.id === exam.subjectId)?.name ?? 'Unknown subject'

  return (
    <div className="flex items-start justify-between gap-4">
      {editing ? (
        <ExamForm
          initial={exam}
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
            <h4 className={cn('font-serif text-xl leading-snug', past && 'text-muted-foreground')}>{exam.name}</h4>
            <p className="mt-1 text-sm text-muted-foreground">{subjectName}</p>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
              <time dateTime={exam.date} className="text-muted-foreground">{formatDate(exam.date)}</time>
              {past ? (
                <span className="rounded-full bg-secondary px-2 py-0.5 text-muted-foreground">Past</span>
              ) : (
                <span className="rounded-full bg-accent/10 px-2 py-0.5 text-accent">
                  {countdownLabel(daysUntil(exam.date))}
                </span>
              )}
            </div>
            {exam.description && <p className="mt-2 whitespace-pre-wrap text-sm text-muted-foreground">{exam.description}</p>}
          </div>
          <div className="flex shrink-0 gap-0.5">
            <IconButton label={`Edit ${exam.name}`} onClick={() => setEditing(true)}>
              <Pencil className="size-3.5" />
            </IconButton>
            <IconButton label={`Delete ${exam.name}`} onClick={onDelete} className="hover:text-destructive">
              <Trash2 className="size-3.5" />
            </IconButton>
          </div>
        </>
      )}
    </div>
  )
}

function ExamForm({
  initial,
  subjects,
  onSave,
  onCancel,
}: {
  initial?: StudyExam
  subjects: NonNullable<Workspace['studySubjects']>
  onSave: (exam: StudyExam) => void
  onCancel: () => void
}) {
  const [name, setName] = useState(initial?.name ?? '')
  const [subjectId, setSubjectId] = useState(initial?.subjectId ?? subjects[0]?.id ?? '')
  const [date, setDate] = useState(initial?.date ?? '')
  const [description, setDescription] = useState(initial?.description ?? '')
  const [error, setError] = useState('')

  function submit(event: React.FormEvent) {
    event.preventDefault()
    const trimmedName = name.trim()
    const trimmedDescription = description.trim()
    if (!trimmedName) return setError('Enter an exam name.')
    if (trimmedName.length > EXAM_NAME_LIMIT) return setError(`Keep exam names under ${EXAM_NAME_LIMIT} characters.`)
    if (!subjects.some((subject) => subject.id === subjectId)) return setError('Choose a valid subject.')
    if (!parseLocalISODate(date)) return setError('Choose a valid exam date.')
    if (trimmedDescription.length > EXAM_DESCRIPTION_LIMIT) {
      return setError(`Keep descriptions under ${EXAM_DESCRIPTION_LIMIT} characters.`)
    }

    onSave({
      id: initial?.id ?? uid(),
      name: trimmedName,
      subjectId,
      date,
      description: trimmedDescription || undefined,
    })
  }

  return (
    <form onSubmit={submit} className="grid w-full gap-3 rounded-lg border border-border bg-paper p-4 sm:grid-cols-2">
      <div>
        <label htmlFor={`exam-name-${initial?.id ?? 'new'}`} className="mb-1.5 block text-xs text-muted-foreground">Exam name</label>
        <input
          id={`exam-name-${initial?.id ?? 'new'}`}
          autoFocus
          maxLength={EXAM_NAME_LIMIT}
          value={name}
          onChange={(event) => {
            setName(event.target.value)
            if (error) setError('')
          }}
          placeholder="e.g. Data Structures final"
          className={fieldCls}
          aria-invalid={Boolean(error)}
        />
      </div>

      <div>
        <label htmlFor={`exam-subject-${initial?.id ?? 'new'}`} className="mb-1.5 block text-xs text-muted-foreground">Subject</label>
        <select
          id={`exam-subject-${initial?.id ?? 'new'}`}
          value={subjectId}
          onChange={(event) => setSubjectId(event.target.value)}
          className={fieldCls}
        >
          {subjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.name}</option>)}
        </select>
      </div>

      <div>
        <label htmlFor={`exam-date-${initial?.id ?? 'new'}`} className="mb-1.5 block text-xs text-muted-foreground">Exam date</label>
        <input
          id={`exam-date-${initial?.id ?? 'new'}`}
          type="date"
          value={date}
          onChange={(event) => {
            setDate(event.target.value)
            if (error) setError('')
          }}
          className={fieldCls}
          aria-invalid={Boolean(error)}
        />
      </div>

      <div>
        <label htmlFor={`exam-description-${initial?.id ?? 'new'}`} className="mb-1.5 block text-xs text-muted-foreground">
          Description <span className="text-muted-foreground/70">Optional</span>
        </label>
        <textarea
          id={`exam-description-${initial?.id ?? 'new'}`}
          maxLength={EXAM_DESCRIPTION_LIMIT}
          rows={2}
          value={description}
          onChange={(event) => {
            setDescription(event.target.value)
            if (error) setError('')
          }}
          placeholder="Notes about this exam"
          className={cn(fieldCls, 'resize-y')}
        />
      </div>

      {error && <p role="alert" className="text-sm text-destructive sm:col-span-2">{error}</p>}
      <div className="flex justify-end gap-2 sm:col-span-2">
        <button type="button" onClick={onCancel} className="rounded-md px-3 py-2 text-sm text-muted-foreground hover:bg-secondary">
          Cancel
        </button>
        <button type="submit" className="rounded-md bg-primary px-4 py-2 text-sm text-primary-foreground hover:opacity-90">
          {initial ? 'Save exam' : 'Add exam'}
        </button>
      </div>
    </form>
  )
}

function countdownLabel(days: number) {
  if (days === 0) return 'Today'
  return `${days} day${days === 1 ? '' : 's'} remaining`
}
