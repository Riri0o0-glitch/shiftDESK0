'use client'

import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { FileImage, FileText, Loader2, Trash2, UploadCloud } from 'lucide-react'
import type { DocumentItem, Workspace, WorkspaceUpdater } from '@/lib/types'
import { formatBytes, uid } from '@/lib/workspace-utils'
import { canUploadDocuments, deleteDocument, uploadDocument } from '@/lib/api-config'
import { DOCUMENT_ACCEPT, documentFileError } from '@/lib/document-utils'
import { IconButton, Pill } from '../primitives'
import { cn } from '@/lib/utils'

export function DocumentsPanel({ workspace, update }: { workspace: Workspace; update: WorkspaceUpdater }) {
  const inputRef = useRef<HTMLInputElement>(null)
  const reselectInputRef = useRef<HTMLInputElement>(null)
  const files = useRef(new Map<string, File>())
  const attemptedUploads = useRef(new Set<string>())
  const uploadsNeedingCleanup = useRef(new Map<string, string[]>())
  const uploadInFlight = useRef(false)
  const reselectingId = useRef<string | null>(null)
  const [dragging, setDragging] = useState(false)
  const [message, setMessage] = useState<{ tone: 'error' | 'info'; text: string } | null>(null)
  const [uploading, setUploading] = useState<string | null>(null)
  const [failedUploadIds, setFailedUploadIds] = useState<Set<string>>(new Set())
  const documents = workspace.documents.filter((document) => workspace.type !== 'study' || !document.studyResource)

  function markUploadFailed(id: string, failed: boolean) {
    setFailedUploadIds((current) => {
      const next = new Set(current)
      if (failed) next.add(id)
      else next.delete(id)
      return next
    })
  }

  async function addFiles(list: FileList | null) {
    if (!list) return
    const accepted: DocumentItem[] = []
    const rejected: string[] = []
    for (const f of Array.from(list)) {
      const reason = documentFileError(f)
      if (reason) rejected.push(`${f.name} (${reason})`)
      else {
        const id = uid()
        files.current.set(id, f)
        accepted.push({ id, name: f.name, size: f.size, mime: f.type, addedAt: Date.now(), storage: 'local' })
      }
    }
    if (accepted.length) update((w) => ({ ...w, documents: [...accepted, ...w.documents] }))
    setMessage(rejected.length ? { tone: 'error', text: `Skipped: ${rejected.join(', ')}` } : null)
    if (inputRef.current) inputRef.current.value = ''
  }

  async function cleanupUploadedDocument(localDocumentId: string, uploadedDocumentId: string): Promise<string | null> {
    try {
      await deleteDocument(workspace.id, uploadedDocumentId)
      return null
    } catch (cleanupError) {
      const pending = uploadsNeedingCleanup.current.get(localDocumentId) ?? []
      if (!pending.includes(uploadedDocumentId)) {
        uploadsNeedingCleanup.current.set(localDocumentId, [...pending, uploadedDocumentId])
      }
      return cleanupError instanceof Error ? cleanupError.message : 'Unknown cleanup error.'
    }
  }

  async function upload(doc: DocumentItem) {
    const file = files.current.get(doc.id)
    if (!file) {
      setMessage({ tone: 'info', text: 'Choose the original file to upload this saved local document.' })
      return
    }
    if (uploadInFlight.current) return

    uploadInFlight.current = true
    setUploading(doc.id)
    attemptedUploads.current.add(doc.id)
    markUploadFailed(doc.id, false)
    setMessage(null)
    let uploaded: DocumentItem | null = null
    try {
      const pending = uploadsNeedingCleanup.current.get(doc.id) ?? []
      while (pending.length > 0) {
        const uploadedId = pending[0]
        if (!uploadedId) break
        await deleteDocument(workspace.id, uploadedId)
        pending.shift()
        if (pending.length > 0) uploadsNeedingCleanup.current.set(doc.id, pending)
        else uploadsNeedingCleanup.current.delete(doc.id)
      }

      const uploadedDocument = await uploadDocument<DocumentItem>(file, workspace.id)
      uploaded = uploadedDocument
      const saved = await update((w) => ({
        ...w,
        documents: w.documents.map((document) => document.id === doc.id ? uploadedDocument : document),
      }))
      if (!saved) {
        const cleanupError = await cleanupUploadedDocument(doc.id, uploadedDocument.id)
        const detail = cleanupError
          ? ` The server copy could not be removed (${cleanupError}); retry will clean it up first.`
          : ' The server copy was removed.'
        markUploadFailed(doc.id, true)
        setMessage({ tone: 'error', text: `The upload completed, but the workspace could not save it.${detail} Select Retry upload to try again.` })
        return
      }

      files.current.delete(doc.id)
      attemptedUploads.current.delete(doc.id)
      markUploadFailed(doc.id, false)
      setMessage(null)
    } catch (err) {
      let detail = err instanceof Error ? err.message : 'Upload failed.'
      if (uploaded) {
        const cleanupError = await cleanupUploadedDocument(doc.id, uploaded.id)
        detail += cleanupError
          ? ` The server copy could not be removed (${cleanupError}); retry will clean it up first.`
          : ' The server copy was removed.'
      }
      markUploadFailed(doc.id, true)
      setMessage({ tone: 'error', text: `${detail} Select Retry upload to try again.` })
    } finally {
      uploadInFlight.current = false
      setUploading(null)
    }
  }

  function requestUpload(doc: DocumentItem) {
    setMessage(null)
    if (files.current.has(doc.id)) {
      void upload(doc)
      return
    }
    reselectingId.current = doc.id
    reselectInputRef.current?.click()
  }

  function reselectFile(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0] ?? null
    const documentId = reselectingId.current
    event.currentTarget.value = ''
    reselectingId.current = null
    if (!file || !documentId) return

    const validationError = documentFileError(file)
    if (validationError) {
      setMessage({ tone: 'error', text: `${file.name} (${validationError}).` })
      return
    }
    const document = workspace.documents.find((item) => item.id === documentId)
    if (!document || document.storage !== 'local') {
      setMessage({ tone: 'error', text: 'This local document is no longer available. Refresh the workspace and try again.' })
      return
    }
    if (file.name !== document.name || file.size !== document.size) {
      setMessage({ tone: 'error', text: `Choose the original file "${document.name}" to upload this document.` })
      return
    }

    files.current.set(document.id, file)
    setMessage(null)
    void upload(document)
  }

  async function remove(id: string) {
    const document = workspace.documents.find((item) => item.id === id)
    if (document?.storage === 'uploaded' && canUploadDocuments) {
      try {
        await deleteDocument(workspace.id, id)
      } catch (err) {
        setMessage({ tone: 'error', text: err instanceof Error ? err.message : 'Could not delete document.' })
        return
      }
    }
    const pending = uploadsNeedingCleanup.current.get(id) ?? []
    try {
      for (const uploadedId of pending) {
        await deleteDocument(workspace.id, uploadedId)
      }
      uploadsNeedingCleanup.current.delete(id)
    } catch (err) {
      setMessage({ tone: 'error', text: err instanceof Error ? err.message : 'Could not clean up a previous upload.' })
      return
    }
    files.current.delete(id)
    attemptedUploads.current.delete(id)
    markUploadFailed(id, false)
    update((w) => ({ ...w, documents: w.documents.filter((d) => d.id !== id) }))
  }

  useEffect(() => {
    if (!canUploadDocuments || uploading !== null || uploadInFlight.current) return
    const document = workspace.documents.find(
      (item) => item.storage === 'local'
        && files.current.has(item.id)
        && !attemptedUploads.current.has(item.id),
    )
    if (!document) return
    attemptedUploads.current.add(document.id)
    void upload(document)
  }, [workspace.documents, uploading])

  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <h3 className="text-sm font-medium">Documents <span className="text-muted-foreground">{documents.length}</span></h3>
        <span className="text-[11px] text-muted-foreground">PDF, DOCX, TXT, images</span>
      </div>

      <label
        onDragOver={(e) => {
          e.preventDefault()
          setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault()
          setDragging(false)
          addFiles(e.dataTransfer.files)
        }}
        className={cn(
          'flex cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed px-4 py-6 text-center transition-colors focus-within:border-accent',
          dragging ? 'border-accent bg-accent/5' : 'border-border hover:border-foreground/30',
        )}
      >
        <UploadCloud className="size-5 text-muted-foreground" aria-hidden="true" />
        <span className="mt-2 text-sm">Drop files or <span className="underline underline-offset-4">browse</span></span>
        <span className="mt-1 text-xs text-muted-foreground">Up to 15 MB each</span>
        <input ref={inputRef} type="file" multiple accept={DOCUMENT_ACCEPT} className="sr-only" onChange={(e) => addFiles(e.target.files)} />
      </label>
      <input
        ref={reselectInputRef}
        type="file"
        accept={DOCUMENT_ACCEPT}
        aria-label="Choose the original local document"
        className="sr-only"
        onChange={reselectFile}
      />

      <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
        {canUploadDocuments
          ? 'Files are stored by the backend after upload.'
          : 'No backend is connected, so attachments are local: only the name and size are remembered on this device.'}
      </p>

      {message && (
        <p role={message.tone === 'error' ? 'alert' : 'status'} className={cn('mt-3 text-xs', message.tone === 'error' ? 'text-destructive' : 'text-muted-foreground')}>
          {message.text}
        </p>
      )}

      {documents.length > 0 && (
        <ul className="mt-4 divide-y divide-border border-y border-border">
          <AnimatePresence initial={false}>
            {documents.map((d) => {
              const Icon = d.mime.startsWith('image/') ? FileImage : FileText
              return (
                <motion.li key={d.id} layout initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex items-center gap-3 py-2.5">
                  <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm">{d.name}</p>
                    <p className="text-[11px] text-muted-foreground">{formatBytes(d.size)}</p>
                  </div>
                  {d.storage === 'uploaded' ? <Pill tone="olive">Stored</Pill> : <Pill>Pending upload</Pill>}
                  {d.storage === 'local' && canUploadDocuments && (
                    <IconButton
                      label={`${failedUploadIds.has(d.id) && files.current.has(d.id) ? 'Retry upload' : 'Upload'} ${d.name}`}
                      onClick={() => requestUpload(d)}
                      disabled={uploading !== null}
                    >
                      {uploading === d.id ? <Loader2 className="size-3.5 animate-spin" /> : <UploadCloud className="size-3.5" />}
                    </IconButton>
                  )}
                  <IconButton label={`Remove ${d.name}`} onClick={() => remove(d.id)} disabled={uploading === d.id} className="hover:text-destructive">
                    <Trash2 className="size-3.5" />
                  </IconButton>
                </motion.li>
              )
            })}
          </AnimatePresence>
        </ul>
      )}
    </div>
  )
}
