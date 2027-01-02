import { useEffect, useState } from 'react'
import { z } from 'zod'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from '@/i18n'
import { toast } from 'sonner'
import {
  createAgentTask,
  splitTitleDescription,
  updateAgentTask,
} from '@/api/agent'
import {
  type AttachmentDTO,
  deleteAttachment,
  listAttachments,
  uploadAttachment,
} from '@/api/attachments'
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
import { Switch } from '@/components/ui/switch'
import { SelectDropdown } from '@/components/select-dropdown'
import { AttachmentUpload } from '@/features/attachments/components/attachment-upload'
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
    newSession: z.boolean(),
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

  // 待上传的附件文件；任务保存成功后逐个上传，以任务 ID 作为 refId 关联。
  const [attachmentFiles, setAttachmentFiles] = useState<File[]>([])
  // 编辑弹窗打开时查询该任务已关联的附件（与 workspace-current 相同的
  // react-query 模式，避免在 effect 内直接 setState）。
  const { data: existingAttachments = [] } = useQuery({
    queryKey: ['attachments', 'ref', currentRow?.id],
    queryFn: async () =>
      (await listAttachments({ refId: currentRow!.id })).data,
    enabled: open && !!currentRow,
  })

  // 移除已上传的附件：调用后端软删除接口并刷新附件查询。
  const removeExistingAttachment = (attachment: AttachmentDTO) => {
    deleteAttachment(attachment.id).then(() => {
      queryClient.invalidateQueries({
        queryKey: ['attachments', 'ref', currentRow?.id],
      })
    })
  }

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
          priority: String(currentRow.projectId),
          newSession: currentRow.newSession,
        }
      : {
          title: '',
          status: 'to do',
          priority: projects[0]?.value ?? '',
          newSession: false,
        },
  })

  // 项目列表是异步加载的：新建表单的默认值先为空，项目数据到达后再回填默认项目。
  useEffect(() => {
    if (!currentRow) form.setValue('priority', projects[0]?.value ?? '')
  }, [projects, currentRow, form])

  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: [...tasksQueryKey, 'list'] })

  const resetAttachments = () => setAttachmentFiles([])

  // 任务保存成功后，把所选附件逐个上传，refId 关联任务 ID。
  const uploadAttachmentsFor = async (taskId: number) => {
    for (const file of attachmentFiles) {
      await uploadAttachment(file, taskId)
    }
  }

  const createMutation = useMutation({
    mutationFn: async (input: Parameters<typeof createAgentTask>[0]) => {
      const task = await createAgentTask(input)
      await uploadAttachmentsFor(task.id)
      return task
    },
    onSuccess: () => {
      onOpenChange(false)
      form.reset()
      resetAttachments()
      invalidate()
      toast.success(t('toast.created'))
    },
    onError: () => toast.error(t('toast.createFailed')),
  })

  const updateMutation = useMutation({
    mutationFn: async (payload: Parameters<typeof updateAgentTask>[1]) => {
      const task = await updateAgentTask(currentRow!.id, payload)
      await uploadAttachmentsFor(task.id)
      return task
    },
    onSuccess: () => {
      onOpenChange(false)
      form.reset()
      resetAttachments()
      invalidate()
      toast.success(t('toast.updated'))
    },
    onError: () => toast.error(t('toast.updateFailed')),
  })

  const onSubmit = (data: TaskForm) => {
    // 所属项目下拉的 value 为 agent 项目 ID（字符串形式）。
    const projectId = Number(data.priority)
    // 单行输入时标题与描述相同，多行输入时首行为标题、其余为描述。
    const { title, description } = splitTitleDescription(data.title)
    const payload = {
      title,
      description,
      status: data.status,
      projectId,
      newSession: data.newSession,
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
        resetAttachments()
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
            <div className='space-y-2'>
              <p className='text-sm font-medium'>{t('dialog.attachments')}</p>
              <AttachmentUpload
                pendingFiles={attachmentFiles}
                onPendingFilesChange={setAttachmentFiles}
                existing={existingAttachments}
                onRemoveExisting={removeExistingAttachment}
              />
            </div>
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
            <FormField
              control={form.control}
              name='newSession'
              render={({ field }) => (
                <FormItem className='flex flex-row items-center justify-between rounded-lg border p-3'>
                  <FormLabel>{t('dialog.newSession')}</FormLabel>
                  <FormControl>
                    <Switch
                      checked={field.value}
                      onCheckedChange={field.onChange}
                    />
                  </FormControl>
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