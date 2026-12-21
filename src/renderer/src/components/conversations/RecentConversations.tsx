// Merge open chats with the current profile's history, keeping host and workspace identity.
import { selectKnownWorktreeById } from '@/store/workspaces/selection/known-worktree-selection'
import { useEffect, useMemo, useRef, useState } from 'react'
import { MessageSquare } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import { resolveVisibleWorkspaceHostIds } from '../../../../shared/workspace-view/workspace-host-visibility'
import {
  getRepoExecutionHostId,
  type ExecutionHostId
} from '../../../../shared/execution-host/execution-host'
import { useAppStoreFields, useAppStoreKey } from '@/store/use-app-store-keys'
import { useShallow } from '@/store/shallow'
import { useAppStore } from '@/store'
import { useProfileHistory } from '../sidebar/threads/use-profile-history'
import { Input } from '../ui/input'
import { openConversation } from './conversation-links'
import { recentScope, useFrontTab, useConversationView } from './conversation-navigation'
import { ChatName } from './WorkspaceList'
import type { Tab } from '../../../../shared/workspace-layout/tab-groups/tab-types'

type Recent = {
  id: string
  host: ExecutionHostId
  chat: string
  title: string
  at: number
  tab?: Tab
}
const identity = (item: Recent) => JSON.stringify([item.host, item.id, item.chat])

export function useRecentConversations() {
  const t = useTranslate()
  const [query, setQuery] = useState('')
  const { profile, history, ready } = useProfileHistory()
  const draft = useConversationView((v) => v.draft)
  const tabs = useAppStoreFields(
    ['unifiedTabsByWorktree'],
    useShallow((s) =>
      Object.values(s.unifiedTabsByWorktree).flatMap((rows) =>
        rows.filter((tab) => tab.contentType === 'agent-session')
      )
    )
  )
  const front = useFrontTab()
  const visible = useAppStoreKey('visibleWorkspaceHostIds')
  const scope = useAppStoreKey('workspaceHostScope')
  const items = useMemo(() => {
    const hosts = resolveVisibleWorkspaceHostIds(visible, scope)
    const all = new Map<string, Recent>()
    if (profile === history.profile) {
      for (const row of history.rows.values()) {
        if (!row.chat || row.deleted || row.archived || row.pendingClose) {
          continue
        }
        const item = {
          id: row.workspace,
          host: row.host,
          chat: row.chat,
          title: row.title,
          at: row.at
        }
        all.set(identity(item), item)
      }
    }
    for (const tab of tabs) {
      const item = {
        id: tab.worktreeId,
        host: tab.executionHostId ?? 'local',
        chat: tab.entityId,
        title: tab.customLabel ?? tab.label,
        at: tab.lastFocusedAt ?? tab.createdAt,
        tab
      }
      const key = identity(item)
      const saved = all.get(key)
      all.set(key, {
        ...item,
        at: Math.max(item.at, saved?.at ?? 0),
        title: tab.customLabel ?? saved?.title ?? tab.label
      })
    }
    return [...all.values()]
      .filter((item) => !hosts || hosts.includes(item.host))
      .sort((a, b) => b.at - a.at)
  }, [tabs, history, profile, visible, scope])
  const rows = useAppStoreFields(
    [
      'worktreesByRepo',
      'folderWorkspaces',
      'projectGroups',
      'repos',
      'detectedWorktreesByRepo',
      'floatingWorkspacePath',
      'activeWorktreeId',
      'activeWorkspaceExecutionHostId'
    ],
    useShallow((s) =>
      items.map((item) => {
        const row = selectKnownWorktreeById(s, item.id, item.host)
        if (!row || row.isArchived) {
          return null
        }
        const repo = s.repos.find(
          (r) => r.id === row.repoId && getRepoExecutionHostId(r) === item.host
        )
        return [repo?.displayName, row.displayName || row.path].filter(Boolean).join(' · ')
      })
    )
  )
  const list = items.flatMap((item, i) => {
    const detail = rows[i]
    return detail ? [{ ...item, detail }] : []
  })
  const resume = useRef<number>(0)
  const first = list[0]
  useEffect(() => {
    if (
      !draft?.resumeRecent ||
      !ready ||
      !first ||
      resume.current === draft.serial ||
      useConversationView.getState().draft !== draft ||
      useAppStore.getState().activeOrcaProfileId !== profile
    ) {
      return
    }
    resume.current = draft.serial
    void openConversation(recentScope, first.id, first.host, first.chat)
  }, [draft, ready, first, profile])
  const filtered = list.filter((item) =>
    `${item.title} ${item.detail}`.toLowerCase().includes(query.trim().toLowerCase())
  )
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2 p-2">
      <Input
        type="search"
        aria-label={t('common.search', 'Search')}
        placeholder={t('common.search', 'Search')}
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />
      <div className="scrollbar-sleek min-h-0 flex-1 overflow-y-auto">
        {filtered.map((item) => (
          <button
            key={identity(item)}
            type="button"
            aria-current={
              (!draft &&
                front?.contentType === 'agent-session' &&
                front.entityId === item.chat &&
                front.worktreeId === item.id &&
                (front.executionHostId ?? 'local') === item.host) ||
              undefined
            }
            onClick={() => void openConversation(recentScope, item.id, item.host, item.chat)}
            className="flex w-full items-start gap-2 rounded-md p-2 text-left text-[13px] hover:bg-sidebar-accent aria-current:bg-sidebar-accent"
          >
            <MessageSquare className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
            <span className="min-w-0">
              <span className="block truncate font-medium">
                {item.tab ? <ChatName tab={item.tab} /> : item.title}
              </span>
              <span className="block truncate text-xs text-muted-foreground">
                {item.detail}
                {item.host !== 'local' && ` · ${item.host}`}
              </span>
            </span>
          </button>
        ))}
        {ready && !filtered.length && (
          <p className="p-2 text-xs text-muted-foreground">
            {query
              ? t('conversation.noMatch', 'No matches')
              : t('conversation.noRecent', 'No recent chats')}
          </p>
        )}
      </div>
    </div>
  )
}
