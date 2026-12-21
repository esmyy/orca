// Project actions are scoped to the draft's checkout, never the last active tab.
import { FileDiff, FolderOpen, GitBranch, GitPullRequest, Plus } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStore } from '@/store'
import { selectFrontTab } from '@/store/slices/tabs/active-tab-selection'
import { appStoreActions } from '@/store/actions'
import { useWorktreeAgentRows } from '../sidebar/workspace-card/activity/useWorktreeAgentRows'
import { Button } from '../ui/button'
import type { Worktree } from '../../../../shared/worktree/types'
import { branchName, type ChatProject } from './projects'
import { openWorkspace } from './conversation-links'
import { type Draft, workspaceAnchor, useConversationView } from './conversation-navigation'

export function ProjectOverview({
  draft,
  project,
  workspace,
  count,
  title,
  create
}: {
  draft: Draft
  project?: ChatProject
  workspace?: Worktree
  count: number
  title: string
  create: () => void
}) {
  const t = useTranslate()
  const activeAgents = useWorktreeAgentRows(workspace?.id ?? '', !!workspace, project?.hostId)
  const working = activeAgents.filter((item) => item.state === 'working').length
  const inspect = (tab: 'source-control' | 'checks' | 'explorer') => {
    if (!workspace || !project || !openWorkspace(workspace.id, project.hostId, true)) {
      return
    }
    const state = useAppStore.getState()
    if (
      state.activeWorktreeId !== workspace.id ||
      (state.activeWorkspaceExecutionHostId ?? 'local') !== project.hostId
    ) {
      return
    }
    useConversationView.setState({
      draft: { ...draft, anchor: workspaceAnchor(), tools: { tabId: selectFrontTab(state)?.id } }
    })
    appStoreActions.setRightSidebarTab(tab)
    appStoreActions.setRightSidebarOpen(true)
  }
  return (
    <div className="scrollbar-sleek flex min-h-0 flex-1 flex-col overflow-y-auto px-5">
      <div className="my-auto flex w-full max-w-2xl flex-col items-center gap-3 self-center py-6 text-center">
        <h2 className="max-w-full truncate text-lg font-medium">{project?.name ?? title}</h2>
        {project && (
          <>
            <div className="flex max-w-full flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
              {project.git && workspace && (
                <span className="flex min-w-0 max-w-full items-center gap-1">
                  <GitBranch className="size-3.5 shrink-0" />
                  <span className="truncate">
                    {branchName(workspace.branch) || workspace.displayName}
                  </span>
                </span>
              )}
              {project.git && (
                <span>
                  {t('conversation.workspaceCount', 'Workspaces · {{total}}', {
                    total: count
                  })}
                </span>
              )}
              {working > 0 && (
                <span>{t('conversation.working', 'Working · {{total}}', { total: working })}</span>
              )}
            </div>
            <div className="flex flex-wrap justify-center gap-2">
              {workspace && (
                <Button variant="outline" size="sm" onClick={() => inspect('explorer')}>
                  <FolderOpen />
                  {t('conversation.files', 'Files')}
                </Button>
              )}
              {project.git && workspace && (
                <>
                  <Button variant="outline" size="sm" onClick={() => inspect('source-control')}>
                    <FileDiff />
                    {t('conversation.changes', 'View changes')}
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => inspect('checks')}>
                    <GitPullRequest />
                    {workspace.linkedPR
                      ? `PR #${workspace.linkedPR}`
                      : t('conversation.checks', 'PR and checks')}
                  </Button>
                </>
              )}
              {project.git && (
                <Button variant="outline" size="sm" onClick={create}>
                  <Plus />
                  {t('conversation.create', 'New Worktree')}
                </Button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  )
}
