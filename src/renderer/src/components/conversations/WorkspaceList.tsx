// Project and Bot views share the workspace and session identities used to reopen history.
import { getRepoExecutionHostId } from '../../../../shared/execution-host/execution-host'
import { BranchWorkers, ProjectThreads } from './ProjectThreads'
import { navigationOwner } from '../bots/bot-navigation'
import { useAppStoreWithHostStatuses } from '@/store/slices/runtime-status/views/use-runtime-status-view'
import { useState } from 'react'
import { GitBranch, MessageSquare, Folder } from 'lucide-react'
import { useAppStoreFields, useAppStoreKey } from '@/store/use-app-store-keys'
import { shallow, useShallow } from '@/store/shallow'
import { getIndexedAllWorktrees } from '@/store/slices/worktrees/listing/worktree-catalog-index'
import { useBots, useBotsEnabled } from '@/lib/bot-catalog'
import { botRefKey } from '@/lib/bot-hosts'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { useProfileHistory } from '../sidebar/threads/use-profile-history'
import { Input } from '../ui/input'
import type { Bot } from '../../../../shared/bot-types'
import type { Worktree } from '../../../../shared/worktree/types'
import type { Tab } from '../../../../shared/workspace-layout/tab-groups/tab-types'
import { useChatProjects, branchName, type ChatProject, useProjectRows } from './projects'
import { openConversation, useLinks } from './conversation-links'
import { selectBranch, useFrontTab, useConversationView } from './conversation-navigation'
import { useStructuredChatTabNaming } from '@/runtime/native-chat/naming/structured-conversation-name'

