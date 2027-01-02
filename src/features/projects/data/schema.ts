import { z } from 'zod'

// 项目页面的任务与后端 agent/task.Task 对应，独立于待办页面。
export const taskSchema = z.object({
  id: z.number(),
  // 与下拉选项 value 的形态保持一致：0 表示系统预留项目，null 归一为 0。
  projectId: z.number().nullish().default(0),
  title: z.string(),
  // 任务描述：多行输入时为首行外的内容，单行输入时为空。
  description: z.string().default(''),
  status: z.string(),
  // 是否在新会话中执行，默认为 false。
  newSession: z.boolean().default(false),
  // worker 执行统计，仅在任务完成后有值；缺省为 0。
  cost: z.number().default(0),
  takes: z.number().default(0),
  speed: z.number().default(0),
  tokens: z.number().default(0),
  // 列表排序值，由上移/下移接口维护。
  sort: z.number().default(0),
})

export type Task = z.infer<typeof taskSchema>