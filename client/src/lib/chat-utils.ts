export type ChatMessageContent =
  | string
  | Array<{ type: 'text'; text: string } | { type: 'image_url'; image_url: { url: string } }>

export interface ChatMessage {
  role: 'user' | 'assistant' | 'system'
  content: ChatMessageContent
  meta?: {
    platform?: string
    model?: string
    latency?: number
    fallbackAttempts?: number
    requestId?: string
    cached?: boolean
    finishReason?: string
    isError?: boolean
  }
}

export interface ChatThread {
  id: string
  title: string
  messages: ChatMessage[]
  systemPrompt: string
  temperature: number
  maxTokens: number
  topP: number
  createdAt: number
}

export function groupThreadsByDate(threads: ChatThread[]): Record<string, ChatThread[]> {
  const groups: Record<string, ChatThread[]> = {
    Today: [],
    Yesterday: [],
    'Previous 7 Days': [],
    'Previous 30 Days': [],
    Older: [],
  }

  const todayStart = new Date()
  todayStart.setHours(0, 0, 0, 0)
  const todayMs = todayStart.getTime()

  const yesterdayMs = todayMs - 24 * 60 * 60 * 1000
  const sevenDaysMs = todayMs - 7 * 24 * 60 * 60 * 1000
  const thirtyDaysMs = todayMs - 30 * 24 * 60 * 60 * 1000

  for (const thread of threads) {
    const time = thread.createdAt || 0
    if (time >= todayMs) {
      groups.Today.push(thread)
    } else if (time >= yesterdayMs) {
      groups.Yesterday.push(thread)
    } else if (time >= sevenDaysMs) {
      groups['Previous 7 Days'].push(thread)
    } else if (time >= thirtyDaysMs) {
      groups['Previous 30 Days'].push(thread)
    } else {
      groups.Older.push(thread)
    }
  }

  return groups
}
