import { Link } from 'react-router-dom'
import { getPlatformMeta } from '@/lib/platforms'

export interface ChatModel {
  id: number
  modelId: string
  displayName: string
  platform: string
  enabled: boolean
  fallbackEnabled: boolean
  verified?: boolean
  keyCount: number
  supportsTools?: boolean
  supportsVision?: boolean
  supportsReasoning?: boolean
}

interface Props {
  keyControl?: React.ReactNode
  value: string
  onChange: (value: string) => void
  availableModels: ChatModel[]
  providers: string[]
  loading: boolean
}

export function ModelSelector({ value, onChange, availableModels, providers, loading, keyControl }: Props) {
  const [provider, model = 'auto'] = value.split('::')
  const models = availableModels.filter(m => m.platform === provider).sort((a,b)=>Number(!!b.verified)-Number(!!a.verified))
  const missing = provider !== 'auto' && (!models.length ||
    (model !== 'auto' && !models.some(m => m.modelId === model)))

  return <div className={keyControl?"route-picker with-key":"route-picker"}>
    <label><span className="sr-only">Provider</span>
      <select aria-label="Provider" value={provider} disabled={loading} onChange={e => {
        const next = e.target.value
        onChange(next === 'auto' ? 'auto' : next + '::auto')
      }}>
        <option value="auto">All providers</option>
        {provider !== 'auto' && !providers.includes(provider) && <option disabled value={provider}>Unavailable</option>}
        {providers.map(p => <option key={p} value={p}>
          {getPlatformMeta(p).label}
        </option>)}
      </select>
    </label>
    <label><span className="sr-only">Model {provider !== 'auto' && <span>({models.length})</span>}</span>
      <select aria-label="Model" value={model} disabled={loading || provider === 'auto' || !models.length}
        onChange={e => onChange(provider + '::' + e.target.value)}>
        <option value="auto">{provider === 'auto' ? 'Auto routing' : models.length ? 'Auto routing' : 'No enabled models'}</option>
        {missing && model !== 'auto' && <option value={model} disabled>Unavailable</option>}
        {models.map(m => <option key={m.modelId} title={m.modelId} value={m.modelId}>{m.verified ? '✓ ' : ''}{m.displayName}{m.supportsVision ? ' · Vision' : ''}{m.supportsReasoning ? ' · Reasoning' : ''}</option>)}
      </select>
    </label>
    {keyControl}
    {!loading && missing && <small role="alert">Selection unavailable. Check <Link to="/keys">API keys</Link> and <Link to="/fallback">model routing</Link>.</small>}
  </div>
}
