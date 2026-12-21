// Host-qualified project choices and the existing directories that can actually run a chat.
import type { ConversationScope } from './conversation-navigation'
import { isPairedWebClientWindow } from '@/app-shell/chrome/desktop-window-chrome'
import { getRuntimeRepoBaseRefDefault } from '@/runtime/source-control/references/runtime-repo-client'
import { createContext, useMemo, useEffect, useState } from 'react'
import { useAppStoreKey, useAppStoreEntry } from '@/store/use-app-store-keys'
import { useCurrentWindowProjectScope } from '@/lib/workspace/ownership/window-ownership-client'
import { useBots, useBotsEnabled } from '@/lib/bot-catalog'
import { useBotGroups } from '@/lib/bot-group-list'
import { isHome } from '../../../../shared/bots/bot-homes'
import {
  getRepoExecutionHostId,
  type ExecutionHostId
} from '../../../../shared/execution-host/execution-host'
import { getNewWorkspaceDialogEligibleRepos } from '../../../../shared/new-workspace/new-workspace-dialog-repo'
import { isRepoHiddenFromProjects } from '../../../../shared/project/catalog/hidden-projects'
import { isFolderRepo } from '../../../../shared/repository/repo-kind'
import type { Repo } from '../../../../shared/repository/repo-types'
import { filterReposForProjectWindow } from '../../../../shared/sidebar-list/project-window-scope'
import { resolveVisibleWorkspaceHostIds } from '../../../../shared/workspace-view/workspace-host-visibility'
import { folderWorkspaceToWorktree } from '../../../../shared/folder-workspaces/folder-workspace-worktree'
import { isThreadHomeRequestOrGroup } from '../../../../shared/folder-workspaces/thread-home'
import type { Worktree } from '../../../../shared/worktree/types'

export type ChatProject = {
  key: string
  name: string
  hostId: ExecutionHostId
  repo?: Repo
  folder?: Worktree
  git: boolean
}

export function useChatProjects(): ChatProject[] {
  const repos = useAppStoreKey('repos')
  const folders = useAppStoreKey('folderWorkspaces')
  const scope = useCurrentWindowProjectScope()
  const enabled = useBotsEnabled()
  const bots = useBots(enabled)
  const groups = useBotGroups(enabled)
  const visible = useAppStoreKey('visibleWorkspaceHostIds')
  const hostScope = useAppStoreKey('workspaceHostScope')
  const filter = useAppStoreKey('filterRepoIds')
  return useMemo(() => {
    const hosts = scope ? null : resolveVisibleWorkspaceHostIds(visible, hostScope)
    const allowed = scope ? filterReposForProjectWindow(repos, scope) : repos
    const projects: ChatProject[] = []
    for (const repo of getNewWorkspaceDialogEligibleRepos(allowed)) {
      const hostId = getRepoExecutionHostId(repo)
      if (
        isRepoHiddenFromProjects(repo) ||
        (hosts && !hosts.includes(hostId)) ||
        (!scope && filter.length && !filter.includes(repo.id))
      ) {
        continue
      }
      projects.push({
        key: JSON.stringify([hostId, 'repo', repo.id]),
        name: repo.displayName,
        hostId,
        repo,
        git: !isFolderRepo(repo)
      })
    }
    if (!scope && !filter.length) {
      const homes = [...bots, ...groups]
      for (const folder of folders) {
        const hostId = getRepoExecutionHostId(folder)
        if (
          folder.isArchived ||
          folder.botOwner ||
          folder.orchestrationProvenance ||
          isThreadHomeRequestOrGroup(folder.projectGroupId) ||
          isHome(folder, homes) ||
          (hosts && !hosts.includes(hostId))
        ) {
          continue
        }
        if (projects.some((p) => p.hostId === hostId && p.repo?.path === folder.folderPath)) {
          continue
        }
        projects.push({
          key: JSON.stringify([hostId, 'folder', folder.id]),
          name: folder.name,
          hostId,
          folder: folderWorkspaceToWorktree(folder),
          git: false
        })
      }
    }
    return projects
  }, [repos, folders, scope, bots, groups, visible, hostScope, filter])
}

export function useProjectRows(project?: ChatProject): Worktree[] {
  const repos = useAppStoreKey('repos')
  const rows = useAppStoreEntry('worktreesByRepo', project?.repo?.id ?? null)
  return useMemo(() => {
    if (!project) {
      return []
    }
    if (project.folder) {
      return [project.folder]
    }
    const unique = repos.filter((repo) => repo.id === project.repo?.id).length === 1
    return (rows ?? []).filter(
      (row) =>
        !row.isArchived &&
        !row.isBare &&
        row.repoId === project.repo?.id &&
        (row.hostId ? row.hostId === project.hostId : unique)
    )
  }, [project, rows, repos])
}

export function branchName(ref: string): string {
  return ref.replace(/^refs\/heads\//, '')
}

export function defaultBranch(ref: string): string {
  return ref.startsWith('refs/heads/')
    ? branchName(ref)
    : ref.replace(/^refs\/remotes\/[^/]+\//, '').replace(/^(origin|upstream)\//, '')
}

// A main checkout may be on a feature branch. Match the actual ref, never its display name.
export function draftWorkspace(
  project: ChatProject,
  rows: Worktree[],
  ref: string | null,
  selected?: string
): Worktree | undefined {
  if (selected) {
    return rows.find((row) => row.id === selected)
  }
  if (!project.git) {
    return (
      project.folder ??
      rows.find((row) => row.path === project.repo?.path) ??
      (rows.length === 1 ? rows[0] : undefined)
    )
  }
  if (!ref) {
    return undefined
  }
  const matches = rows.filter((row) => row.branch && branchName(row.branch) === defaultBranch(ref))
  return matches.length === 1 ? matches[0] : matches.find((row) => row.isMainWorktree)
}

export const ProjectContext = createContext<ChatProject | null>(null)
export function useCurrentProject(enabled: boolean, scope: ConversationScope | null) {
  const projects = useChatProjects()
  const active = useAppStoreKey('activeWorktreeId')
  const hostId = useAppStoreKey('activeWorkspaceExecutionHostId')
  const repoId = useAppStoreKey('activeRepoId')
  if (!enabled || isPairedWebClientWindow()) {
    return null
  }
  if (scope) {
    return scope.kind === 'project' ? (projects.find((p) => p.key === scope.key) ?? null) : null
  }
  const matches = projects.filter(
    (p) =>
      (!hostId || p.hostId === hostId) &&
      (p.folder ? p.folder.id === active : p.repo?.id === repoId)
  )
  return active && matches.length === 1 ? matches[0] : null
}

export function useDefaultRef(project?: ChatProject) {
  const [resolved, setResolved] = useState<{ key: string; ref: string | null }>()
  const repoId = project?.repo?.id
  const configured = project?.repo?.worktreeBaseRef
  const host = project?.hostId
  const key = project?.git ? project.key : undefined
  useEffect(() => {
    if (!key || !repoId || !host || configured) {
      return
    }
    let cancelled = false
    void getRuntimeRepoBaseRefDefault(host, repoId)
      .then((result) => {
        if (!cancelled) {
          setResolved({ key, ref: result.defaultBaseRef })
        }
      })
      .catch(() => {
        if (!cancelled) {
          setResolved({ key, ref: null })
        }
      })
    return () => {
      cancelled = true
    }
  }, [key, repoId, host, configured])
  return configured || (resolved?.key === key ? resolved?.ref : undefined)
}
