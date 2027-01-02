import { z } from 'zod'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from '@/i18n'
import { toast } from 'sonner'
import { createTask, updateTask } from '@/api/tasks'
import { getCurrentWorkspace } from '@/api/workspaces'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import { Textarea } from '@/components/ui/textarea'
import { DatePicker } from '@/components/date-picker'
import { SelectDropdown } from '@/components/select-dropdown'
import { getStatuses, getPriorities, type TranslateFn } from '../data/data'
import { type Task } from '../data/schema'
import { tasksQueryKey } from './tasks-provider'

type TaskMutateDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  currentRow?: Task
}

const buildFormSchema = (t: TranslateFn) =>
  z.object({
    title: z.string().min(1, t('dialog.validation.titleRequired')),
    status: z.string().min(1, t('dialog.validation.statusRequired')),
    dueDate: z.date(t('dialog.validation.dueDateRequired')),
    priority: z.string().min(1, t('dialog.validation.priorityRequired')),
  })

export function TasksMutateDialog({
  open,
  onOpenChange,
  currentRow,
}: TaskMutateDialogProps) {
  const { t } = useTranslation('tasks')
  const isUpdate = !!currentRow
  const queryClient = useQueryClient()

  // 与 tasks-provider / workspace-switcher 共享 workspace-current 缓存。
  // 未选择工作区时后端会拒绝保存（400），这里直接禁用提交并给出引导。
  const { data: currentWorkspace } = useQuery({
    queryKey: ['workspace-current'],
    queryFn: getCurrentWorkspace,
  })
  const noWorkspace = currentWorkspace === null

  const formSchema = buildFormSchema(t)
  type TaskForm = z.infer<typeof formSchema>

  const form = useForm<TaskForm>({
    resolver: zodResolver(formSchema),
    defaultValues: currentRow
      ? {
          // 回填：有描述时用 title + 换行 + 描述，仅 title 时保持单行。
          title: currentRow.description
            ? `${currentRow.title}\n${currentRow.description}`
            : currentRow.title,
          status: currentRow.status,
          dueDate: currentRow.dueDate ?? undefined,
          priority: currentRow.priority,
        }
      : {
          title: '',
          status: 'to schedule',
          dueDate: undefined,
          priority: 'low',
        },
  })

  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: [...tasksQueryKey, 'list'] })

  const createMutation = useMutation({
    mutationFn: createTask,
    onSuccess: () => {
      onOpenChange(false)
      form.reset()
      invalidate()
      toast.success(t('toast.created'))
    },
    onError: () => toast.error(t('toast.createFailed')),
  })

  const updateMutation = useMutation({
    mutationFn: (payload: Parameters<typeof updateTask>[1]) =>
      updateTask(currentRow!.id, payload),
    onSuccess: () => {
      onOpenChange(false)
      form.reset()
      invalidate()
      toast.success(t('toast.updated'))
    },
    onError: () => toast.error(t('toast.updateFailed')),
  })

  const onSubmit = (data: TaskForm) => {
    // 解析多行文本：第一行为标题，其余为描述
    const lines = data.title.split('\n')
    const title = lines[0]
    const description = lines.slice(1).join('\n')

    const payload = {
      title,
      description,
      status: data.status,
      priority: data.priority,
      dueDate: data.dueDate.toISOString(),
    }
    if (currentRow) {
      updateMutation.mutate(payload)
    } else {
      createMutation.mutate(payload)
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        onOpenChange(v)
        form.reset()
      }}
    >
      <DialogContent
        className='flex max-h-[calc(100dvh-2rem)] flex-col sm:max-w-2xl'
        // Prevent closing when clicking the overlay.
        onInteractOutside={(e) => e.preventDefault()}
      >
        <DialogHeader className='text-start'>
          <DialogTitle>
            {isUpdate ? t('dialog.updateTitle') : t('dialog.createTitle')}
          </DialogTitle>
          <DialogDescription>
            {isUpdate
              ? t('dialog.updateDescription')
              : t('dialog.createDescription')}
          </DialogDescription>
          {noWorkspace && (
            <p className='text-sm text-destructive'>
              {t('dialog.noWorkspace')}
            </p>
          )}
        </DialogHeader>
        <Form {...form}>
          <form
            id='tasks-form'
            onSubmit={form.handleSubmit(onSubmit)}
            className='flex-1 space-y-6 overflow-x-hidden overflow-y-auto'
          >
            <FormField
              control={form.control}
              name='title'
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('dialog.title')}</FormLabel>
                  <FormControl>
                    <Textarea
                      {...field}
                      rows={3}
                      placeholder={t('dialog.titlePlaceholder')}
                      className='shadow-none focus-visible:ring-0'
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <div className='grid grid-cols-[144px_minmax(0,1fr)] gap-x-3 gap-y-4 sm:grid-cols-[180px_minmax(0,1fr)] sm:gap-x-6'>
              <FormField
                control={form.control}
                name='status'
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('dialog.status')}</FormLabel>
                    <SelectDropdown
                      isControlled
                      defaultValue={field.value}
                      onValueChange={field.onChange}
                      placeholder={t('dialog.statusPlaceholder')}
                      items={getStatuses(t).map(({ label, value }) => ({
                        label,
                        value,
                      }))}
                    />
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name='priority'
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('dialog.priority')}</FormLabel>
                    <SelectDropdown
                      isControlled
                      defaultValue={field.value}
                      onValueChange={field.onChange}
                      items={getPriorities(t).map(({ label, value }) => ({
                        label,
                        value,
                      }))}
                    />
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
            <FormField
              control={form.control}
              name='dueDate'
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('dialog.dueDate')}</FormLabel>
                  <DatePicker
                    selected={field.value}
                    onSelect={(date) => {
                      field.onChange(date)
                      if (date) {
                        form.setValue('status', 'scheduled', {
                          shouldDirty: true,
                          shouldValidate: true,
                        })
                      }
                    }}
                    className='w-full'
                  />
                  <FormMessage />
                </FormItem>
              )}
            />
          </form>
        </Form>
        <DialogFooter className='gap-2'>
          <DialogClose asChild>
            <Button variant='outline'>{t('dialog.close')}</Button>
          </DialogClose>
          <Button form='tasks-form' type='submit' disabled={noWorkspace}>
            {t('dialog.save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
