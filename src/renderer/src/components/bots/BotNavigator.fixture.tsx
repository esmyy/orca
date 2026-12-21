// Model a bot-owned worktree with its parent chat and a second independent conversation.
import { defineFixture } from '../../component-fixtures/component-fixture'
import {
  botPanelPage,
  fixtureChat,
  fixtureCos,
  stubBotPanel
} from '../../component-fixtures/fixture-bot-panel'
import { makeRepo } from '../worktree-jump/worktree-jump-palette-test-fixtures'
import { makeWorktree } from '@/store/slices/worktrees/worktree.test-fixture'
import { worktreeWorkspaceKey } from '../../../../shared/workspace/identity/workspace-scope'
import { BotNavigationContext, useActiveBotNavigation } from './bot-navigation'
import BotNavigator from './BotNavigator'

const bot = { ...fixtureCos, name: 'Bug Fixer' }
const branch = 'fix/upload-retry'
const row = makeWorktree({
  id: 'repo-1::/tmp/upload-retry',
  repoId: 'repo-1',
  hostId: bot.hostId,
  branch: `refs/heads/${branch}`,
  displayName: 'Upload retry',
  botOwner: { botId: bot.id, how: 'created', installationId: 'fixture' }
})
const chats = [
  fixtureChat(bot.chatSessionId!, 'Home Chat', {
    origin: 'home',
    tab: true,
    preview: 'The upload fix is ready to review.',
    running: [
      {
        key: 'upload',
        title: 'Retry interrupted uploads',
        branch,
        state: 'running',
        startedAt: Date.now() - 120_000,
        worktreeId: row.id,
        dispatchId: 'upload'
      }
    ]
  }),
  fixtureChat('side', 'Review the next release', { preview: 'The checks are passing.' })
]
function Preview(): React.JSX.Element | null {
  const value = useActiveBotNavigation(true)
  return value ? (
    <BotNavigationContext.Provider value={value}>
      <div className="flex h-[540px]">
        <BotNavigator navigation={value} />
      </div>
    </BotNavigationContext.Provider>
  ) : null
}
export const navigation = defineFixture({
  width: 320,
  store: {
    ...botPanelPage(false, 'working'),
    activeView: 'terminal',
    repos: [{ ...makeRepo(), id: row.repoId, displayName: 'Uploads', path: '/tmp/uploads' }],
    activeWorkspaceExecutionHostId: bot.hostId,
    activeWorktreeId: row.id,
    activeWorkspaceKey: worktreeWorkspaceKey(row.id),
    worktreesByRepo: { [row.repoId]: [row] }
  },
  setup: stubBotPanel(
    {
      workers: [],
      inProgress: [],
      completed: [],
      automations: [],
      waits: [],
      upNext: { state: { running: false, seenAt: 1 }, items: [] }
    },
    bot,
    chats
  ),
  render: () => <Preview />
})
