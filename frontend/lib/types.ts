export type WorkspaceType = 'study' | 'project' | 'personal'
export type AIWorkspaceType = 'study' | 'project'
export type MilestoneStatus = 'upcoming' | 'in-progress' | 'completed'
export type TaskPriority = 'high' | 'medium' | 'low'
export type SuggestedTaskPriority = TaskPriority

export interface Task {
  id: string
  title: string
  done: boolean
  createdAt: number
  completedAt?: number
  deadline?: string
  priority?: TaskPriority
}

export interface SuggestedTask {
  title: string
  priority?: SuggestedTaskPriority
}

export interface SuggestedMilestone {
  title: string
  targetDate?: string
}

export interface Milestone {
  id: string
  title: string
  date?: string
  status: MilestoneStatus
}

export interface Note {
  id: string
  title: string
  body: string
  updatedAt: number
}

export interface DocumentItem {
  id: string
  name: string
  size: number
  mime: string
  addedAt: number
  storage: 'local' | 'uploaded'
  studyResource?: {
    title: string
    description?: string
    subjectId: string
    topicId?: string
  }
}

export interface StudyTopic {
  id: string
  title: string
  completed: boolean
}

export interface StudySubject {
  id: string
  name: string
  topics: StudyTopic[]
}

export interface StudyExam {
  id: string
  name: string
  subjectId: string
  date: string
  description?: string
}

export interface StudySession {
  id: string
  subjectId: string
  topicId?: string
  date: string
  startTime: string
  endTime: string
  notes?: string
}

export type CalendarEvent =
  | {
      id: string
      kind: 'task'
      workspaceId: string
      workspaceName: string
      date: string
      title: string
      status: 'pending' | 'completed'
      task: Task
    }
  | {
      id: string
      kind: 'exam'
      workspaceId: string
      workspaceName: string
      date: string
      title: string
      status: 'upcoming' | 'past'
      subjectName: string
      exam: StudyExam
    }
  | {
      id: string
      kind: 'study-session'
      workspaceId: string
      workspaceName: string
      date: string
      title: string
      status: 'upcoming' | 'past'
      subjectName: string
      topicName?: string
      startTime: string
      endTime: string
      session: StudySession
    }

export type WorkspaceSection =
  | {
      id: string
      title: string
      order: number
      type: 'checklist'
      items: { title: string; detail?: string }[]
    }
  | {
      id: string
      title: string
      order: number
      type: 'suggestions'
      items: { title: string; detail?: string }[]
    }
  | {
      id: string
      title: string
      order: number
      type: 'resources'
      items: { title: string; description?: string; url?: string }[]
    }
  | {
      id: string
      title: string
      order: number
      type: 'topics'
      items: { title: string; description?: string }[]
    }
  | {
      id: string
      title: string
      order: number
      type: 'schedule'
      items: { title: string; durationMinutes?: number }[]
    }

export interface AICustomization {
  sections: WorkspaceSection[]
  helpfulSuggestions: string[]
}

export interface AIWorkspaceDraft {
  schemaVersion: 1
  name: string
  goal: string
  description: string
  type: AIWorkspaceType
  sections: WorkspaceSection[]
  suggestedTasks: SuggestedTask[]
  suggestedMilestones?: SuggestedMilestone[]
  helpfulSuggestions: string[]
}

export interface Workspace {
  id: string
  name: string
  goal: string
  description: string
  type: WorkspaceType
  deadline?: string
  createdAt: number
  isSample?: boolean
  tasks: Task[]
  milestones: Milestone[]
  notes: Note[]
  documents: DocumentItem[]
  studySubjects?: StudySubject[]
  studyExams?: StudyExam[]
  studySessions?: StudySession[]
  aiCustomization?: AICustomization
}

export type WorkspaceUpdater = (fn: (w: Workspace) => Workspace) => Promise<boolean>
