import { createContext, useContext } from 'react'
import type { ChatMessage, ChatThread } from './chat-utils'

export interface ChatHistoryContextType {
  threads: ChatThread[]
  activeThreadId: string | null
  activeThread: ChatThread | null
  sidebarCollapsed: boolean
  toggleSidebar: () => void
  selectThread: (id: string) => void
  newChat: () => void
  deleteThread: (id: string) => void
  createThread: (
    title: string,
    messages: ChatMessage[],
    systemPrompt: string,
    temperature: number,
    maxTokens: number,
    topP: number
  ) => string
  updateThread: (
    id: string,
    messages: ChatMessage[],
    systemPrompt: string,
    temperature: number,
    maxTokens: number,
    topP: number
  ) => void
}

export const ChatHistoryContext = createContext<ChatHistoryContextType | undefined>(undefined)

export function useChatHistory() {
  const context = useContext(ChatHistoryContext)
  if (!context) {
    throw new Error('useChatHistory must be used within a ChatHistoryProvider')
  }
  return context
}
