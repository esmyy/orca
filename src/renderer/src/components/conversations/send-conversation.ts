// First send is the sole admission point. Recheck the host, checkout and owner before launch.
import { useAppStore } from '@/store'
import { appStoreActions } from '@/store/actions'
import { botRefKey, callBotRpc } from '@/lib/bot-hosts'
import { launchAgentInNewTabWithOutcome } from '@/lib/agent-session/launch/new-tab/launch-agent-in-new-tab'
import { settleAgentTabLaunch } from '@/lib/agent-session/launch/new-tab/launch-agent-in-new-tab-host-agents'
import { createThreadOwnerChangeCheck } from '../sidebar/threads/start-thread'
import { openBotChatTab } from '../bots/bot-session-open'
import { createNonSecureContextUuid } from '../../../../shared/identifiers/non-secure-context-uuid'
import { THREAD_HOME_REQUEST } from '../../../../shared/folder-workspaces/thread-home'
import { folderWorkspaceKey } from '../../../../shared/workspace/identity/workspace-scope'
import {
  agentPickerFreshLaunchInputs,
  type AgentPickerDraft,
  type AgentPickerEntry
} from '../../../../shared/agent-launch/picker/agent-launch-picker'
import { botLaunchFromChoices } from '../../../../shared/bots/bot-launch'
import { isBotAgent, type Bot } from '../../../../shared/bot-types'
import type { Worktree } from '../../../../shared/worktree/types'
import { branchName, type ChatProject } from './projects'
import { openConversation, openWorkspace, rememberConversation } from './conversation-links'
import {
  clearConversationView,
  showConversation,
  useConversationView
} from './conversation-navigation'

export type Choice = {
  agent: AgentPickerEntry['agent']
  draft?: AgentPickerDraft
  entry?: AgentPickerEntry
}
export async function sendConversation(
  text: string,
  choice: Choice,
  project?: ChatProject,
  row?: Worktree,
  bot?: Bot
) {
  const hostId = project?.hostId ?? bot?.hostId ?? 'local'
  const initial = useConversationView.getState()
  const stale = createThreadOwnerChangeCheck(hostId)
  const current = () => !stale() && useConversationView.getState().draft === initial.draft
  const { agent, draft, entry } = choice
  const scope =
    initial.scope?.kind === 'recent'
      ? initial.scope
      : bot && (!project || initial.scope?.kind === 'bot')
        ? { kind: 'bot' as const, key: botRefKey(bot) }
        : project
          ? { kind: 'project' as const, key: project.key }
          : null
  const available = () => {
    if (!project) {
      return !row
    }
    if (!row || row.isArchived || row.isBare) {
      return false
    }
    const active = useAppStore.getState().getKnownWorktreeById(row.id, hostId)
    return (
      active &&
      !active.isArchived &&
      !active.isBare &&
      active.repoId === row.repoId &&
      active.path === row.path &&
      active.branch === row.branch
    )
  }
  if (!current() || !available()) {
    return false
  }
  if (bot) {
    if (bot.shareViewer || bot.paused || bot.hostId !== hostId || !isBotAgent(agent)) {
      return false
    }
    const result = await callBotRpc<{ started?: boolean; sessionId: string }>(
      bot,
      'bots.session.start',
      {
        botId: bot.id,
        agent,
        opening: {
          text,
          launch: draft ? (botLaunchFromChoices(draft.choices) ?? undefined) : undefined,
          project: row
            ? { workspaceId: row.id, repoId: row.repoId, branch: branchName(row.branch) }
            : undefined
        }
      }
    )
    if (!result.started) {
      return false
    }
    if (stale()) {
      return true
    }
    if (row && project && scope) {
      rememberConversation({
        id: row.id,
        hostId,
        sessionId: result.sessionId,
        projectKey: project.key,
        botKey: botRefKey(bot),
        home: initial.draft?.home
      })
      if (current()) {
        await openConversation(scope, row.id, hostId, result.sessionId)
      }
    } else if (current() && (await openBotChatTab(bot, result.sessionId)) && current()) {
      if (scope?.kind === 'recent') {
        showConversation(scope, { id: folderWorkspaceKey(bot.folderWorkspaceId), hostId })
      } else {
        clearConversationView()
      }
    }
    return true
  }
  let id = row?.id
  if (!id) {
    const home = await appStoreActions.createFolderWorkspace(
      { projectGroupId: THREAD_HOME_REQUEST, agentLaunchMode: 'structured' },
      { runtimeEnvironmentId: null }
    )
    if (!home || !current()) {
      return false
    }
    id = folderWorkspaceKey(home.folderWorkspace.id)
  }
  const workspaceId = id
  const result = await settleAgentTabLaunch(
    launchAgentInNewTabWithOutcome({
      requestId: createNonSecureContextUuid(),
      worktreeId: workspaceId,
      workspaceExecutionHostId: hostId,
      selectedExecutionHostId: hostId,
      agent,
      requestedSurface: 'chat',
      prompt: text,
      promptDelivery: 'auto-submit',
      ...(draft
        ? agentPickerFreshLaunchInputs(draft, { surface: 'chat', executionHostId: hostId }, entry)
        : {}),
      beforeSurfaceOpen: (surface) => {
        if (surface.kind === 'local-terminal') {
          return false
        }
        if (!current() || !available() || !openWorkspace(workspaceId, hostId, true)) {
          return false
        }
        if (scope) {
          showConversation(scope, { id: workspaceId, hostId })
        } else {
          clearConversationView()
        }
        return true
      }
    })
  )
  if (result.kind !== 'structured') {
    return false
  }
  if (project && !stale()) {
    rememberConversation({
      id: workspaceId,
      hostId,
      sessionId: result.sessionId,
      projectKey: project.key,
      home: initial.draft?.home
    })
  }
  return true
}
