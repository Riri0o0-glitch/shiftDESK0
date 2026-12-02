import type { CalendarEvent, Workspace, WorkspaceType, Task, Milestone } from './types'

export const uid = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2) + Date.now().toString(36)

export const TYPE_LABEL: Record<WorkspaceType, string> = {
  study: 'Study',
  project: 'Project',
  personal: 'Personal',
}

export function progressOf(w: Workspace) {
  const total = w.tasks.length
  const done = w.tasks.filter((t) => t.done).length
  return { total, done, percent: total === 0 ? 0 : Math.round((done / total) * 100) }
}

export function todayISO() {
  return localISODate(new Date())
}

export function daysUntil(iso: string) {
  const target = parseLocalISODate(iso)
  if (!target) return Number.NaN
  const now = new Date()
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  return Math.round((target.getTime() - today) / 86400000)
}

export function formatDate(iso: string, opts: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric', year: 'numeric' }) {
  const date = parseLocalISODate(iso)
  return date ? date.toLocaleDateString('en-US', opts) : 'Invalid Date'
}

export function addDaysISO(days: number) {
  const d = new Date()
  d.setDate(d.getDate() + days)
  return localISODate(d)
}

export interface WorkspaceTaskItem {
  workspace: Workspace
  task: Task
}

export function buildCalendarEvents(workspaces: Workspace[], today = todayISO()): CalendarEvent[] {
  const events: CalendarEvent[] = []

  for (const workspace of workspaces) {
    for (const task of workspace.tasks) {
      if (!task.deadline || !parseLocalISODate(task.deadline)) continue
      events.push({
        id: `${workspace.id}:task:${task.id}`,
        kind: 'task',
        workspaceId: workspace.id,
        workspaceName: workspace.name,
        date: task.deadline,
        title: task.title,
        status: task.done ? 'completed' : 'pending',
        task,
      })
    }

    if (workspace.type !== 'study') continue
    const subjects = workspace.studySubjects ?? []
    const subjectName = (subjectId: string) =>
      subjects.find((subject) => subject.id === subjectId)?.name ?? 'Unknown subject'

    for (const exam of workspace.studyExams ?? []) {
      if (!parseLocalISODate(exam.date)) continue
      events.push({
        id: `${workspace.id}:exam:${exam.id}`,
        kind: 'exam',
        workspaceId: workspace.id,
        workspaceName: workspace.name,
        date: exam.date,
        title: exam.name,
        status: compareISODate(exam.date, today) < 0 ? 'past' : 'upcoming',
        subjectName: subjectName(exam.subjectId),
        exam,
      })
    }

    for (const session of workspace.studySessions ?? []) {
      if (!parseLocalISODate(session.date)) continue
      const currentSubject = subjects.find((subject) => subject.id === session.subjectId)
      const sessionSubjectName = currentSubject?.name ?? 'Unknown subject'
      const topicName = currentSubject?.topics.find((topic) => topic.id === session.topicId)?.title
      events.push({
        id: `${workspace.id}:study-session:${session.id}`,
        kind: 'study-session',
        workspaceId: workspace.id,
        workspaceName: workspace.name,
        date: session.date,
        title: topicName ? `${sessionSubjectName} · ${topicName}` : sessionSubjectName,
        status: compareISODate(session.date, today) < 0 ? 'past' : 'upcoming',
        subjectName: sessionSubjectName,
        topicName,
        startTime: session.startTime,
        endTime: session.endTime,
        session,
      })
    }
  }

  return events.sort(compareCalendarEvents)
}

export function groupCalendarEventsByDate(events: CalendarEvent[]) {
  const groups = new Map<string, CalendarEvent[]>()
  for (const event of events) {
    const dayEvents = groups.get(event.date) ?? []
    dayEvents.push(event)
    groups.set(event.date, dayEvents)
  }
  return groups
}

function compareCalendarEvents(left: CalendarEvent, right: CalendarEvent) {
  const dateOrder = compareISODate(left.date, right.date)
  if (dateOrder) return dateOrder

  if (left.kind === 'study-session' && right.kind === 'study-session') {
    return left.startTime.localeCompare(right.startTime) || left.title.localeCompare(right.title)
  }

  const kindOrder: Record<CalendarEvent['kind'], number> = {
    task: 0,
    exam: 1,
    'study-session': 2,
  }
  return kindOrder[left.kind] - kindOrder[right.kind] || left.title.localeCompare(right.title)
}

