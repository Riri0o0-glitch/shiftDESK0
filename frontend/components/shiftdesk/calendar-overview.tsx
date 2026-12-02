'use client'

import { useMemo, useState } from 'react'
import { ArrowRight, CalendarDays, Check, ChevronLeft, ChevronRight } from 'lucide-react'
import type { CalendarEvent, Workspace } from '@/lib/types'
import {
  addDaysISO,
  buildCalendarEvents,
  compareISODate,
  endOfWeek,
  formatDate,
  groupCalendarEventsByDate,
  getMonthCalendarDays,
  groupTasksByDeadline,
  localISODate,
  parseLocalISODate,
  startOfWeek,
  todayISO,
  type WorkspaceTaskItem,
} from '@/lib/workspace-utils'
import { cn } from '@/lib/utils'
import { fieldCls } from './primitives'

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa']

export function CalendarOverview({ workspaces, onOpen }: { workspaces: Workspace[]; onOpen: (id: string) => void }) {
  const today = todayISO()
  const [month, setMonth] = useState(() => {
    const now = new Date()
    return new Date(now.getFullYear(), now.getMonth(), 1)
  })
  const [selectedDate, setSelectedDate] = useState(today)
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null)
  const [workspaceFilter, setWorkspaceFilter] = useState('all')

  const filteredWorkspaces = workspaceFilter === 'all'
    ? workspaces
    : workspaces.filter((workspace) => workspace.id === workspaceFilter)
  const calendarEvents = useMemo(() => buildCalendarEvents(filteredWorkspaces, today), [filteredWorkspaces, today])
  const eventsByDate = useMemo(() => groupCalendarEventsByDate(calendarEvents), [calendarEvents])
  const tasksByDeadline = useMemo(() => groupTasksByDeadline(filteredWorkspaces), [filteredWorkspaces])
  const calendarDays = useMemo(() => getMonthCalendarDays(month), [month])
  const selectedEvents = eventsByDate.get(selectedDate) ?? []
  const selectedEvent = calendarEvents.find((event) => event.id === selectedEventId)
  const allDatedTasks = Array.from(tasksByDeadline.values()).flat()
  const taskCount = filteredWorkspaces.reduce((total, workspace) => total + workspace.tasks.length, 0)
  const tasksWithoutDeadline = filteredWorkspaces.reduce(
    (total, workspace) => total + workspace.tasks.filter((task) => !task.deadline || !parseLocalISODate(task.deadline)).length,
    0,
  )
  const tomorrow = addDaysISO(1)
  const weekStart = localISODate(startOfWeek(new Date()))
  const weekEnd = localISODate(endOfWeek(new Date()))
  const pendingTasks = allDatedTasks.filter(({ task }) => !task.done)
  const overdueTasks = pendingTasks.filter(({ task }) => compareISODate(task.deadline ?? '', today) < 0)
  const dueToday = pendingTasks.filter(({ task }) => task.deadline === today)
  const dueTomorrow = pendingTasks.filter(({ task }) => task.deadline === tomorrow)
  const dueThisWeek = pendingTasks.filter(({ task }) => {
    const deadline = task.deadline ?? ''
    return compareISODate(deadline, tomorrow) > 0 &&
      compareISODate(deadline, weekStart) >= 0 &&
      compareISODate(deadline, weekEnd) <= 0
  })

  function changeMonth(offset: number) {
    const nextMonth = new Date(month.getFullYear(), month.getMonth() + offset, 1)
    const selected = parseLocalISODate(selectedDate)
    const selectedDay = selected?.getDate() ?? 1
    const lastDay = new Date(nextMonth.getFullYear(), nextMonth.getMonth() + 1, 0).getDate()
    setMonth(nextMonth)
    setSelectedDate(localISODate(new Date(nextMonth.getFullYear(), nextMonth.getMonth(), Math.min(selectedDay, lastDay))))
    setSelectedEventId(null)
  }

  function selectDay(date: Date) {
    setSelectedDate(localISODate(date))
    setSelectedEventId(null)
    if (date.getMonth() !== month.getMonth() || date.getFullYear() !== month.getFullYear()) {
      setMonth(new Date(date.getFullYear(), date.getMonth(), 1))
    }
  }

  function selectEvent(event: CalendarEvent) {
    setSelectedDate(event.date)
    setSelectedEventId(event.id)
    const date = parseLocalISODate(event.date)
    if (date && (date.getMonth() !== month.getMonth() || date.getFullYear() !== month.getFullYear())) {
      setMonth(new Date(date.getFullYear(), date.getMonth(), 1))
    }
  }

  return (
    <section className="mt-10" aria-label="Calendar and deadline overview">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Calendar</p>
          <h2 className="mt-2 font-serif text-3xl">Your dates, in view.</h2>
        </div>
        <label className="flex items-center gap-2 text-sm text-muted-foreground">
          Workspace
          <select
            aria-label="Filter calendar by workspace"
            value={workspaceFilter}
            onChange={(event) => {
              setWorkspaceFilter(event.target.value)
              setSelectedEventId(null)
            }}
            className={cn(fieldCls, 'py-2')}
          >
            <option value="all">All workspaces</option>
            {workspaces.map((workspace) => (
              <option key={workspace.id} value={workspace.id}>{workspace.name}</option>
            ))}
          </select>
        </label>
      </div>

      <div className="mt-6 grid gap-8 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0">
          <section aria-label="Monthly unified calendar" className="rounded-xl border border-border bg-paper p-4 sm:p-5">
            <header className="mb-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <CalendarDays className="size-5 text-accent" aria-hidden="true" />
                <h3 className="font-serif text-2xl">{month.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}</h3>
              </div>
              <div className="flex items-center gap-1">
                <button type="button" aria-label="Previous month" onClick={() => changeMonth(-1)} className="rounded-md p-2 text-muted-foreground hover:bg-secondary hover:text-foreground">
                  <ChevronLeft className="size-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const now = new Date()
                    setMonth(new Date(now.getFullYear(), now.getMonth(), 1))
                    setSelectedDate(today)
                    setSelectedEventId(null)
                  }}
                  className="rounded-md px-2 py-1 text-xs text-muted-foreground hover:bg-secondary hover:text-foreground"
                >
                  Today
                </button>
                <button type="button" aria-label="Next month" onClick={() => changeMonth(1)} className="rounded-md p-2 text-muted-foreground hover:bg-secondary hover:text-foreground">
                  <ChevronRight className="size-4" aria-hidden="true" />
                </button>
              </div>
            </header>

            <div className="grid grid-cols-7 border-b border-border pb-2 text-center text-xs font-medium text-muted-foreground" aria-hidden="true">
              {WEEKDAYS.map((day) => <span key={day}>{day}</span>)}
            </div>
            <div className="grid grid-cols-7">
              {calendarDays.map((date) => {
                const dateKey = localISODate(date)
                const dayEvents = eventsByDate.get(dateKey) ?? []
                const inMonth = date.getMonth() === month.getMonth()
                const isToday = dateKey === today
                const isSelected = dateKey === selectedDate

                return (
                  <div
                    key={dateKey}
                    className={cn(
                      'min-h-24 min-w-0 border-b border-r border-border p-1 sm:min-h-28 sm:p-2',
                      !inMonth && 'bg-secondary/30',
                      isSelected && 'bg-accent/5',
                    )}
                  >
                    <button
                      type="button"
                      aria-label={`${formatDate(dateKey, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}, ${dayEvents.length} event${dayEvents.length === 1 ? '' : 's'}`}
                      aria-pressed={isSelected}
                      aria-current={isToday ? 'date' : undefined}
                      onClick={() => selectDay(date)}
                      className={cn(
                        'mb-1 flex size-7 items-center justify-center rounded-full text-xs',
                        inMonth ? 'text-foreground' : 'text-muted-foreground/60',
                        isToday && 'bg-primary font-semibold text-primary-foreground',
                        isSelected && !isToday && 'ring-1 ring-accent',
                      )}
                    >
                      {date.getDate()}
                    </button>
                    <div className="space-y-1">
                      {dayEvents.slice(0, 2).map((event) => (
                        <CalendarEventButton
                          key={event.id}
                          event={event}
                          onSelect={() => selectEvent(event)}
                          compact
                        />
                      ))}
                      {dayEvents.length > 2 && (
                        <button
                          type="button"
                          aria-label={`Show ${dayEvents.length - 2} more events for ${formatDate(dateKey)}`}
                          onClick={() => selectDay(date)}
                          className="px-1 text-[10px] text-muted-foreground hover:underline"
                        >
                          +{dayEvents.length - 2} more
                        </button>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          </section>

          <section className="mt-6" aria-labelledby="selected-day-heading">
            <h3 id="selected-day-heading" className="font-serif text-2xl">
              Events for {formatDate(selectedDate, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}
            </h3>
            {selectedEvents.length === 0 ? (
              <p className="mt-3 rounded-lg border border-dashed border-border px-5 py-6 text-sm text-muted-foreground">
                No events are scheduled for this date.
              </p>
            ) : (
              <ul className="mt-3 divide-y divide-border border-y border-border">
                {selectedEvents.map((event) => (
                  <li key={event.id} className="py-1">
                    <CalendarEventButton
                      event={event}
                      selected={selectedEventId === event.id}
                      onSelect={() => setSelectedEventId(event.id)}
                    />
                  </li>
                ))}
              </ul>
            )}
            {selectedEvent && selectedEvent.date === selectedDate && (
              <CalendarEventDetails event={selectedEvent} onOpen={() => onOpen(selectedEvent.workspaceId)} />
            )}
          </section>
        </div>

        <aside className="space-y-6" aria-labelledby="deadline-overview-heading">
          <div className="flex items-baseline justify-between gap-3">
            <h3 id="deadline-overview-heading" className="font-serif text-2xl">Deadline overview</h3>
            <span className="text-xs text-muted-foreground">{allDatedTasks.length} scheduled</span>
          </div>
          {taskCount === 0 ? (
            <p className="rounded-lg border border-dashed border-border px-5 py-6 text-sm text-muted-foreground">
              No tasks yet. Add tasks to your workspaces to see deadlines here.
            </p>
          ) : allDatedTasks.length === 0 ? (
            <p className="rounded-lg border border-dashed border-border px-5 py-6 text-sm text-muted-foreground">
              No task deadlines set yet. Tasks without deadlines are not placed on the calendar.
            </p>
          ) : (
            <>
              {tasksWithoutDeadline > 0 && (
                <p className="text-xs text-muted-foreground">
                  {tasksWithoutDeadline} task{tasksWithoutDeadline === 1 ? '' : 's'} without deadlines are not shown on the calendar.
                </p>
              )}
              <div className="space-y-5">
                <DeadlineGroup title="Overdue" tasks={sortByDeadline(overdueTasks)} onOpen={onOpen} emptyText="No overdue tasks." overdue />
                <DeadlineGroup title="Today" tasks={sortByDeadline(dueToday)} onOpen={onOpen} emptyText="Nothing due today." />
                <DeadlineGroup title="Tomorrow" tasks={sortByDeadline(dueTomorrow)} onOpen={onOpen} emptyText="Nothing due tomorrow." />
                <DeadlineGroup title="This week" tasks={sortByDeadline(dueThisWeek)} onOpen={onOpen} emptyText="No more tasks due this week." />
              </div>
            </>
          )}
        </aside>
      </div>
    </section>
  )
}

function CalendarEventButton({
  event,
  onSelect,
  compact = false,
  selected = false,
}: {
  event: CalendarEvent
  onSelect: () => void
  compact?: boolean
  selected?: boolean
}) {
  const isCompletedTask = event.kind === 'task' && event.status === 'completed'
  const isPastEvent = event.kind !== 'task' && event.status === 'past'
  const kindLabel = event.kind === 'study-session' ? 'Study session' : event.kind === 'exam' ? 'Exam' : 'Task'
  const title = event.kind === 'study-session' ? `${event.startTime} ${event.title}` : event.title
  const appearance = event.kind === 'task'
    ? isCompletedTask
      ? 'border-l-2 border-muted-foreground/30 bg-secondary/60 text-muted-foreground'
      : 'border-l-2 border-accent bg-accent/10 text-foreground'
    : event.kind === 'exam'
      ? `border-l-2 border-amber-500 bg-amber-50 text-amber-950 ${isPastEvent ? 'opacity-65' : ''}`
      : `border-l-2 border-sky-500 bg-sky-50 text-sky-950 ${isPastEvent ? 'opacity-65' : ''}`

  return (
    <button
      type="button"
      title={`${kindLabel}: ${title} · ${event.workspaceName}`}
      aria-pressed={selected}
      onClick={onSelect}
      className={cn(
        'flex w-full min-w-0 items-center gap-1.5 rounded px-2 text-left transition-colors hover:brightness-95',
        appearance,
        selected && 'ring-1 ring-foreground/40',
        compact ? 'py-0.5 text-[10px] leading-tight' : 'gap-2 py-2.5 text-sm',
      )}
    >
      {isCompletedTask ? (
        <Check className="size-3 shrink-0" aria-hidden="true" />
      ) : (
        <span className={cn(
          'size-1.5 shrink-0 rounded-full',
          event.kind === 'task' ? 'bg-accent' : event.kind === 'exam' ? 'bg-amber-600' : 'bg-sky-600',
        )} aria-hidden="true" />
      )}
      <span className={cn('min-w-0 flex-1 truncate', isCompletedTask && 'line-through')}>
        {!compact && <span className="mr-1.5 font-medium">{kindLabel}</span>}
        {title}
        {!compact && <span className="ml-1.5 text-xs opacity-70">· {event.workspaceName}</span>}
      </span>
      {!compact && (
        <span className="shrink-0 text-xs opacity-70">
          {event.kind === 'task' ? (isCompletedTask ? 'Completed' : 'Pending') : isPastEvent ? 'Past' : 'Upcoming'}
        </span>
      )}
    </button>
  )
}

function CalendarEventDetails({ event, onOpen }: { event: CalendarEvent; onOpen: () => void }) {
  const kindLabel = event.kind === 'study-session' ? 'Study session' : event.kind === 'exam' ? 'Exam' : 'Task deadline'

  return (
    <article aria-label={`${kindLabel} details`} className="mt-4 rounded-lg border border-border bg-paper p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs uppercase tracking-[0.15em] text-muted-foreground">{kindLabel}</p>
          <h4 className={cn('mt-1 font-serif text-xl', event.kind === 'task' && event.status === 'completed' && 'text-muted-foreground line-through')}>
            {event.title}
          </h4>
          <p className="mt-1 text-sm text-muted-foreground">Workspace: {event.workspaceName}</p>
        </div>
        <span className={cn(
          'rounded-full px-2.5 py-1 text-xs',
          event.kind === 'task'
            ? event.status === 'completed' ? 'bg-secondary text-muted-foreground' : 'bg-accent/10 text-accent'
            : event.kind === 'exam'
              ? event.status === 'past' ? 'bg-secondary text-muted-foreground' : 'bg-amber-50 text-amber-900'
              : event.status === 'past' ? 'bg-secondary text-muted-foreground' : 'bg-sky-50 text-sky-900',
        )}>
          {event.kind === 'task'
            ? event.status === 'completed' ? 'Completed' : 'Pending'
            : event.status === 'past' ? 'Past' : 'Upcoming'}
        </span>
      </div>

      <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-xs text-muted-foreground">{event.kind === 'task' ? 'Deadline' : 'Date'}</dt>
          <dd><time dateTime={event.date}>{formatDate(event.date)}</time></dd>
        </div>
        {event.kind === 'exam' && (
          <div>
            <dt className="text-xs text-muted-foreground">Subject</dt>
            <dd>{event.subjectName}</dd>
          </div>
        )}
        {event.kind === 'study-session' && (
          <>
            <div>
              <dt className="text-xs text-muted-foreground">Subject</dt>
              <dd>{event.subjectName}</dd>
            </div>
            {event.topicName && (
              <div>
                <dt className="text-xs text-muted-foreground">Topic</dt>
                <dd>{event.topicName}</dd>
              </div>
            )}
            <div>
              <dt className="text-xs text-muted-foreground">Time</dt>
              <dd>{event.startTime}–{event.endTime}</dd>
            </div>
          </>
        )}
      </dl>

      {event.kind === 'exam' && event.exam.description && (
        <p className="mt-4 whitespace-pre-wrap text-sm text-muted-foreground">{event.exam.description}</p>
      )}
      {event.kind === 'study-session' && event.session.notes && (
        <p className="mt-4 whitespace-pre-wrap text-sm text-muted-foreground">{event.session.notes}</p>
      )}

      <button
        type="button"
        onClick={onOpen}
        className="mt-4 inline-flex items-center gap-2 rounded-full bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90"
      >
        Open Workspace <ArrowRight className="size-4" aria-hidden="true" />
      </button>
    </article>
  )
}

function CalendarTaskButton({ item, onOpen, compact = false }: { item: WorkspaceTaskItem; onOpen: (id: string) => void; compact?: boolean }) {
  return (
    <button
      type="button"
      title={`${item.task.title} · ${item.workspace.name}`}
      onClick={() => onOpen(item.workspace.id)}
      className={cn(
        'flex w-full min-w-0 items-center gap-1.5 rounded px-2 text-left transition-colors hover:bg-secondary',
        compact ? 'py-0.5 text-[10px] leading-tight' : 'gap-3 py-3 text-sm',
        item.task.done ? 'bg-secondary/60 text-muted-foreground' : 'bg-accent/10 text-foreground',
      )}
    >
      {item.task.done ? (
        <Check className="size-3 shrink-0" aria-label="Completed" />
      ) : (
        <span className="size-1.5 shrink-0 rounded-full bg-accent" aria-hidden="true" />
      )}
      <span className={cn('min-w-0 flex-1 truncate', item.task.done && 'line-through')}>
        {item.task.title}
        {!compact && <span className="ml-2 text-xs text-muted-foreground">· {item.workspace.name}</span>}
      </span>
      {!compact && <span className="shrink-0 text-xs text-muted-foreground">{item.task.done ? 'Completed' : 'Pending'}</span>}
    </button>
  )
}

function DeadlineGroup({ title, tasks, onOpen, emptyText, overdue = false }: {
  title: string
  tasks: WorkspaceTaskItem[]
  onOpen: (id: string) => void
  emptyText: string
  overdue?: boolean
}) {
  return (
    <section aria-label={title}>
      <h4 className={cn('mb-2 text-xs font-medium uppercase tracking-[0.15em]', overdue ? 'text-destructive' : 'text-muted-foreground')}>
        {title} <span className="opacity-60">{tasks.length}</span>
      </h4>
      {tasks.length === 0 ? (
        <p className="text-xs text-muted-foreground">{emptyText}</p>
      ) : (
        <ul className="divide-y divide-border rounded-lg border border-border bg-paper px-3">
          {tasks.map((item) => (
            <li key={`${item.workspace.id}-${item.task.id}`}>
              <CalendarTaskButton item={item} onOpen={onOpen} />
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function sortByDeadline(tasks: WorkspaceTaskItem[]) {
  return [...tasks].sort((left, right) => {
    const dateOrder = compareISODate(left.task.deadline ?? '', right.task.deadline ?? '')
    return dateOrder || left.workspace.name.localeCompare(right.workspace.name)
  })
}
