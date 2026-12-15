import Studio from '@/pages/Studio'
import { useEffect } from 'react'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ChatHistoryProvider } from '@/context/ChatHistoryContext'
import { PageLayout } from '@/components/layout/page-layout'
import Documentation from '@/pages/Documentation'
import KeysPage from '@/pages/KeysPage'
import PlaygroundPage from '@/pages/PlaygroundPage'
import FallbackPage from '@/pages/FallbackPage'
import AnalyticsPage from '@/pages/AnalyticsPage'
import LogsPage from '@/pages/LogsPage'

const queryClient = new QueryClient()

function App() {
  // Ensure we enforce the premium light-sky mode across document styles
  useEffect(() => {
    document.documentElement.classList.remove('dark')
    localStorage.setItem('theme', 'light')
  }, [])

  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter basename={import.meta.env.BASE_URL}>
        <ChatHistoryProvider>
          <PageLayout>
            <Routes>
              <Route path="/" element={<Navigate to="/playground" replace />} />
              <Route path="/playground" element={<PlaygroundPage />} />
              <Route path="/studio" element={<Studio />} />
              <Route path="/docs" element={<Documentation />} />
              <Route path="/keys" element={<KeysPage />} />
              <Route path="/fallback" element={<FallbackPage />} />
              <Route path="/analytics" element={<AnalyticsPage />} />
              <Route path="/logs" element={<LogsPage />} />
              <Route path="/test" element={<Navigate to="/playground" replace />} />
              <Route path="/health" element={<Navigate to="/keys" replace />} />
            </Routes>
          </PageLayout>
        </ChatHistoryProvider>
      </BrowserRouter>
    </QueryClientProvider>
  )
}

export default App

