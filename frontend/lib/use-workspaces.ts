'use client'

import { useCallback, useEffect, useState } from 'react'
import type { Workspace } from './types'
import { createWorkspace, deleteWorkspace, fetchWorkspaces, isBackendConfigured, updateWorkspace } from './api-config'

const STORAGE_KEY = 'shiftdesk:v1'

interface Store {
  workspaces: Workspace[]
  activeId: string | null
}

export function useWorkspaces() {
  const [store, setStore] = useState<Store>({ workspaces: [], activeId: null })
  const [ready, setReady] = useState(false)
  const [syncError, setSyncError] = useState<string | null>(null)
  const [pendingWrites, setPendingWrites] = useState(0)

  useEffect(() => {
    let cancelled = false
    let localStore: Store | null = null
    try {
      const raw = localStorage.getItem(STORAGE_KEY)
      if (raw) localStore = JSON.parse(raw) as Store
    } catch {
      localStore = null
    }
    if (!isBackendConfigured) {
      if (localStore) setStore(localStore)
      setReady(true)
      return () => { cancelled = true }
    }

    fetchWorkspaces<Workspace>()
      .then(async (workspaces) => {
        if (cancelled) return
        if (workspaces.length === 0 && localStore?.workspaces.length) {
          await Promise.all(localStore.workspaces.map((workspace) => createWorkspace(workspace)))
          workspaces = await fetchWorkspaces<Workspace>()
        }
        setStore((current) => ({
          workspaces,
          activeId: workspaces.some((w) => w.id === current.activeId)
            ? current.activeId
            : (workspaces[0]?.id ?? null),
        }))
        setSyncError(null)
      })
      .catch((error: unknown) => {
        if (cancelled) return
        if (localStore) setStore(localStore)
        setSyncError(error instanceof Error ? error.message : 'Could not load workspaces from the backend.')
      })
      .finally(() => {
        if (!cancelled) setReady(true)
      })
    return () => { cancelled = true }
  }, [])

  useEffect(() => {
    if (ready && !isBackendConfigured) localStorage.setItem(STORAGE_KEY, JSON.stringify(store))
  }, [store, ready])

  const add = useCallback(async (w: Workspace): Promise<Workspace | null> => {
    setPendingWrites((count) => count + 1)
    try {
      const saved = isBackendConfigured ? await createWorkspace<Workspace>(w) : w
      setSyncError(null)
      setStore((s) => ({ workspaces: [...s.workspaces, saved], activeId: saved.id }))
      return saved
    } catch (error: unknown) {
      setSyncError(error instanceof Error ? error.message : 'Could not save workspace.')
      return null
    } finally {
      setPendingWrites((count) => Math.max(0, count - 1))
    }
  }, [])

  const select = useCallback((id: string) => setStore((s) => ({ ...s, activeId: id })), [])

  const remove = useCallback(async (id: string): Promise<boolean> => {
    setPendingWrites((count) => count + 1)
    try {
      if (isBackendConfigured) await deleteWorkspace(id)
      setSyncError(null)
      setStore((s) => {
        const workspaces = s.workspaces.filter((w) => w.id !== id)
        return { workspaces, activeId: s.activeId === id ? (workspaces[0]?.id ?? null) : s.activeId }
      })
      return true
    } catch (error: unknown) {
      setSyncError(error instanceof Error ? error.message : 'Could not delete workspace.')
      return false
    } finally {
      setPendingWrites((count) => Math.max(0, count - 1))
    }
  }, [])

  const active = store.workspaces.find((w) => w.id === store.activeId) ?? null

  const updateActive = useCallback(async (fn: (w: Workspace) => Workspace): Promise<boolean> => {
    if (!active) return false
    setPendingWrites((count) => count + 1)
    try {
      const next = fn(active)
      const saved = isBackendConfigured ? await updateWorkspace(next) : next
      setSyncError(null)
      setStore((s) => ({ ...s, workspaces: s.workspaces.map((w) => (w.id === saved.id ? saved : w)) }))
      return true
    } catch (error: unknown) {
      setSyncError(error instanceof Error ? error.message : 'Could not save workspace changes.')
      return false
    } finally {
      setPendingWrites((count) => Math.max(0, count - 1))
    }
  }, [active])

  return { ready, saving: pendingWrites > 0, syncError, workspaces: store.workspaces, active, add, select, remove, updateActive }
}