export function localISODate(date: Date) {
  const year = String(date.getFullYear()).padStart(4, '0')
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function parseLocalISODate(iso: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
  if (!match) return null
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  if (month < 1 || month > 12 || day < 1 || day > 31) return null

  const date = new Date(0)
  date.setFullYear(year, month - 1, day)
  date.setHours(0, 0, 0, 0)
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return null
  return date
}

export function compareISODate(left: string, right: string) {
  return left < right ? -1 : left > right ? 1 : 0
}

export function startOfWeek(date: Date, weekStartsOn = 0) {
  const start = new Date(date.getFullYear(), date.getMonth(), date.getDate())
  const offset = (start.getDay() - weekStartsOn + 7) % 7
  start.setDate(start.getDate() - offset)
  return start
}

export function endOfWeek(date: Date, weekStartsOn = 0) {
  const end = startOfWeek(date, weekStartsOn)
  end.setDate(end.getDate() + 6)
  return end
}

export function getMonthCalendarDays(month: Date, weekStartsOn = 0) {
  const firstDay = new Date(month.getFullYear(), month.getMonth(), 1)
  const leadingDays = (firstDay.getDay() - weekStartsOn + 7) % 7
  const dayCount = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate()
  const gridDayCount = Math.ceil((leadingDays + dayCount) / 7) * 7

  return Array.from({ length: gridDayCount }, (_, index) =>
    new Date(month.getFullYear(), month.getMonth(), index - leadingDays + 1),
  )
}

export function groupTasksByDeadline(workspaces: Workspace[]) {
  const groups = new Map<string, WorkspaceTaskItem[]>()
  for (const workspace of workspaces) {
    for (const task of workspace.tasks) {
      if (!task.deadline || !parseLocalISODate(task.deadline)) continue
      const tasks = groups.get(task.deadline) ?? []
      tasks.push({ workspace, task })
      groups.set(task.deadline, tasks)
    }
  }
  return groups
}

export function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export function statusOf(w: Workspace): { label: string; tone: 'olive' | 'terracotta' | 'muted' } {
  const { total, percent } = progressOf(w)
  if (total > 0 && percent === 100) return { label: 'Complete', tone: 'olive' }
  if (w.deadline && daysUntil(w.deadline) < 0) return { label: 'Past deadline', tone: 'terracotta' }
  if (total === 0) return { label: 'Getting started', tone: 'muted' }
  return { label: 'In progress', tone: 'olive' }
}

const STARTERS: Record<WorkspaceType, { tasks: string[]; milestones: string[] }> = {
  study: {
    tasks: ['Collect syllabus, notes and reading list', 'Outline the key topics to cover', 'Schedule the first focused study session'],
    milestones: ['Materials gathered', 'First full revision pass', 'Ready for submission'],
  },
  project: {
    tasks: ['Write a one-paragraph project brief', 'List the core requirements', 'Set up the working files or repository'],
    milestones: ['Scope defined', 'First working version', 'Final review and delivery'],
  },
  personal: {
    tasks: ['Write down why this goal matters', 'Choose the smallest first step', 'Block time in your week for it'],
    milestones: ['Clear starting plan', 'Consistent routine', 'Goal reached'],
  },
}

export function createWorkspace(input: {
  goal: string
  name: string
  description: string
  type: WorkspaceType
  deadline?: string
  withStarter: boolean
}): Workspace {
  const now = Date.now()
  const starter = STARTERS[input.type]
  const tasks: Task[] = input.withStarter
    ? starter.tasks.map((title, i) => ({ id: uid(), title, done: false, createdAt: now + i, priority: 'medium' }))
    : []
  const milestones: Milestone[] = input.withStarter
    ? starter.milestones.map((title, i) => ({ id: uid(), title, status: i === 0 ? 'in-progress' : 'upcoming' }))
    : []
  const goal = input.goal.trim()
  return {
    id: uid(),
    name: input.name.trim() || deriveName(goal),
    goal,
    description: input.description.trim(),
    type: input.type,
    deadline: input.deadline || undefined,
    createdAt: now,
    tasks,
    milestones,
    notes: [],
    documents: [],
  }
}

function deriveName(goal: string) {
  const firstLine = goal.split(/[.\n]/)[0].trim()
  const words = firstLine.split(/\s+/).slice(0, 6).join(' ')
  const name = words.length < firstLine.length ? `${words}…` : words
  return name.charAt(0).toUpperCase() + name.slice(1)
}

export function createSampleWorkspace(): Workspace {
  const now = Date.now()
  const t = (title: string, done: boolean, i: number): Task => ({
    id: uid(),
    title,
    done,
    createdAt: now - (10 - i) * 3600000,
    completedAt: done ? now - (5 - i) * 3600000 : undefined,
    priority: 'medium',
  })
  return {
    id: uid(),
    name: 'Campus Event Finder',
    goal: 'Design and ship a web app that helps students discover events on campus, for my final-year mini project review.',
    description: 'A Flask + React web app with event listings, category filters, and a personal saved-events list.',
    type: 'project',
    deadline: addDaysISO(24),
    createdAt: now - 6 * 86400000,
    isSample: true,
    tasks: [
      t('Write the project abstract and problem statement', true, 0),
      t('Sketch the main screens on paper', true, 1),
      t('Set up the Flask API skeleton', true, 2),
      t('Design the event data model', false, 3),
      t('Build the event listing page', false, 4),
      t('Add category filters and search', false, 5),
      t('Prepare review slides and demo script', false, 6),
    ],
    milestones: [
      { id: uid(), title: 'Proposal approved', date: addDaysISO(-4), status: 'completed' },
      { id: uid(), title: 'Core features working', date: addDaysISO(8), status: 'in-progress' },
      { id: uid(), title: 'User testing with classmates', date: addDaysISO(16), status: 'upcoming' },
      { id: uid(), title: 'Final review & submission', date: addDaysISO(24), status: 'upcoming' },
    ],
    notes: [
      {
        id: uid(),
        title: 'Feedback from guide',
        body: 'Focus on a clean demo flow. Show search working end to end. Keep the architecture slide simple.',
        updatedAt: now - 2 * 86400000,
      },
      {
        id: uid(),
        title: 'Ideas for later',
        body: 'Calendar export, reminders before events, club pages.',
        updatedAt: now - 86400000,
      },
    ],
    documents: [
      { id: uid(), name: 'project-proposal.pdf', size: 482_133, mime: 'application/pdf', addedAt: now - 5 * 86400000, storage: 'local' },
    ],
  }
}
