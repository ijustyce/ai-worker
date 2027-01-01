import { useEffect } from 'react'
import { z } from 'zod'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from '@/i18n'
import { toast } from 'sonner'
import { createAgentTask, updateAgentTask } from '@/api/agent'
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
import { SelectDropdown } from '@/components/select-dropdown'
import { getStatuses, type TranslateFn } from '../data/data'
import { type Task } from '../data/schema'
import { tasksQueryKey, useTasks } from './tasks-provider'

type TaskMutateDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  currentRow?: Task
}

const buildFormSchema = (t: TranslateFn) =>
  z.object({
    title: z.string().min(1, t('dialog.validation.titleRequired')),
    status: z.string().min(1, t('dialog.validation.statusRequired')),
    priority: z.string().min(1, t('dialog.validation.priorityRequired')),
  })

export function TasksMutateDialog({
  open,
  onOpenChange,
  currentRow,
}: TaskMutateDialogProps) {
  const { t } = useTranslation('projects')
  const isUpdate = !!currentRow
  const queryClient = useQueryClient()
  const { projects } = useTasks()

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
          title: currentRow.title,
          status: currentRow.status,
          priority: String(currentRow.projectId),
        }
      : {
          title: '',
          status: 'to do',
          priority: projects[0]?.value ?? '',
        },
  })

  // 项目列表是异步加载的：新建表单的默认值先为空，项目数据到达后再回填默认项目。
  useEffect(() => {
    if (!currentRow) form.setValue('priority', projects[0]?.value ?? '')
  }, [projects, currentRow, form])

  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: [...tasksQueryKey, 'list'] })

  const createMutation = useMutation({
    mutationFn: (input: Parameters<typeof createAgentTask>[0]) =>
      createAgentTask(input),
    onSuccess: () => {
      onOpenChange(false)
      form.reset()
      invalidate()
      toast.success(t('toast.created'))
    },
    onError: () => toast.error(t('toast.createFailed')),
  })

  const updateMutation = useMutation({
    mutationFn: (payload: Parameters<typeof updateAgentTask>[1]) =>
      updateAgentTask(currentRow!.id, payload),
    onSuccess: () => {
      onOpenChange(false)
      form.reset()
      invalidate()
      toast.success(t('toast.updated'))
    },
    onError: () => toast.error(t('toast.updateFailed')),
  })

  const onSubmit = (data: TaskForm) => {
    // 所属项目下拉的 value 为 agent 项目 ID（字符串形式）。
    const projectId = Number(data.priority)
    const payload = {
      title: data.title,
      status: data.status,
      projectId,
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
                    <FormLabel>{t('dialog.project')}</FormLabel>
                    <SelectDropdown
                      isControlled
                      defaultValue={field.value}
                      onValueChange={field.onChange}
                      items={projects.map(({ label, value }) => ({
                        label,
                        value,
                      }))}
                    />
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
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