type Source = { project?: ChatProject; bot?: Bot; linked?: readonly Worktree[] }
type Chat = { id: string; title: string; tab?: Tab; at: number }
export function ChatName({ tab }: { tab: Tab }) {
  const naming = useStructuredChatTabNaming(tab)
  return <>{tab.customLabel ?? naming.name ?? tab.label}</>
}
function Rows({
  project,
  bot,
  linked,
  branches,
  query,
  embedded
}: { branches: boolean; query: string; embedded?: boolean } & Source) {
  const t = useTranslate()
  const links = useLinks()
  const bots = useBots(useBotsEnabled())
  const refs = bot
    ? links.filter((link) => link.botKey === botRefKey(bot))
    : links.filter((link) => link.projectKey === project?.key)
  const projectRows = useProjectRows(project)
  const projects = useChatProjects()
  const extra = useAppStoreFields(
    ['worktreesByRepo'],
    useShallow((s) =>
      bot
        ? getIndexedAllWorktrees(s.worktreesByRepo).filter(
            (row) =>
              !row.isArchived &&
              refs.some((link) => link.id === row.id && link.hostId === (row.hostId ?? 'local'))
          )
        : []
    )
  )
  const rows = project
    ? projectRows
    : [...(linked ?? []), ...extra.filter((row) => !linked?.includes(row))]
  const active = useAppStoreKey('activeWorktreeId')
  const activeHost = useAppStoreKey('activeWorkspaceExecutionHostId')
  const draft = useConversationView((view) => view.draft)
  const front = useFrontTab()
  const tabs = useAppStoreFields(
    ['unifiedTabsByWorktree'],
    useShallow((s) =>
      rows.flatMap(
        (row) =>
          s.unifiedTabsByWorktree[row.id]?.filter((tab) => tab.contentType === 'agent-session') ??
          []
      )
    )
  )
  const { history, profile } = useProfileHistory()
  const saved =
    history.profile === profile
      ? [...history.rows.values()].filter((item) => item.chat && !item.deleted && !item.archived)
      : []
  const term = query.trim().toLowerCase()
  const scope = bot
    ? { kind: 'bot' as const, key: botRefKey(bot) }
    : { kind: 'project' as const, key: project!.key }
  const repos = useAppStoreKey('repos')
  const owners = useAppStoreWithHostStatuses(
    (state, statuses) =>
      project
        ? projectRows.map((row) =>
            row.botOwner ? navigationOwner(state, statuses, bots, row.id, project.hostId) : null
          )
        : [],
    shallow
  )
  const grouped =
    project && !branches
      ? [...new Set(owners)].flatMap((owner) =>
          owner && !owner.shareViewer
            ? [
                <ProjectThreads
                  key={botRefKey(owner)}
                  project={project}
                  bot={owner}
                  rows={projectRows.filter((_row, index) => owners[index] === owner)}
                  query={term}
                  activeId={!draft && (activeHost ?? 'local') === project.hostId ? active : null}
                  front={front}
                  renderOther={renderRow}
                />
              ]
            : []
        )
      : []
  function renderRow(row: Worktree, represented?: ReadonlySet<string>) {
    const hostId = row.hostId ?? project?.hostId ?? bot?.hostId ?? 'local'
    const environment =
      project ??
      projects.find(
        (p) =>
          p.hostId === hostId && (p.folder ? p.folder.id === row.id : p.repo?.id === row.repoId)
      )
    const selected = draft
      ? draft.workspaceId === row.id && draft.projectKey === environment?.key
      : active === row.id && (!activeHost || activeHost === hostId)
    const owner = bot ?? owners[projectRows.indexOf(row)]
    const name = branchName(row.branch) || row.displayName
    const context = [
      project
        ? null
        : repos.find((repo) => repo.id === row.repoId && getRepoExecutionHostId(repo) === hostId)
            ?.displayName,
      name,
      hostId === 'local' ? null : hostId
    ]
      .filter(Boolean)
      .join(' · ')
    const chats = new Map<string, Chat>()
    const related = refs.filter((link) => link.id === row.id && link.hostId === hostId)
    for (const item of saved) {
      if (item.workspace === row.id && item.host === hostId && item.chat) {
        chats.set(item.chat, { id: item.chat, title: item.title, at: item.at })
      }
    }
    for (const tab of tabs) {
      if (tab.worktreeId === row.id && (tab.executionHostId ?? 'local') === hostId) {
        chats.set(tab.entityId, {
          id: tab.entityId,
          title: tab.customLabel ?? tab.label,
          tab,
          at: Infinity
        })
      }
    }
    for (const link of related) {
      if (
        !chats.has(link.sessionId) &&
        ![...history.rows.values()].some(
          (item) => item.chat === link.sessionId && (item.archived || item.deleted)
        )
      ) {
        chats.set(link.sessionId, {
          id: link.sessionId,
          title: t('bots.chats.untitled', 'New chat'),
          at: 0
        })
      }
    }
    const entries = [...chats.values()]
      .sort((a, b) => b.at - a.at)
      .flatMap((chat) => {
        if (represented?.has(chat.id)) {
          return []
        }
        const ref = related.find((link) => link.sessionId === chat.id)
        if (embedded && !ref) {
          return []
        }
        const preset =
          bot ??
          (ref
            ? bots.find((item) => botRefKey(item) === ref.botKey)
            : owners[projectRows.indexOf(row)])
        const detail = [preset?.name, context].filter(Boolean).join(' · ')
        if (![detail, chat.title].join(' ').toLowerCase().includes(term)) {
          return []
        }
        return [
          <button
            key={chat.id}
            type="button"
            title={detail}
            aria-current={(!draft && selected && front?.entityId === chat.id) || undefined}
            onClick={() => void openConversation(scope, row.id, hostId, chat.id)}
            className={cn(
              'flex w-full items-start gap-2 rounded-md p-2 text-left text-[13px] hover:bg-sidebar-accent aria-current:bg-sidebar-accent',
              branches && 'pl-6'
            )}
          >
            <MessageSquare className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
            <span className="min-w-0">
              <span className="block truncate font-medium">
                {chat.tab ? <ChatName tab={chat.tab} /> : chat.title}
              </span>
              {!branches && (
                <span className="block truncate text-xs text-muted-foreground">{detail}</span>
              )}
            </span>
          </button>
        ]
      })
    if (!entries.length && (!branches || !context.toLowerCase().includes(term))) {
      return []
    }
    return [
      <div key={JSON.stringify([hostId, row.id])}>
        {branches && (
          <button
            type="button"
            disabled={!environment}
            onClick={() => environment && selectBranch(scope, environment, row.id)}
            title={row.path}
            aria-current={selected || undefined}
            className="flex w-full items-center gap-2 rounded-md px-2 py-2 text-left text-[13px] font-medium hover:bg-sidebar-accent aria-current:bg-sidebar-accent"
          >
            {row.branch ? (
              <GitBranch className="size-3.5 shrink-0" />
            ) : (
              <Folder className="size-3.5 shrink-0" />
            )}
            <span className="truncate">{context}</span>
          </button>
        )}
        {branches && (selected || !environment || term) && owner && !owner.shareViewer && (
          <BranchWorkers
            bot={owner}
            row={row}
            host={hostId}
            scope={scope}
            sessions={new Set(chats.keys())}
            query={term}
          />
        )}
        {(!branches || selected || term || !environment) && entries}
      </div>
    ]
  }
  const contents = rows.flatMap((row, index) => {
    const owner = owners[index]
    return !branches && project && owner && !owner.shareViewer ? [] : renderRow(row)
  })
  return (
    <>
      {grouped}
      {contents.length || grouped.length || embedded ? (
        contents
      ) : (
        <p className="p-2 text-xs text-muted-foreground">
          {term
            ? t('conversation.noMatch', 'No matches')
            : branches
              ? t('conversation.emptyBranches', 'No available workspaces')
              : t('conversation.empty', 'Start a conversation in this project.')}
        </p>
      )}
    </>
  )
}
export function BotProjectChats({ bot, query }: { bot: Bot; query: string }) {
  const links = useLinks()
  return links.some((link) => link.botKey === botRefKey(bot)) ? (
    <Rows bot={bot} query={query} branches={false} embedded />
  ) : null
}
export function WorkspaceList({ branches, ...source }: Source & { branches: boolean }) {
  const t = useTranslate()
  const [query, setQuery] = useState('')
  const label = t('common.search', 'Search')
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2 p-2">
      <Input
        type="search"
        placeholder={label}
        aria-label={label}
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />
      <div className="scrollbar-sleek min-h-0 flex-1 overflow-y-auto">
        <Rows {...source} query={query} branches={branches} />
      </div>
    </div>
  )
}
