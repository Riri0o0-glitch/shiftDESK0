'use client'

import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Check, Pencil, Plus, Trash2 } from 'lucide-react'
import type { Task, TaskPriority, Workspace, WorkspaceUpdater } from '@/lib/types'
import { daysUntil, formatDate, uid } from '@/lib/workspace-utils'
import { cn } from '@/lib/utils'
import { IconButton, SectionHeading, fieldCls, isComposing } from '../primitives'

type StatusFilter = 'all' | 'open' | 'done'

const PRIORITIES: TaskPriority[] = ['high', 'medium', 'low']
const PRIORITY_LABEL: Record<TaskPriority, string> = { high: 'High', medium: 'Medium', low: 'Low' }

export function TasksSection({ workspace, update, index = '02' }: { workspace: Workspace; update: WorkspaceUpdater; index?: string }) {
  const [draft, setDraft] = useState('')
  const [error, setError] = useState('')
  const [draftDeadline, setDraftDeadline] = useState('')
  const [draftPriority, setDraftPriority] = useState<TaskPriority>('medium')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const [priorityFilter, setPriorityFilter] = useState<'all' | TaskPriority>('all')

  const open = workspace.tasks.filter((t) => !t.done)
  const done = workspace.tasks.filter((t) => t.done)
  const priorityFiltered = workspace.tasks.filter((task) => priorityFilter === 'all' || (task.priority ?? 'medium') === priorityFilter)
  const statusFiltered = statusFilter === 'open' ? open.filter((task) => priorityFiltered.includes(task)) :
    statusFilter === 'done' ? done.filter((task) => priorityFiltered.includes(task)) : priorityFiltered
  const visible = statusFiltered

  function add(e: React.FormEvent) {
    e.preventDefault()
    const title = draft.trim()
    if (!title) return setError('Write a task before adding it.')
    if (title.length > 200) return setError('Keep tasks under 200 characters.')
    update((w) => ({
      ...w,
      tasks: [...w.tasks, {
        id: uid(),
        title,
        done: false,
        createdAt: Date.now(),
        deadline: draftDeadline || undefined,
        priority: draftPriority,
      }],
    }))
    setDraft('')
    setDraftDeadline('')
    setDraftPriority('medium')
    setError('')
  }

  const setTask = (id: string, patch: Partial<Task>) =>
    update((w) => ({ ...w, tasks: w.tasks.map((t) => (t.id === id ? { ...t, ...patch } : t)) }))
  const removeTask = (id: string) => update((w) => ({ ...w, tasks: w.tasks.filter((t) => t.id !== id) }))

  return (
    <section id="tasks" aria-labelledby="tasks-heading" className="scroll-mt-28">
      <SectionHeading
        id="tasks-heading"
        index={index}
        title="Tasks"
        aside={
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex gap-1 text-xs" role="tablist" aria-label="Filter tasks by status">
              {(['all', 'open', 'done'] as StatusFilter[]).map((filter) => {
                const count = priorityFiltered.filter((task) => filter === 'all' || (filter === 'open' ? !task.done : task.done)).length
                return (
                  <button
                    key={filter}
                    type="button"
                    role="tab"
                    aria-selected={statusFilter === filter}
                    onClick={() => setStatusFilter(filter)}
                    className={cn('rounded-full px-3 py-1 capitalize transition-colors', statusFilter === filter ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-secondary')}
                  >
                    {filter} <span className="opacity-60">{count}</span>
                  </button>
                )
              })}
            </div>
            <label className="flex items-center gap-2 text-xs text-muted-foreground">
              Priority
              <select
                aria-label="Filter tasks by priority"
                value={priorityFilter}
                onChange={(event) => setPriorityFilter(event.target.value as 'all' | TaskPriority)}
                className={cn(fieldCls, 'py-1 text-xs')}
              >
                <option value="all">All</option>
                {PRIORITIES.map((priority) => <option key={priority} value={priority}>{PRIORITY_LABEL[priority]}</option>)}
              </select>
            </label>
          </div>
        }
      />

      <form onSubmit={add} className="mt-4 grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto_auto_auto]">
        <label htmlFor="new-task" className="sr-only">New task</label>
        <input
          id="new-task"
          value={draft}
          onChange={(e) => {
            setDraft(e.target.value)
            if (error) setError('')
          }}
          onKeyDown={(e) => e.key === 'Enter' && isComposing(e) && e.preventDefault()}
          placeholder="Add a task and press Enter"
          className={cn(fieldCls, 'py-3')}
          aria-invalid={Boolean(error)}
        />
        <label className="sr-only" htmlFor="new-task-priority">Task priority</label>
        <select id="new-task-priority" value={draftPriority} onChange={(event) => setDraftPriority(event.target.value as TaskPriority)} className={cn(fieldCls, 'py-3')}>
          {PRIORITIES.map((priority) => <option key={priority} value={priority}>{PRIORITY_LABEL[priority]}</option>)}
        </select>
        <label className="sr-only" htmlFor="new-task-deadline">Task deadline</label>
        <input id="new-task-deadline" type="date" value={draftDeadline} onChange={(event) => setDraftDeadline(event.target.value)} className={cn(fieldCls, 'py-3')} />
        <button type="submit" className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-md bg-primary px-4 text-sm text-primary-foreground transition-opacity hover:opacity-90">
          <Plus className="size-4" aria-hidden="true" /> Add
        </button>
      </form>
      {error && <p role="alert" className="mt-2 text-sm text-destructive">{error}</p>}

      {visible.length === 0 ? (
        <div className="mt-6 rounded-lg border border-dashed border-border px-6 py-10 text-center">
          <p className="font-serif text-2xl">
            {workspace.tasks.length === 0 ? 'A clean slate.' :
              priorityFilter !== 'all' ? 'No tasks match these filters.' :
                statusFilter === 'done' ? 'Nothing completed yet.' : 'Everything is done.'}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            {workspace.tasks.length === 0 ? 'Add the first small step toward your goal above.' : 'Switch filters to see the rest of your list.'}
          </p>
        </div>
      ) : (
        <ul className="mt-4 divide-y divide-border border-y border-border">
          <AnimatePresence initial={false}>
            {visible.map((task) => (
              <TaskRow
                key={task.id}
                task={task}
                onToggle={() => setTask(task.id, { done: !task.done, completedAt: task.done ? undefined : Date.now() })}
                onUpdate={(patch) => setTask(task.id, patch)}
                onDelete={() => removeTask(task.id)}
              />
            ))}
          </AnimatePresence>
        </ul>
      )}
    </section>
  )
}

function TaskRow({ task, onToggle, onUpdate, onDelete }: { task: Task; onToggle: () => void; onUpdate: (patch: Partial<Task>) => void; onDelete: () => void }) {
  const [editing, setEditing] = useState(false)
  const [value, setValue] = useState(task.title)
  const [deadline, setDeadline] = useState(task.deadline ?? '')
  const [priority, setPriority] = useState<TaskPriority>(task.priority ?? 'medium')
  const [error, setError] = useState('')

  function startEditing() {
    setValue(task.title)
    setDeadline(task.deadline ?? '')
    setPriority(task.priority ?? 'medium')
    setError('')
    setEditing(true)
  }

  function save() {
    const v = value.trim()
    if (!v) {
      setError('Write a task before saving it.')
      return
    }
    if (v.length > 200) {
      setError('Keep tasks under 200 characters.')
      return
    }
    onUpdate({ title: v, deadline: deadline || undefined, priority })
    setEditing(false)
  }

  const overdue = !task.done && task.deadline !== undefined && daysUntil(task.deadline) < 0

  return (
    <motion.li layout initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: 12 }} transition={{ duration: 0.25 }} className={cn('group flex items-start gap-3 py-3', overdue && 'border-l-2 border-destructive bg-destructive/5 pl-3')}>
      <button
        type="button"
        role="checkbox"
        aria-checked={task.done}
        aria-label={task.done ? `Mark "${task.title}" as not done` : `Mark "${task.title}" as done`}
        onClick={onToggle}
        className={cn(
          'flex size-5 shrink-0 items-center justify-center rounded-[5px] border transition-all focus-visible:outline-2 focus-visible:outline-offset-2',
          task.done ? 'border-accent bg-accent text-accent-foreground' : 'border-foreground/30 hover:border-accent',
        )}
      >
        <AnimatePresence>
          {task.done && (
            <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }}>
              <Check className="size-3.5" strokeWidth={3} aria-hidden="true" />
            </motion.span>
          )}
        </AnimatePresence>
      </button>

      {editing ? (
        <div className="min-w-0 flex-1 space-y-2">
          <input
            autoFocus
            aria-label="Edit task"
            value={value}
            onChange={(event) => {
              setValue(event.target.value)
              if (error) setError('')
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !isComposing(event)) save()
              if (event.key === 'Escape') setEditing(false)
            }}
            className={cn(fieldCls, 'py-1.5')}
            aria-invalid={Boolean(error)}
          />
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <div className="grid gap-2 sm:grid-cols-[auto_auto_1fr]">
            <label className="sr-only" htmlFor={`task-priority-${task.id}`}>Task priority</label>
            <select id={`task-priority-${task.id}`} value={priority} onChange={(event) => setPriority(event.target.value as TaskPriority)} className={cn(fieldCls, 'py-1.5 text-sm')}>
              {PRIORITIES.map((item) => <option key={item} value={item}>{PRIORITY_LABEL[item]}</option>)}
            </select>
            <label className="sr-only" htmlFor={`task-deadline-${task.id}`}>Task deadline</label>
            <input id={`task-deadline-${task.id}`} type="date" value={deadline} onChange={(event) => setDeadline(event.target.value)} className={cn(fieldCls, 'py-1.5 text-sm')} />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setEditing(false)} className="rounded-md px-3 py-1.5 text-sm text-muted-foreground hover:bg-secondary">Cancel</button>
              <button type="button" onClick={save} className="rounded-md bg-primary px-3 py-1.5 text-sm text-primary-foreground">Save</button>
            </div>
          </div>
        </div>
      ) : (
        <div className="min-w-0 flex-1" onDoubleClick={startEditing}>
          <p className={cn('text-[15px] leading-snug transition-colors', task.done && 'text-muted-foreground line-through decoration-foreground/30')}>
            {task.title}
          </p>
          <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs">
            <span className={cn(
              'rounded-full px-2 py-0.5',
              (task.priority ?? 'medium') === 'high' ? 'bg-destructive/10 text-destructive' :
                (task.priority ?? 'medium') === 'low' ? 'bg-secondary text-muted-foreground' : 'bg-accent/10 text-accent',
            )}>
              {PRIORITY_LABEL[task.priority ?? 'medium']}
            </span>
            {task.deadline && (
              <span className={cn('text-muted-foreground', overdue && 'font-medium text-destructive')}>
                {overdue ? 'Overdue · ' : 'Due '}
                {formatDate(task.deadline)}
              </span>
            )}
          </div>
        </div>
      )}

      {!editing && (
        <div className="flex shrink-0 gap-0.5 opacity-100 transition-opacity md:opacity-0 md:group-focus-within:opacity-100 md:group-hover:opacity-100">
          <IconButton label="Edit task" onClick={startEditing}>
            <Pencil className="size-3.5" />
          </IconButton>
          <IconButton label="Delete task" onClick={onDelete} className="hover:text-destructive">
            <Trash2 className="size-3.5" />
          </IconButton>
        </div>
      )}
    </motion.li>
  )
}
