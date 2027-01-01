import { CheckIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'

export type TaskTagOption = {
  label: string
  value: string
  className?: string
}

// isReservedId 系统预留项目 id < 100。
export const isReservedId = (id: number) => id < 100

type TaskTagSelectProps = {
  value: string
  options: TaskTagOption[]
  onChange: (value: string) => void
  ariaLabel: string
}

const tagClassName =
  'inline-flex max-w-full items-center whitespace-nowrap rounded-md border px-2 py-0.5 text-xs leading-4 font-medium'

export function TaskTagSelect({
  value,
  options,
  onChange,
  ariaLabel,
}: TaskTagSelectProps) {
  const selected = options.find((option) => option.value === value)

  if (!selected) {
    return null
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type='button'
          aria-label={`${ariaLabel}: ${selected.label}`}
          className={cn(
            tagClassName,
            'cursor-pointer transition-[filter,box-shadow] hover:brightness-95 focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none data-[state=open]:ring-2 data-[state=open]:ring-ring/50',
            selected.className
          )}
        >
          <span className='truncate'>{selected.label}</span>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align='start' className='w-auto min-w-40 p-1.5'>
        {options.map((option) => {
          const isSelected = option.value === value

          return (
            <DropdownMenuItem
              key={option.value}
              onSelect={() => onChange(option.value)}
              className='flex cursor-pointer items-center justify-between gap-3 py-1.5'
            >
              <span className={cn(tagClassName, option.className)}>
                {option.label}
              </span>
              {isSelected && (
                <CheckIcon className='size-3.5 text-muted-foreground' />
              )}
            </DropdownMenuItem>
          )
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
