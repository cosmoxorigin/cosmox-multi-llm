import type { ReactNode } from 'react'

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string
  description?: string
  actions?: ReactNode
}) {
  return (
    <div className="page-heading flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3.5 mb-4 sm:pb-4 sm:mb-5 border-b border-indigo-500/10">
      <div className="min-w-0">
        <h1 className="text-lg sm:text-xl font-bold tracking-tight text-slate-800 leading-tight">
          {title}
        </h1>
        {description && (
          <p className="text-xs text-slate-500 mt-0.5 leading-relaxed max-w-2xl">{description}</p>
        )}
      </div>
      {actions && (
        <div className="w-full lg:w-auto flex items-center flex-wrap gap-2 shrink-0">
          {actions}
        </div>
      )}
    </div>
  )
}
