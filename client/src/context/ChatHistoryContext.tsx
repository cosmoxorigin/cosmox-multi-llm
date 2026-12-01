import React, { useState } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { ChatHistoryContext } from '@/lib/chat-history-context'
import type { ChatMessage, ChatThread } from '@/lib/chat-utils'

export function ChatHistoryProvider({ children }: { children: React.ReactNode }) {
  const [threads, setThreads] = useState<ChatThread[]>(() => {
    try {
      const stored = localStorage.getItem('cosmox-chat-threads')
      return stored ? (JSON.parse(stored) as ChatThread[]) : []
    } catch {
      return []
    }
  })
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    return localStorage.getItem('cosmox-sidebar-collapsed') === 'true'
  })

  const navigate = useNavigate()
  const location = useLocation()

  const saveThreads = (updatedThreads: ChatThread[]) => {
    setThreads(updatedThreads)
    localStorage.setItem('cosmox-chat-threads', JSON.stringify(updatedThreads))
  }

  const toggleSidebar = () => {
    const next = !sidebarCollapsed
    setSidebarCollapsed(next)
    localStorage.setItem('cosmox-sidebar-collapsed', String(next))
  }

  const activeThread = threads.find((t) => t.id === activeThreadId) || null

  const newChat = () => {
    setActiveThreadId(null)
    if (location.pathname !== '/playground') {
      navigate('/playground')
    }
  }

  const selectThread = (id: string) => {
    setActiveThreadId(id)
    if (location.pathname !== '/playground') {
      navigate('/playground')
    }
  }

  const deleteThread = (id: string) => {
    const updated = threads.filter((t) => t.id !== id)
    saveThreads(updated)
    if (activeThreadId === id) {
      setActiveThreadId(null)
    }
  }

  const createThread = (
    title: string,
    messages: ChatMessage[],
    systemPrompt: string,
    temperature: number,
    maxTokens: number,
    topP: number
  ): string => {
    const newId = Date.now().toString()
    const newThread: ChatThread = {
      id: newId,
      title,
      messages,
      systemPrompt,
      temperature,
      maxTokens,
      topP,
      createdAt: Date.now(),
    }
    saveThreads([newThread, ...threads])
    setActiveThreadId(newId)
    return newId
  }

  const updateThread = (
    id: string,
    messages: ChatMessage[],
    systemPrompt: string,
    temperature: number,
    maxTokens: number,
    topP: number
  ) => {
    const updated = threads.map((t) => {
      if (t.id === id) {
        return {
          ...t,
          messages,
          systemPrompt,
          temperature,
          maxTokens,
          topP,
        }
      }
      return t
    })
    saveThreads(updated)
  }

  return (
    <ChatHistoryContext.Provider
      value={{
        threads,
        activeThreadId,
        activeThread,
        sidebarCollapsed,
        toggleSidebar,
        selectThread,
        newChat,
        deleteThread,
        createThread,
        updateThread,
      }}
    >
      {children}
    </ChatHistoryContext.Provider>
  )
}
