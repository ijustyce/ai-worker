import { z } from 'zod'

// 项目页面的任务与后端 agent/task.Task 对应，独立于待办页面。
export const taskSchema = z.object({
  id: z.number(),
  // 与下拉选项 value 的形态保持一致：0 表示系统预留项目，null 归一为 0。
  projectId: z.number().nullish().default(0),
  title: z.string(),
  status: z.string(),
})

export type Task = z.infer<typeof taskSchema>