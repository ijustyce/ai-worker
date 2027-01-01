import * as React from 'react'
import {
  ChevronDownIcon,
  ChevronUpIcon,
  Cross2Icon,
  PlusCircledIcon,
} from '@radix-ui/react-icons'
import { type Column } from '@tanstack/react-table'
import { useTranslation } from '@/i18n'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from '@/components/ui/command'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import { Separator } from '@/components/ui/separator'

type DataTableFacetedFilterProps<TData, TValue> = {
  column?: Column<TData, TValue>
  title?: string
  options: {
    label: string
    value: string
    icon?: React.ComponentType<{ className?: string }>
    description?: string
  }[]
  /** 选项列表底部的「新建」入口；提供时在分割线下方渲染。 */
  createLabel?: string
  onCreate?: () => void
  /** 从此下标开始的选项支持上移/下移排序。 */
  reorderFrom?: number
  /** 排序回调：from 与 to 交换（移动位置）。 */
  onReorder?: (from: number, to: number) => void
  /** 删除回调（悬停显示删除按钮）：参数为该选项下标。 */
  onDelete?: (index: number) => void
}

export function DataTableFacetedFilter<TData, TValue>({
  column,
  title,
  options,
  createLabel,
  onCreate,
  reorderFrom,
  onReorder,
  onDelete,
}: DataTableFacetedFilterProps<TData, TValue>) {
  const { t } = useTranslation()
  const selectedValues = new Set(column?.getFilterValue() as string[])

  const isReorderable = (index: number) =>
    reorderFrom !== undefined && onReorder !== undefined && index >= reorderFrom

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant='outline' size='sm' className='h-8 border-dashed'>
          <PlusCircledIcon className='size-4' />
          {title}
          {selectedValues?.size > 0 && (
            <>
              <Separator orientation='vertical' className='mx-2 h-4' />
              <Badge
                variant='secondary'
                className='rounded-sm px-1 font-normal lg:hidden'
              >
                {selectedValues.size}
              </Badge>
              <div className='hidden space-x-1 lg:flex'>
                {selectedValues.size > 2 ? (
                  <Badge
                    variant='secondary'
                    className='rounded-sm px-1 font-normal'
                  >
                    {t('common.selectedItems', {
                      count: selectedValues.size,
                    })}
                  </Badge>
                ) : (
                  options
                    .filter((option) => selectedValues.has(option.value))
                    .map((option) => (
                      <Badge
                        variant='secondary'
                        key={option.value}
                        className='rounded-sm px-1 font-normal'
                      >
                        {option.label}
                      </Badge>
                    ))
                )}
              </div>
            </>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent className='w-50 p-0' align='start'>
        <Command>
          <CommandInput placeholder={title} />
          <CommandList>
            <CommandEmpty>{t('table.noResults')}</CommandEmpty>
            <CommandGroup>
              {options.map((option, index) => {
                const isSelected = selectedValues.has(option.value)
                const hasActions = isReorderable(index) || onDelete !== undefined
                return (
                  <CommandItem
                    key={option.value}
                    title={option.description}
                    className={hasActions ? 'group/option' : undefined}
                    onSelect={() => {
                      if (isSelected) {
                        selectedValues.delete(option.value)
                      } else {
                        selectedValues.add(option.value)
                      }
                      const filterValues = Array.from(selectedValues)
                      column?.setFilterValue(
                        filterValues.length ? filterValues : undefined
                      )
                    }}
                  >
                    {option.icon && (
                      <option.icon className='size-4 text-muted-foreground' />
                    )}
                    <span>{option.label}</span>
                    {hasActions && (
                      <span className='ms-auto hidden shrink-0 items-center gap-0.5 text-muted-foreground group-hover/option:flex'>
                        {isReorderable(index) && (
                          <>
                            <button
                              type='button'
                              aria-label={t('common.moveUp')}
                              disabled={index === reorderFrom}
                              onClick={(e) => {
                                e.stopPropagation()
                                onReorder!(index, index - 1)
                              }}
                              onKeyDown={(e) => e.preventDefault()}
                              className='rounded p-0.5 hover:bg-accent hover:text-foreground disabled:pointer-events-none disabled:opacity-30'
                            >
                              <ChevronUpIcon className='size-3.5' />
                            </button>
                            <button
                              type='button'
                              aria-label={t('common.moveDown')}
                              disabled={index === options.length - 1}
                              onClick={(e) => {
                                e.stopPropagation()
                                onReorder!(index, index + 1)
                              }}
                              onKeyDown={(e) => e.preventDefault()}
                              className='rounded p-0.5 hover:bg-accent hover:text-foreground disabled:pointer-events-none disabled:opacity-30'
                            >
                              <ChevronDownIcon className='size-3.5' />
                            </button>
                          </>
                        )}
                        {onDelete && (
                          <button
                            type='button'
                            aria-label={t('common.delete')}
                            onClick={(e) => {
                              e.stopPropagation()
                              onDelete(index)
                            }}
                            onKeyDown={(e) => e.preventDefault()}
                            className='rounded p-0.5 hover:bg-destructive/10 hover:text-destructive'
                          >
                            <Cross2Icon className='size-3.5' />
                          </button>
                        )}
                      </span>
                    )}
                  </CommandItem>
                )
              })}
            </CommandGroup>
            {createLabel && onCreate && (
              <CommandGroup>
                <CommandSeparator />
                <CommandItem onSelect={onCreate} className='text-muted-foreground'>
                  <PlusCircledIcon className='size-4' />
                  <span>{createLabel}</span>
                </CommandItem>
              </CommandGroup>
            )}
            {selectedValues.size > 0 && (
              <>
                <CommandSeparator />
                <CommandGroup>
                  <CommandItem
                    onSelect={() => column?.setFilterValue(undefined)}
                    className='justify-center text-center'
                  >
                    {t('common.clearFilters')}
                  </CommandItem>
                </CommandGroup>
              </>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )
}