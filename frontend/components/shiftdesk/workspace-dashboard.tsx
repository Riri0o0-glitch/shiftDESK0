'use client'

import { useState } from 'react'
import { ArrowRight, CalendarDays, LoaderCircle, Plus } from 'lucide-react'
import type { Workspace } from '@/lib/types'
import { TYPE_LABEL, progressOf } from '@/lib/workspace-utils'
import { Pill } from './primitives'
import { CalendarOverview } from './calendar-overview'

type DashboardView = 'workspaces' | 'calendar'

export function WorkspaceDashboard({
  workspaces,
  ready,
  error,
  saving,
  onCreate,
  onOpen,
  onEdit,
  onSample,
}: {
  workspaces: Workspace[]
  ready: boolean
  error: string | null
  saving: boolean
  onCreate: () => void
  onOpen: (id: string) => void
  onEdit: (id: string) => void
  onSample: () => void
}) {
  const [view, setView] = useState<DashboardView>('workspaces')

  return (
    <main className="min-h-dvh px-5 py-8 md:px-10 md:py-12">
      <div className="mx-auto max-w-6xl">
        <header className="flex flex-wrap items-center justify-between gap-5">
          <div>
            <p className="font-serif text-2xl tracking-tight">
              Shift<span className="italic text-accent">Desk</span>
            </p>
            <p className="mt-1 text-xs uppercase tracking-[0.16em] text-muted-foreground">Your Work, Your Space</p>
          </div>
          <button
            type="button"
            onClick={onCreate}
            className="inline-flex items-center gap-2 rounded-full bg-primary px-5 py-3 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90"
          >
            <Plus className="size-4" aria-hidden="true" />
            New workspace
          </button>
        </header>

        <section className="mt-14 md:mt-20" aria-labelledby="dashboard-heading">
          <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Workspace dashboard</p>
          <h1 id="dashboard-heading" className="mt-3 font-serif text-5xl leading-none md:text-6xl">Make room for your work.</h1>
          <p className="mt-4 max-w-2xl text-sm leading-relaxed text-muted-foreground md:text-base">
            Pick up where you left off, or give a new goal a space of its own.
          </p>
        </section>

        <div className="mt-8 flex gap-1 border-b border-border" role="tablist" aria-label="Dashboard view">
          {(['workspaces', 'calendar'] as DashboardView[]).map((tab) => (
            <button
              key={tab}
              type="button"
              role="tab"
              aria-selected={view === tab}
              onClick={() => setView(tab)}
              className={`border-b-2 px-4 py-2 text-sm capitalize transition-colors ${
                view === tab ? 'border-accent text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        {error && (
          <p role="alert" className="mt-8 rounded-md border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
            {error}
          </p>
        )}
        {saving && <p role="status" className="mt-4 text-sm text-muted-foreground">Saving workspace changes…</p>}

        {!ready ? (
          <div className="mt-12 flex min-h-48 items-center justify-center gap-3 text-sm text-muted-foreground" role="status">
            <LoaderCircle className="size-5 animate-spin" aria-hidden="true" />
            Loading your workspaces…
          </div>
        ) : view === 'calendar' ? (
          <CalendarOverview workspaces={workspaces} onOpen={onOpen} />
        ) : workspaces.length === 0 ? (
          <div className="mt-12 rounded-xl border border-dashed border-border bg-paper px-6 py-14 text-center md:py-20">
            <p className="font-serif text-3xl md:text-4xl">A clear desk. A fresh start.</p>
            <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-muted-foreground">
              Create a workspace to bring your study plans and projects together.
            </p>
            <div className="mt-7 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={onCreate}
                className="inline-flex items-center gap-2 rounded-full bg-primary px-5 py-3 text-sm font-medium text-primary-foreground"
              >
                Create a workspace <ArrowRight className="size-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={onSample}
                className="rounded-full border border-border px-5 py-3 text-sm transition-colors hover:bg-secondary"
              >
                Explore sample workspace
              </button>
            </div>
          </div>
        ) : (
          <ul className="mt-10 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {workspaces.map((workspace) => {
              const { total, done, percent } = progressOf(workspace)
              const createdDate = new Date(workspace.createdAt)
              const created = Number.isFinite(workspace.createdAt) && !Number.isNaN(createdDate.getTime())
                ? new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' }).format(createdDate)
                : 'Date unavailable'

              return (
                <li key={workspace.id} className="flex min-w-0 flex-col rounded-xl border border-border bg-paper p-5 shadow-[0_8px_24px_-22px_rgba(36,37,34,0.5)]">
                  <div className="flex items-start justify-between gap-3">
                    <Pill>{TYPE_LABEL[workspace.type]}</Pill>
                    {workspace.isSample && <Pill tone="terracotta">Sample</Pill>}
                  </div>
                  <h2 className="mt-5 line-clamp-2 font-serif text-2xl leading-tight">{workspace.name}</h2>
                  <p className="mt-2 line-clamp-3 min-h-[4.5rem] text-sm leading-relaxed text-muted-foreground">
                    {(typeof workspace.description === 'string' && workspace.description.trim()) || 'No description added yet.'}
                  </p>

                  <div className="mt-5 flex items-center gap-2 text-xs text-muted-foreground">
                    <CalendarDays className="size-3.5" aria-hidden="true" />
                    Created {created}
                  </div>

                  <div className="mt-5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-muted-foreground">Progress</span>
                      <span>{percent}% <span className="text-muted-foreground">· {done}/{total} tasks</span></span>
                    </div>
                    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-secondary" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} aria-label={`${workspace.name} progress`}>
                      <div className="h-full rounded-full bg-accent transition-[width]" style={{ width: `${percent}%` }} />
                    </div>
                  </div>

                  <div className="mt-6 flex gap-2 border-t border-border pt-4">
                    <button
                      type="button"
                      onClick={() => onOpen(workspace.id)}
                      className="flex-1 rounded-full bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90"
                    >
                      Open workspace
                    </button>
                    <button
                      type="button"
                      onClick={() => onEdit(workspace.id)}
                      className="rounded-full border border-border px-4 py-2.5 text-sm transition-colors hover:bg-secondary"
                    >
                      Edit
                    </button>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </main>
  )
}
