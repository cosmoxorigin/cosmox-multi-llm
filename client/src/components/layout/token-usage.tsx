import { FreeTokens } from '@/components/layout/free-tokens'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { ArrowUpRight } from 'lucide-react'
import { apiFetch } from '@/lib/api'

const format = new Intl.NumberFormat('en-US')

export function TokenUsage({ onNavigate }: { onNavigate?: () => void }) {
  const { data, isError } = useQuery<{ input: number; output: number; total: number }>({
    queryKey: ['token-usage'],
    queryFn: () => apiFetch('/api/analytics/tokens'),
    refetchInterval: 30000,
    staleTime: 10000,
  })
  return (
    <><FreeTokens compact onNavigate={onNavigate}/>
    <Link to="/analytics" onClick={onNavigate} className="token-usage"
      title="Successful requests in saved logs. Streaming usage is estimated. Clearing logs changes this total.">
      <div>Total tokens used <ArrowUpRight size={15} aria-hidden /></div>
      <strong>{data ? format.format(data.total) : isError ? 'Unavailable' : '…'}</strong>
      {data && <div className="token-pair">
        <div>Input <b>{format.format(data.input)}</b></div>
        <div>Output <b>{format.format(data.output)}</b></div>
      </div>}
    </Link></>
  )
}
