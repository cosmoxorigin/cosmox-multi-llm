import { useEffect, useState } from 'react'

export type ThemeMode = 'light' | 'dark'

const THEME_STORAGE_KEY = 'theme'
const THEME_EVENT = 'cosmox-theme-change'

export function getTheme(): ThemeMode {
  if (typeof window === 'undefined') return 'light'
  return localStorage.getItem(THEME_STORAGE_KEY) === 'dark' ? 'dark' : 'light'
}

export function applyTheme(theme: ThemeMode): void {
  if (typeof document === 'undefined') return
  document.documentElement.classList.toggle('dark', theme === 'dark')
  localStorage.setItem(THEME_STORAGE_KEY, theme)
  window.dispatchEvent(new CustomEvent<ThemeMode>(THEME_EVENT, { detail: theme }))
}

export function toggleTheme(): ThemeMode {
  const next: ThemeMode = getTheme() === 'dark' ? 'light' : 'dark'
  applyTheme(next)
  return next
}

export function useTheme() {
  const [theme, setThemeState] = useState<ThemeMode>(() => getTheme())

  useEffect(() => {
    const onTheme = (e: Event) => {
      const detail = (e as CustomEvent<ThemeMode>).detail
      setThemeState(detail ?? getTheme())
    }
    const onStorage = (e: StorageEvent) => {
      if (e.key === THEME_STORAGE_KEY) {
        const next = getTheme()
        document.documentElement.classList.toggle('dark', next === 'dark')
        setThemeState(next)
      }
    }
    window.addEventListener(THEME_EVENT, onTheme)
    window.addEventListener('storage', onStorage)
    return () => {
      window.removeEventListener(THEME_EVENT, onTheme)
      window.removeEventListener('storage', onStorage)
    }
  }, [])

  return {
    theme,
    setTheme: applyTheme,
    toggle: toggleTheme,
  }
}
