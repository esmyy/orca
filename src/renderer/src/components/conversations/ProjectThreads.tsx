// Project workers keep their parent chat and each branch's own session and activity.
import type { Tab } from '../../../../shared/workspace-layout/tab-groups/tab-types'
import type { ExecutionHostId } from '../../../../shared/execution-host/execution-host'
import type { BotChatTreeWorker } from '../../../../shared/bots/bot-chat-tree'
import { selectBranch, type ConversationScope } from './conversation-navigation'
import { GitBranch, MessageSquare } from 'lucide-react'
import type { Bot } from '../../../../shared/bot-types'
import type { Worktree } from '../../../../shared/worktree/types'
import { chatPaneKeySessionId } from '../../../../shared/agent-session/view/chat-pane-address'
import { createWorkspaceOriginChatResolver } from '../../../../shared/bots/bot-sidebar-chat-groups'
import { folderWorkspaceKey } from '../../../../shared/workspace/identity/workspace-scope'
import { useTranslate } from '@/i18n/use-translate'
import { useBotOwnChatTree } from '../bots/use-bot-chat-tree'
import { botChatTreeWorkerOpen, WorkerStateIcon } from '../bots/BotChatTreeWorkerRow'
import { branchName, type ChatProject } from './projects'
import { openConversation } from './conversation-links'

function onWorkspace(item: BotChatTreeWorker, bot: Bot, row: Worktree, host: ExecutionHostId) {
  return (
    item.worktreeId === row.id &&
    (!item.hostId || item.hostId === 'local' ? bot.hostId : item.hostId) === host
  )
}

function workerLaunch(bot: Bot, worker: BotChatTreeWorker) {
  return worker.paneKey || (worker.dispatchId && !worker.neverStarted)
    ? botChatTreeWorkerOpen(bot, worker)
    : undefined
}

// Dispatches can outlive their tabs. Resolve them through the Bot that started the work.
export function BranchWorkers({
  bot,
  row,
  host,
  scope,
  sessions,
  query
}: {
  bot: Bot
  row: Worktree
  host: ExecutionHostId
  scope: ConversationScope
  sessions: ReadonlySet<string>
  query: string
}) {
  const tree = useBotOwnChatTree(bot)
  const shown = new Set(sessions)
  return (
    <>
      {tree.chats.flatMap((chat) =>
        [...chat.running, ...chat.finished].flatMap((worker) => {
          if (
            !onWorkspace(worker, bot, row, host) ||
            ![worker.title, chat.title, row.branch].join(' ').toLowerCase().includes(query)
          ) {
            return []
          }
          const session = worker.paneKey ? chatPaneKeySessionId(worker.paneKey) : null
          const launch = session ? undefined : workerLaunch(bot, worker)
          const key = session ?? worker.key
          if (shown.has(key) || (!session && !launch)) {
            return []
          }
          shown.add(key)
          return [
            <button
              key={key}
              type="button"
              className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 pl-6 text-left text-xs hover:bg-sidebar-accent"
              onClick={() =>
                void openConversation(scope, row.id, host, session ?? undefined, launch)
              }
            >
              <WorkerStateIcon state={worker.state} />
              <span className="truncate">{worker.title}</span>
            </button>
          ]
        })
      )}
    </>
  )
}

export function ProjectThreads({
  project,
  bot,
  rows,
  query,
  activeId,
  front,
  renderOther
}: {
  activeId: string | null
  front: Tab | null
  renderOther: (row: Worktree, sessions: ReadonlySet<string>) => React.ReactNode
  project: ChatProject
  bot: Bot
  rows: Worktree[]
  query: string
}) {
  const t = useTranslate()
  const tree = useBotOwnChatTree(bot)
  const resolve = createWorkspaceOriginChatResolver(
    tree.chats,
    rows,
    tree.workspaceChats,
    tree.workspaceChatsByHost,
    bot.hostId
  )
  const scope = { kind: 'project' as const, key: project.key }
  const represented = new Map<string, Set<string>>()
  const groups = tree.chats.map((chat) => {
    const workers = [...chat.running, ...chat.finished]
    const title =
      chat.origin === 'home'
        ? t('bots.chats.home', 'Home Chat')
        : chat.title || t('bots.chats.untitled', 'New chat')
    const children = rows.flatMap((row) => {
      const matches = workers.filter((item) => onWorkspace(item, bot, row, project.hostId))
      if (!matches.length && resolve(row) !== chat.chatId) {
        return []
      }
      const name = branchName(row.branch) || row.displayName
      return (matches.length ? matches : [undefined]).flatMap((worker) => {
        const session = worker?.paneKey ? chatPaneKeySessionId(worker.paneKey) : null
        const launch = worker && !session ? workerLaunch(bot, worker) : undefined
        if (![title, name, worker?.title, bot.name].join(' ').toLowerCase().includes(query)) {
          return []
        }
        if (session) {
          const seen = represented.get(row.id) ?? new Set<string>()
          if (seen.has(session)) {
            return []
          }
          seen.add(session)
          represented.set(row.id, seen)
        }
        return [
          <button
            key={JSON.stringify([row.id, worker?.key])}
            aria-current={
              (!!session && activeId === row.id && front?.entityId === session) || undefined
            }
            type="button"
            className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 pl-6 text-left text-xs hover:bg-sidebar-accent aria-current:bg-sidebar-accent"
            onClick={() =>
              session || launch
                ? void openConversation(scope, row.id, project.hostId, session ?? undefined, launch)
                : selectBranch(scope, project, row.id)
            }
          >
            {worker ? <WorkerStateIcon state={worker.state} /> : <GitBranch className="size-3.5" />}
            <span className="truncate">
              {name}
              {worker?.title && worker.title !== name && ` · ${worker.title}`}
            </span>
          </button>
        ]
      })
    })
    if (!children.length) {
      return null
    }
    return (
      <div key={chat.chatId}>
        <button
          type="button"
          aria-current={
            (activeId === folderWorkspaceKey(bot.folderWorkspaceId) &&
              (front?.entityId === chat.chatId ||
                (!!chat.liveSessionId && front?.entityId === chat.liveSessionId))) ||
            undefined
          }
          className="flex w-full items-center gap-2 rounded-md aria-current:bg-sidebar-accent p-2 text-left text-[13px] font-medium hover:bg-sidebar-accent"
          onClick={() =>
            void openConversation(
              scope,
              folderWorkspaceKey(bot.folderWorkspaceId),
              bot.hostId,
              chat.liveSessionId ?? chat.chatId
            )
          }
        >
          <MessageSquare className="size-3.5 shrink-0" />
          <span className="truncate">{title}</span>
          <span className="ml-auto truncate text-xs text-muted-foreground">{bot.name}</span>
        </button>
        {children}
      </div>
    )
  })
  return (
    <>
      {groups}
      {rows.map((row) => renderOther(row, represented.get(row.id) ?? new Set()))}
    </>
  )
}
