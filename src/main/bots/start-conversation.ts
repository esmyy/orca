// Launch one owner-authored message using a Bot preset in its Home or an existing project.
import { randomUUID } from 'node:crypto'
import { folderWorkspaceKey } from '../../shared/workspace/identity/workspace-scope'
import { OWNER_ACTS_FOR } from '../../shared/bots/bot-acts-for'
import type { Bot } from '../../shared/bot-types'
import type { BotSessionStartParams } from '../../shared/rpc-contract/bots-params'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import { startBotSession } from './bot-chat-session'

export async function startConversation(
  runtime: OrcaRuntimeService,
  bot: Bot,
  opening: NonNullable<BotSessionStartParams['opening']>
) {
  const { project, launch, text } = opening
  if (project) {
    const { worktrees } = await runtime.getWorktreePs(2, true, false, project.workspaceId, {
      includeSidebarHidden: true
    })
    const matches = worktrees.filter(
      (row) => row.worktreeId === project.workspaceId && (!row.hostId || row.hostId === 'local')
    )
    const row = matches[0]
    if (
      matches.length !== 1 ||
      !row ||
      row.isArchived ||
      row.repoId !== project.repoId ||
      row.branch.replace(/^refs\/heads\//, '') !== project.branch ||
      runtime.bots
        .list()
        .some((entry) => folderWorkspaceKey(entry.folderWorkspaceId) === row.worktreeId)
    ) {
      throw new Error('workspace_unavailable')
    }
  }
  const sessionId = await startBotSession(runtime, launch ? { ...bot, launch } : bot, {
    actsFor: { actsFor: [...OWNER_ACTS_FOR] },
    message: { text, clientMessageId: randomUUID() },
    projectWorkspaceId: project?.workspaceId
  })
  return { sessionId, started: true }
}
