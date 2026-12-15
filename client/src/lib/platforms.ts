import type { LucideIcon } from 'lucide-react'
import {
  Sparkles,
  Zap,
  Activity,
  Cpu,
  Globe,
  Terminal,
  Cloud,
  Server,
  Database,
  Palette,
} from 'lucide-react'
import type { Platform } from '../../../shared/types'

export interface PlatformMeta {
  value: Platform
  label: string
  docsUrl?: string
  hex: string
  bg: string
  border: string
  text: string
  dot: string
  gradient: string
  icon: LucideIcon
}

export const PLATFORMS: PlatformMeta[] = [
  {
    value: 'google',
    label: 'Google AI Studio',
    docsUrl: 'https://aistudio.google.com/app/apikey',
    hex: '#4285F4',
    bg: 'bg-blue-50/70',
    border: 'border-blue-500/15',
    text: 'text-blue-700',
    dot: 'bg-blue-500',
    gradient: 'from-blue-500 via-red-500 to-emerald-500',
    icon: Sparkles,
  },
  {
    value: 'groq',
    label: 'Groq',
    docsUrl: 'https://console.groq.com/keys',
    hex: '#F55036',
    bg: 'bg-orange-50/70',
    border: 'border-orange-500/15',
    text: 'text-orange-700',
    dot: 'bg-orange-500',
    gradient: 'from-orange-600 to-amber-500',
    icon: Zap,
  },
  {
    value: 'cerebras',
    label: 'Cerebras',
    docsUrl: 'https://cloud.cerebras.ai/',
    hex: '#8B5CF6',
    bg: 'bg-purple-50/70',
    border: 'border-purple-500/15',
    text: 'text-purple-700',
    dot: 'bg-purple-500',
    gradient: 'from-purple-600 to-indigo-500',
    icon: Activity,
  },
  {
    value: 'sambanova',
    label: 'SambaNova',
    docsUrl: 'https://cloud.sambanova.ai/',
    hex: '#14B8A6',
    bg: 'bg-teal-50/70',
    border: 'border-teal-500/15',
    text: 'text-teal-700',
    dot: 'bg-teal-500',
    gradient: 'from-teal-500 to-indigo-500',
    icon: Cpu,
  },
  {
    value: 'nvidia',
    label: 'NVIDIA NIM',
    docsUrl: 'https://build.nvidia.com/',
    hex: '#76B900',
    bg: 'bg-emerald-50/70',
    border: 'border-emerald-500/15',
    text: 'text-emerald-700',
    dot: 'bg-emerald-500',
    gradient: 'from-green-600 to-emerald-500',
    icon: Cpu,
  },
  {
    value: 'mistral',
    label: 'Mistral',
    docsUrl: 'https://console.mistral.ai/api-keys/',
    hex: '#F43F5E',
    bg: 'bg-rose-50/70',
    border: 'border-rose-500/15',
    text: 'text-rose-700',
    dot: 'bg-rose-500',
    gradient: 'from-orange-500 via-rose-500 to-red-500',
    icon: Cpu,
  },
  {
    value: 'openrouter',
    label: 'OpenRouter',
    docsUrl: 'https://openrouter.ai/keys',
    hex: '#6366F1',
    bg: 'bg-indigo-50/70',
    border: 'border-indigo-500/15',
    text: 'text-indigo-700',
    dot: 'bg-indigo-500',
    gradient: 'from-indigo-500 to-purple-600',
    icon: Globe,
  },
  {
    value: 'github',
    label: 'GitHub Models',
    docsUrl: 'https://github.com/settings/tokens',
    hex: '#1E293B',
    bg: 'bg-slate-900/5',
    border: 'border-slate-800/15',
    text: 'text-slate-900',
    dot: 'bg-slate-900',
    gradient: 'from-slate-950 via-slate-800 to-slate-700',
    icon: Terminal,
  },
  {
    value: 'cohere',
    label: 'Cohere',
    docsUrl: 'https://dashboard.cohere.com/api-keys',
    hex: '#D946EF',
    bg: 'bg-fuchsia-50/70',
    border: 'border-fuchsia-500/15',
    text: 'text-fuchsia-700',
    dot: 'bg-fuchsia-500',
    gradient: 'from-emerald-500 via-teal-500 to-cyan-500',
    icon: Cpu,
  },
  {
    value: 'cloudflare',
    label: 'Cloudflare Workers AI',
    docsUrl: 'https://dash.cloudflare.com/',
    hex: '#F38020',
    bg: 'bg-orange-50/70',
    border: 'border-orange-500/15',
    text: 'text-orange-700',
    dot: 'bg-orange-500',
    gradient: 'from-orange-500 to-yellow-500',
    icon: Cloud,
  },
  {
    value: 'zhipu',
    label: 'Zhipu AI (Z.ai)',
    docsUrl: 'https://open.bigmodel.cn/',
    hex: '#06B6D4',
    bg: 'bg-cyan-50/70',
    border: 'border-cyan-500/15',
    text: 'text-cyan-700',
    dot: 'bg-cyan-500',
    gradient: 'from-cyan-500 to-blue-600',
    icon: Cpu,
  },
  {
    value: 'ollama',
    label: 'Ollama Cloud',
    docsUrl: 'https://ollama.com/',
    hex: '#334155',
    bg: 'bg-slate-100/70',
    border: 'border-slate-300/60',
    text: 'text-slate-800',
    dot: 'bg-slate-700',
    gradient: 'from-slate-700 to-slate-900',
    icon: Server,
  },
  {
    value: 'kilo',
    docsUrl: 'https://kilo.ai/docs/gateway',
    label: 'Kilo Gateway',
    hex: '#7C3AED',
    bg: 'bg-violet-50/70',
    border: 'border-violet-500/15',
    text: 'text-violet-700',
    dot: 'bg-violet-500',
    gradient: 'from-violet-600 to-purple-600',
    icon: Database,
  },
  {
    value: 'pollinations',
    docsUrl: 'https://enter.pollinations.ai/',
    label: 'Pollinations',
    hex: '#A800F7',
    bg: 'bg-fuchsia-50/70',
    border: 'border-fuchsia-500/15',
    text: 'text-fuchsia-700',
    dot: 'bg-fuchsia-500',
    gradient: 'from-fuchsia-500 to-pink-500',
    icon: Palette,
  },
  {
    value: 'llm7',
    docsUrl: 'https://llm7.io/',
    label: 'LLM7',
    hex: '#0EA5E9',
    bg: 'bg-sky-50/70',
    border: 'border-sky-500/15',
    text: 'text-sky-700',
    dot: 'bg-sky-500',
    gradient: 'from-sky-500 to-indigo-500',
    icon: Cpu,
  },
  {
    value: 'huggingface',
    label: 'HuggingFace Router',
    docsUrl: 'https://huggingface.co/settings/tokens',
    hex: '#F59E0B',
    bg: 'bg-amber-50/70',
    border: 'border-amber-500/15',
    text: 'text-amber-700',
    dot: 'bg-amber-500',
    gradient: 'from-amber-500 to-orange-500',
    icon: Cpu,
  },
  {
    value: 'ovh',
    label: 'OVHcloud AI',
    docsUrl: 'https://www.ovhcloud.com/en/public-cloud/ai-endpoints/',
    hex: '#0018A8',
    bg: 'bg-blue-50/70',
    border: 'border-blue-700/15',
    text: 'text-blue-800',
    dot: 'bg-blue-700',
    gradient: 'from-blue-700 to-indigo-600',
    icon: Cloud,
  },
]

