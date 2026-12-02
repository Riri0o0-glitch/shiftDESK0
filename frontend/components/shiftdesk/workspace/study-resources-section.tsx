'use client'

import { useState } from 'react'
import { Download, ExternalLink, FileImage, FileText, Loader2, Pencil, Plus, Trash2 } from 'lucide-react'
import type { DocumentItem, Workspace, WorkspaceUpdater } from '@/lib/types'
import { canUploadDocuments, deleteDocument, documentUrl, uploadDocument } from '@/lib/api-config'
import { DOCUMENT_ACCEPT, documentFileError } from '@/lib/document-utils'
import { cn } from '@/lib/utils'
import { IconButton, SectionHeading, fieldCls } from '../primitives'

const TITLE_LIMIT = 200
const DESCRIPTION_LIMIT = 1000
type ResourceMetadata = NonNullable<DocumentItem['studyResource']>
type AddStatus = 'uploading' | 'saving' | null

export function StudyResourcesSection({
  workspace,
  update,
  index,
}: {
  workspace: Workspace
  update: WorkspaceUpdater
  index: string
}) {
  const resources = workspace.documents.filter((document) => document.studyResource)
  const subjects = workspace.studySubjects ?? []
  const [adding, setAdding] = useState(false)
  const [subjectFilter, setSubjectFilter] = useState('')
  const [topicFilter, setTopicFilter] = useState('')
  const [addStatus, setAddStatus] = useState<AddStatus>(null)
  const [savingId, setSavingId] = useState<string | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [error, setError] = useState('')

  const topicFilters = subjects.flatMap((subject) =>
    subject.topics
      .filter((topic) => !subjectFilter || subject.id === subjectFilter)
      .map((topic) => ({ id: topic.id, label: `${subject.name} · ${topic.title}` })),
  )

  const filteredResources = resources.filter((document) => {
    const metadata = document.studyResource
    if (!metadata) return false
    if (subjectFilter && metadata.subjectId !== subjectFilter) return false
    return !topicFilter || metadata.topicId === topicFilter
  })

  async function addResource(metadata: ResourceMetadata, file: File | null): Promise<boolean> {
    if (!file) {
      setError('Choose a file to upload.')
      return false
    }
    if (!canUploadDocuments) {
      setError('Connect the backend before uploading a Study Resource.')
      return false
    }

    setError('')
    let uploaded: DocumentItem | null = null
    setAddStatus('uploading')
    try {
      uploaded = await uploadDocument<DocumentItem>(file, workspace.id)
      setAddStatus('saving')
      const uploadedDocument = uploaded
      const saved = await update((current) => ({
        ...current,
        documents: [
          { ...uploadedDocument, studyResource: metadata },
          ...current.documents.filter((document) => document.id !== uploadedDocument.id),
        ],
      }))
      if (!saved) throw new Error('Resource details could not be saved.')
      setAdding(false)
      setError('')
      return true
    } catch (uploadError) {
      let message = uploadError instanceof Error ? uploadError.message : 'Could not add the Study Resource.'
      if (uploaded) {
        try {
          await deleteDocument(workspace.id, uploaded.id)
          message += ' The uploaded file was removed.'
        } catch (cleanupError) {
          const cleanupMessage = cleanupError instanceof Error ? cleanupError.message : 'Unknown cleanup error.'
          message += ` Cleanup also failed; the uploaded file may remain on the server. ${cleanupMessage}`
        }
      }
      setError(message)
      return false
    } finally {
      setAddStatus(null)
    }
  }

  async function saveResource(documentId: string, metadata: ResourceMetadata): Promise<boolean> {
    setSavingId(documentId)
    setError('')
    try {
      const saved = await update((current) => ({
        ...current,
        documents: current.documents.map((document) => document.id === documentId
          ? { ...document, studyResource: metadata }
          : document),
      }))
      if (!saved) {
        setError('Resource details could not be saved. Check the workspace sync status and try again.')
        return false
      }
      return true
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Could not save resource details.')
      return false
    } finally {
      setSavingId(null)
    }
  }

  async function removeResource(document: DocumentItem): Promise<boolean> {
    setDeletingId(document.id)
    setError('')
    try {
      if (document.storage === 'uploaded') {
        await deleteDocument(workspace.id, document.id)
      }
      const saved = await update((current) => ({
        ...current,
        documents: current.documents.filter((item) => item.id !== document.id),
      }))
      if (!saved) {
        setError('The file was deleted, but the workspace could not sync. Refresh the workspace to update its list.')
        return false
      }
      return true
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : 'Could not delete the resource.')
      return false
    } finally {
      setDeletingId(null)
    }
  }

  return (
    <section id="study-resources" aria-labelledby="study-resources-heading" className="scroll-mt-28">
      <SectionHeading
        id="study-resources-heading"
        index={index}
        title="Study Resources"
        aside={
          !adding && (
            <button
              type="button"
              onClick={() => { setAdding(true); setError('') }}
              disabled={subjects.length === 0 || !canUploadDocuments}
              title={subjects.length === 0 ? 'Add a subject before organizing a resource.' : undefined}
              className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Plus className="size-3.5" aria-hidden="true" /> Add resource
            </button>
          )
        }
      />

      {subjects.length === 0 && (
        <p className="mb-4 text-sm text-muted-foreground">Add a subject in Subjects &amp; Topics before organizing a resource.</p>
      )}
      {!canUploadDocuments && (
        <p className="mb-4 text-sm text-muted-foreground">Connect the Flask backend to upload and open Study Resources.</p>
      )}

      {adding && (
        <div className="mb-6">
          <ResourceMetadataForm
            formId="new"
            subjects={subjects}
            onCancel={() => { setAdding(false); setError('') }}
            onSave={addResource}
            busy={addStatus !== null}
            busyLabel={addStatus === 'uploading' ? 'Uploading file…' : 'Saving resource details…'}
          />
        </div>
      )}

      {addStatus && (
        <p role="status" className="mb-3 inline-flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          {addStatus === 'uploading' ? 'Uploading file…' : 'Saving resource details…'}
        </p>
      )}
      {error && <p role="alert" className="mb-4 text-sm text-destructive">{error}</p>}

      {resources.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border px-6 py-10 text-center">
          <p className="font-serif text-2xl">No Study Resources yet.</p>
          <p className="mt-1 text-sm text-muted-foreground">Upload a file and connect it to one of your subjects.</p>
        </div>
      ) : (
        <>
          <div className="mb-4 grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="resource-filter-subject" className="mb-1.5 block text-xs text-muted-foreground">Filter by subject</label>
              <select
                id="resource-filter-subject"
                value={subjectFilter}
                onChange={(event) => {
                  setSubjectFilter(event.target.value)
                  setTopicFilter('')
                }}
                className={fieldCls}
              >
                <option value="">All subjects</option>
                {subjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.name}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="resource-filter-topic" className="mb-1.5 block text-xs text-muted-foreground">Filter by topic</label>
              <select
                id="resource-filter-topic"
                value={topicFilter}
                onChange={(event) => setTopicFilter(event.target.value)}
                className={fieldCls}
              >
                <option value="">All topics</option>
                {topicFilters.map((topic) => <option key={`${topic.id}-${topic.label}`} value={topic.id}>{topic.label}</option>)}
              </select>
            </div>
          </div>

          {filteredResources.length === 0 ? (
            <p className="rounded-lg border border-dashed border-border px-5 py-8 text-center text-sm text-muted-foreground">
              No resources match these filters.
            </p>
          ) : (
            <ul className="grid gap-3 lg:grid-cols-2">
              {filteredResources.map((document) => (
                <li key={document.id}>
                  <ResourceCard
                    document={document}
                    workspaceId={workspace.id}
                    subjects={subjects}
                    saving={savingId === document.id}
                    deleting={deletingId === document.id}
                    onSave={(metadata) => saveResource(document.id, metadata)}
                    onDelete={() => removeResource(document)}
                  />
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  )
}

function ResourceMetadataForm({
  formId,
  initial,
  subjects,
  onCancel,
  onSave,
  busy = false,
  busyLabel = 'Saving…',
}: {
  formId: string
  initial?: ResourceMetadata
  subjects: NonNullable<Workspace['studySubjects']>
  onCancel: () => void
  onSave: (metadata: ResourceMetadata, file: File | null) => Promise<boolean>
  busy?: boolean
  busyLabel?: string
}) {
  const [title, setTitle] = useState(initial?.title ?? '')
  const [description, setDescription] = useState(initial?.description ?? '')
  const [subjectId, setSubjectId] = useState(initial?.subjectId ?? '')
  const [topicId, setTopicId] = useState(initial?.topicId ?? '')
  const [file, setFile] = useState<File | null>(null)
  const [error, setError] = useState('')
  const topics = subjects.find((subject) => subject.id === subjectId)?.topics ?? []

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    const trimmedTitle = title.trim()
    const trimmedDescription = description.trim()
    if (!trimmedTitle) return setError('Enter a resource title.')
    if (trimmedTitle.length > TITLE_LIMIT) return setError(`Keep resource titles under ${TITLE_LIMIT} characters.`)
    if (trimmedDescription.length > DESCRIPTION_LIMIT) {
      return setError(`Keep descriptions under ${DESCRIPTION_LIMIT} characters.`)
    }
    if (!subjects.some((subject) => subject.id === subjectId)) return setError('Choose a valid subject.')
    if (topicId && !topics.some((topic) => topic.id === topicId)) return setError('Choose a topic belonging to this subject.')
    if (!initial && !file) return setError('Choose a file to upload.')

    await onSave({
      title: trimmedTitle,
      description: trimmedDescription || undefined,
      subjectId,
      topicId: topicId || undefined,
    }, file)
  }

  return (
    <form onSubmit={submit} className="grid w-full gap-3 rounded-lg border border-border bg-paper p-4 sm:grid-cols-2">
      {!initial && (
        <div className="sm:col-span-2">
          <label htmlFor="new-resource-file" className="mb-1.5 block text-xs text-muted-foreground">File</label>
          <input
            id="new-resource-file"
            type="file"
            accept={DOCUMENT_ACCEPT}
            disabled={busy}
            onChange={(event) => {
              const selected = event.target.files?.[0] ?? null
              const validationError = selected ? documentFileError(selected) : null
              if (validationError) {
                setFile(null)
                setError(`${selected?.name} (${validationError}).`)
                event.target.value = ''
                return
              }
              setFile(selected)
              if (selected && !title.trim()) {
                setTitle(selected.name.replace(/\.[^.]+$/, ''))
              }
              setError('')
            }}
            className={cn(fieldCls, 'file:mr-3 file:rounded-md file:border-0 file:bg-secondary file:px-3 file:py-1.5 file:text-xs file:text-foreground')}
          />
          {file && <p className="mt-1 text-xs text-muted-foreground">{file.name}</p>}
        </div>
      )}
      <div>
        <label htmlFor={`resource-title-${formId}`} className="mb-1.5 block text-xs text-muted-foreground">Resource title</label>
        <input
          id={`resource-title-${formId}`}
          autoFocus={!initial}
          maxLength={TITLE_LIMIT}
          value={title}
          onChange={(event) => { setTitle(event.target.value); setError('') }}
          className={fieldCls}
        />
      </div>
      <div>
        <label htmlFor={`resource-subject-${formId}`} className="mb-1.5 block text-xs text-muted-foreground">Subject</label>
        <select
          id={`resource-subject-${formId}`}
          value={subjectId}
          onChange={(event) => { setSubjectId(event.target.value); setTopicId(''); setError('') }}
          className={fieldCls}
        >
          <option value="">Choose a subject</option>
          {subjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.name}</option>)}
        </select>
      </div>
      <div>
        <label htmlFor={`resource-topic-${formId}`} className="mb-1.5 block text-xs text-muted-foreground">
          Topic <span className="text-muted-foreground/70">Optional</span>
        </label>
        <select
          id={`resource-topic-${formId}`}
          value={topicId}
          onChange={(event) => { setTopicId(event.target.value); setError('') }}
          disabled={!subjectId || topics.length === 0}
          className={fieldCls}
        >
          <option value="">No topic</option>
          {topics.map((topic) => <option key={topic.id} value={topic.id}>{topic.title}</option>)}
        </select>
      </div>
      <div>
        <label htmlFor={`resource-description-${formId}`} className="mb-1.5 block text-xs text-muted-foreground">
          Description <span className="text-muted-foreground/70">Optional</span>
        </label>
        <textarea
          id={`resource-description-${formId}`}
          rows={2}
          maxLength={DESCRIPTION_LIMIT}
          value={description}
          onChange={(event) => { setDescription(event.target.value); setError('') }}
          className={cn(fieldCls, 'resize-y')}
        />
      </div>
      {error && <p role="alert" className="text-sm text-destructive sm:col-span-2">{error}</p>}
      <div className="flex justify-end gap-2 sm:col-span-2">
        <button type="button" onClick={onCancel} disabled={busy} className="rounded-md px-3 py-2 text-sm text-muted-foreground hover:bg-secondary disabled:opacity-50">
          Cancel
        </button>
        <button type="submit" disabled={busy} className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm text-primary-foreground hover:opacity-90 disabled:opacity-60">
          {busy && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
          {busy ? busyLabel : initial ? 'Save changes' : 'Upload resource'}
        </button>
      </div>
    </form>
  )
}

function ResourceCard({
  document,
  workspaceId,
  subjects,
  saving,
  deleting,
  onSave,
  onDelete,
}: {
  document: DocumentItem
  workspaceId: string
  subjects: NonNullable<Workspace['studySubjects']>
  saving: boolean
  deleting: boolean
  onSave: (metadata: ResourceMetadata) => Promise<boolean>
  onDelete: () => Promise<boolean>
}) {
  const [editing, setEditing] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const metadata = document.studyResource
  if (!metadata) return null

  const subjectName = subjects.find((subject) => subject.id === metadata.subjectId)?.name ?? 'Unknown subject'
  const topicName = subjects
    .find((subject) => subject.id === metadata.subjectId)
    ?.topics.find((topic) => topic.id === metadata.topicId)?.title
  const Icon = document.mime.startsWith('image/') ? FileImage : FileText
  const fileType = getFileType(document)

  return (
    <article className="h-full rounded-lg border border-border bg-paper p-4">
      {editing ? (
        <ResourceMetadataForm
          formId={document.id}
          initial={metadata}
          subjects={subjects}
          onCancel={() => setEditing(false)}
          onSave={async (updated) => {
            const saved = await onSave(updated)
            if (saved) setEditing(false)
            return saved
          }}
          busy={saving}
          busyLabel="Saving…"
        />
      ) : (
        <>
          <div className="flex items-start gap-3">
            <Icon className="mt-1 size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <h3 className="break-words font-serif text-lg leading-snug">{metadata.title}</h3>
              <p className="mt-1 break-all text-xs text-muted-foreground">{document.name}</p>
            </div>
            <div className="flex shrink-0 gap-0.5">
              <IconButton label={`Edit ${metadata.title}`} onClick={() => setEditing(true)} disabled={deleting}>
                <Pencil className="size-3.5" />
              </IconButton>
              <IconButton label={`Delete ${metadata.title}`} onClick={() => setConfirmDelete(true)} disabled={deleting} className="hover:text-destructive">
                {deleting ? <Loader2 className="size-3.5 animate-spin" /> : <Trash2 className="size-3.5" />}
              </IconButton>
            </div>
          </div>

          <dl className="mt-4 grid grid-cols-2 gap-x-3 gap-y-2 text-xs">
            <div>
              <dt className="text-muted-foreground">File type</dt>
              <dd className="mt-0.5">{fileType}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Uploaded</dt>
              <dd className="mt-0.5">{formatUploadDate(document.addedAt)}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Subject</dt>
              <dd className="mt-0.5 break-words">{subjectName}</dd>
            </div>
            {topicName && (
              <div>
                <dt className="text-muted-foreground">Topic</dt>
                <dd className="mt-0.5 break-words">{topicName}</dd>
              </div>
            )}
          </dl>
          {metadata.description && <p className="mt-3 whitespace-pre-wrap text-sm text-muted-foreground">{metadata.description}</p>}

          {document.storage === 'uploaded' ? (
            <div className="mt-4 flex flex-wrap gap-2 border-t border-border pt-3">
              <a
                href={documentUrl(workspaceId, document.id)}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-xs hover:bg-secondary"
              >
                <ExternalLink className="size-3.5" aria-hidden="true" /> Open
              </a>
              <a
                href={documentUrl(workspaceId, document.id, true)}
                className="inline-flex items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-xs hover:bg-secondary"
              >
                <Download className="size-3.5" aria-hidden="true" /> Download
              </a>
            </div>
          ) : (
            <p className="mt-4 border-t border-border pt-3 text-xs text-muted-foreground">This file has not been uploaded and is not available to open.</p>
          )}

          {confirmDelete && (
            <div role="alert" className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-md bg-destructive/5 p-3">
              <p className="text-xs text-destructive">Delete this resource and its uploaded file?</p>
              <div className="flex gap-2">
                <button type="button" onClick={() => setConfirmDelete(false)} className="rounded-md px-2 py-1 text-xs text-muted-foreground hover:bg-secondary">
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={deleting}
                  onClick={async () => { if (await onDelete()) setConfirmDelete(false) }}
                  className="rounded-md bg-destructive px-2 py-1 text-xs text-destructive-foreground disabled:opacity-60"
                >
                  Delete resource
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </article>
  )
}

function getFileType(document: DocumentItem) {
  const extension = document.name.match(/\.([^.]+)$/)?.[1]
  if (extension) return extension.toUpperCase()
  return document.mime && document.mime !== 'application/octet-stream' ? document.mime : 'Unknown'
}

function formatUploadDate(timestamp: number) {
  const date = new Date(timestamp)
  return Number.isNaN(date.getTime())
    ? 'Unknown'
    : date.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })
}
