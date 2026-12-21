// In-chat agent changes apply to this session, including the owner Home.
import { createContext, useMemo } from 'react'
import { getRuntimeTargetHostId } from '@/runtime/rpc/targets/runtime-client-target'
import { folderWorkspaceKey } from '../../../../shared/workspace/identity/workspace-scope'
import {
  useNativeChatHarnessSwitch,
  type NativeChatHarnessSwitchControl
} from '../native-chat/session/options/structured/use-native-chat-harness-switch'
import { useBotForWorkspace } from './bot-workspace'

export type BotChatSwitchScope = { botName: string; defaultAgent: string }

export const BotChatSwitchScopeContext = createContext<BotChatSwitchScope | null>(null)

export function useBotChatHarnessSwitch(
  ownerWorktreeId: string | null | undefined,
  args: Parameters<typeof useNativeChatHarnessSwitch>[0]
): {
  harnessSwitch: NativeChatHarnessSwitchControl | null
  switchScope: BotChatSwitchScope | null
} {
  const control = useNativeChatHarnessSwitch(args)
  // The chat's own host: another host's bot can share its home id.
  const bot = useBotForWorkspace(ownerWorktreeId ?? null, getRuntimeTargetHostId(args.target))
  // A teammate's chats never change the bot's default, so they neither ask nor note it.
  // Only the bot's own workspace: a view of a teammate's workspace holds their chats.
  const ownersBot =
    bot !== null &&
    !bot.shareViewer &&
    ownerWorktreeId === folderWorkspaceKey(bot.folderWorkspaceId)
  const botName = bot?.name
  const defaultAgent = bot?.agent
  const switchScope = useMemo(
    () =>
      ownersBot && botName !== undefined && defaultAgent !== undefined
        ? { botName, defaultAgent }
        : null,
    [ownersBot, botName, defaultAgent]
  )
  return { harnessSwitch: control, switchScope }
}
