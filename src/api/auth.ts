import { apiClient } from './client'

/** 系统支持的语言。 */
export type Language = 'zh' | 'en'

/** 系统用户，与后端 user.User 对应。 */
export type User = {
  id: number
  username: string
  displayName: string
  email: string
  role: string
  language: Language
}

/** 登录会话：access 令牌（7 天）、refresh 令牌（30 天）、过期时间（Unix 秒）与用户信息。 */
export type Session = {
  accessToken: string
  expiresAt: number
  refreshToken: string
  refreshTokenExpiresAt: number
  user: User
}

/** 登录设备（user_sessions 表记录）：登录 IP、UA、登录时间等。 */
export type UserDevice = {
  id: number
  ip: string
  userAgent: string
  loginAt: string
  lastSeen: string
  current: boolean
}

type DataResponse<T> = { data: T }

/** 登录，account 为用户名或邮箱，二者均可登录。 */
export async function login(
  account: string,
  password: string
): Promise<Session> {
  const { data } = await apiClient.post<DataResponse<Session>>('/user/login', {
    account,
    password,
  })
  return data.data
}

/** 注册新用户（用户名、邮箱、密码），成功后直接返回登录会话。 */
export async function register(
  username: string,
  email: string,
  password: string
): Promise<Session> {
  const { data } = await apiClient.post<DataResponse<Session>>(
    '/user/register',
    { username, email, password }
  )
  return data.data
}

/** 获取当前登录用户。 */
export async function getMe(): Promise<User> {
  const { data } = await apiClient.get<DataResponse<User>>('/user/me')
  return data.data
}

/** 修改账号名、昵称、邮箱和界面语言，成功后返回新会话。 */
export async function updateAccount(
  account: string,
  displayName: string,
  email: string,
  language: Language
): Promise<Session> {
  const { data } = await apiClient.put<DataResponse<Session>>('/user/account', {
    account,
    displayName,
    email,
    language,
  })
  return data.data
}

/** 修改密码，成功后返回新令牌（旧令牌立即失效）。 */
export async function changePassword(
  oldPassword: string,
  newPassword: string
): Promise<Session> {
  const { data } = await apiClient.put<DataResponse<Session>>(
    '/user/password',
    { oldPassword, newPassword }
  )
  return data.data
}

/** 获取当前用户的登录设备列表。 */
export async function listDevices(): Promise<UserDevice[]> {
  const { data } =
    await apiClient.get<DataResponse<UserDevice[]>>('/user/sessions')
  return data.data
}

/** 踢下线指定登录设备：删除其会话记录，该设备令牌立即失效。 */
export async function revokeDevice(id: number): Promise<void> {
  await apiClient.delete(`/user/sessions/${id}`)
}
