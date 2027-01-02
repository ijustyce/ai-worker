import { z } from 'zod'

// 后端返回 JSON，日期字段为 ISO 字符串，这里转换为 Date 供表格/表单使用。
export const taskSchema = z.object({
  id: z.number(),
  title: z.string(),
  description: z.string().default(''),
  status: z.string(),
  priority: z.string(),
  dueDate: z
    .union([z.string(), z.date()])
    .nullable()
    .transform((value) => (value ? new Date(value) : null)),
})

export type Task = z.infer<typeof taskSchema>