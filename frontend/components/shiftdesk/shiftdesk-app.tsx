'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { AnimatePresence } from 'framer-motion'
import { useWorkspaces } from '@/lib/use-workspaces'
import { createSampleWorkspace, createWorkspace } from '@/lib/workspace-utils'
import { Intro } from './intro'
import { GoalInput, type GoalFormValues } from './goal-input'
import { DeskTransition } from './desk-transition'
import { WorkspaceView } from './workspace/workspace-view'
import { WorkspaceDashboard } from './workspace-dashboard'

type Stage = 'intro' | 'dashboard' | 'goal' | 'transition' | 'workspace'
const WORKSPACE_QUERY_PARAM = 'workspace'

export function ShiftDeskApp() {
  const store = useWorkspaces()
  const [stage, setStage] = useState<Stage>('intro')
  const [pendingName, setPendingName] = useState('')
  const [creating, setCreating] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const restoredFromUrl = useRef(false)

  const enter = useCallback(() => setStage('workspace'), [])

  const updateWorkspaceUrl = useCallback((workspaceId: string | null) => {
    const url = new URL(window.location.href)
    if (workspaceId) url.searchParams.set(WORKSPACE_QUERY_PARAM, workspaceId)
    else url.searchParams.delete(WORKSPACE_QUERY_PARAM)
    window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`)
  }, [])

  useEffect(() => {
    if (!store.ready || restoredFromUrl.current) return
    restoredFromUrl.current = true

    const workspaceId = new URL(window.location.href).searchParams.get(WORKSPACE_QUERY_PARAM)
    if (!workspaceId) return

    const workspace = store.workspaces.find((item) => item.id === workspaceId)
    if (store.syncError || !workspace) {
      updateWorkspaceUrl(null)
      setEditingId(null)
      setStage('dashboard')
      return
    }

    store.select(workspace.id)
    setEditingId(null)
    setStage('workspace')
  }, [store.ready, store.syncError, store.workspaces, store.select, updateWorkspaceUrl])

  async function create(values: GoalFormValues) {
    const ws = createWorkspace(values)
    setCreating(true)
    const saved = await store.add(ws)
    setCreating(false)
    if (!saved) return
    updateWorkspaceUrl(saved.id)
    setPendingName(saved.name)
    setStage('transition')
  }

  async function openSample() {
    const existing = store.workspaces.find((w) => w.isSample)
    if (existing) {
      store.select(existing.id)
      updateWorkspaceUrl(existing.id)
      setPendingName(existing.name)
    } else {
      const ws = createSampleWorkspace()
      setCreating(true)
      const saved = await store.add(ws)
      setCreating(false)
      if (!saved) return
      updateWorkspaceUrl(saved.id)
      setPendingName(saved.name)
    }
    setStage('transition')
  }

  function openWorkspace(id: string) {
    setEditingId(null)
    store.select(id)
    updateWorkspaceUrl(id)
    setStage('workspace')
  }

  function editWorkspace(id: string) {
    setEditingId(id)
    store.select(id)
    updateWorkspaceUrl(id)
    setStage('workspace')
  }

  function openDashboard() {
    updateWorkspaceUrl(null)
    setStage('dashboard')
  }

  return (
    <AnimatePresence mode="wait">
      {stage === 'intro' && <Intro key="intro" onContinue={() => setStage('dashboard')} />}
      {stage === 'dashboard' && (
        <WorkspaceDashboard
          key="dashboard"
          workspaces={store.workspaces}
          ready={store.ready}
          error={store.syncError}
          saving={store.saving}
          onCreate={() => setStage('goal')}
          onOpen={openWorkspace}
          onEdit={editWorkspace}
          onSample={openSample}
        />
      )}
      {stage === 'goal' && (
        <GoalInput
          key="goal"
          onCreate={create}
          onSample={openSample}
          hasWorkspaces={store.workspaces.length > 0}
          onReturn={openDashboard}
          creating={creating}
          syncError={store.syncError}
        />
      )}
      {stage === 'transition' && <DeskTransition key="transition" name={pendingName} onDone={enter} />}
      {stage === 'workspace' && store.active && (
        <WorkspaceView
          key="workspace"
          workspace={store.active}
          workspaces={store.workspaces}
          update={store.updateActive}
          onSelect={openWorkspace}
          onDashboard={openDashboard}
          onNew={() => setStage('goal')}
          onDelete={async (id) => {
            const deleted = await store.remove(id)
            if (!deleted) return false
            const remaining = store.workspaces.filter((w) => w.id !== id)
            if (remaining.length === 0) {
              updateWorkspaceUrl(null)
              setStage('dashboard')
            } else {
              updateWorkspaceUrl(remaining[0].id)
            }
            return true
          }}
          openSettingsInitially={editingId === store.active.id}
          syncError={store.syncError}
          saving={store.saving}
        />
      )}
    </AnimatePresence>
  )
}