const FALLBACK_META: PlatformMeta = {
  value: 'openrouter',
  label: 'Provider',
  hex: '#6366F1',
  bg: 'bg-indigo-50/70',
  border: 'border-indigo-500/15',
  text: 'text-indigo-700',
  dot: 'bg-indigo-500',
  gradient: 'from-indigo-500 to-purple-600',
  icon: Cpu,
}

const PLATFORM_MAP = new Map<string, PlatformMeta>(
  PLATFORMS.map((p) => [p.value, p])
)

export function getPlatformMeta(platform: string): PlatformMeta {
  return PLATFORM_MAP.get(platform.toLowerCase()) ?? ({
    local: { value: 'ovh', label: 'Local Endpoint', hex: '#10B981', bg: 'bg-emerald-50/70', border: 'border-emerald-500/20', text: 'text-emerald-700', dot: 'bg-emerald-500', gradient: 'from-emerald-500 to-teal-500', icon: Server },
    custom: { value: 'ovh', label: 'Custom Endpoint', hex: '#6366F1', bg: 'bg-indigo-50/70', border: 'border-indigo-500/15', text: 'text-indigo-700', dot: 'bg-indigo-500', gradient: 'from-indigo-500 to-purple-500', icon: Globe },
    cache: { value: 'ovh', label: 'Response Cache', hex: '#0EA5E9', bg: 'bg-sky-50/70', border: 'border-sky-500/20', text: 'text-sky-700', dot: 'bg-sky-500', gradient: 'from-sky-500 to-cyan-500', icon: Database },
  } as Record<string, PlatformMeta>)[platform.toLowerCase()] ?? FALLBACK_META
}

export function getGatewayBaseUrl(): string {
  const serverPort = typeof __SERVER_PORT__ !== 'undefined' ? __SERVER_PORT__ : '3001'
  if (typeof window === 'undefined') {
    return `http://localhost:${serverPort}/v1`
  }
  return import.meta.env.DEV
    ? `http://${window.location.hostname}:${serverPort}/v1`
    : `${window.location.origin}/v1`
}
