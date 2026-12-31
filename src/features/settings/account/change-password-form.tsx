import { useState } from 'react'
import { z } from 'zod'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useTranslation } from '@/i18n'
import { Loader2, KeyRound } from 'lucide-react'
import { toast } from 'sonner'
import { changePassword } from '@/api/auth'
import { useAuthStore } from '@/stores/auth-store'
import { getApiErrorMessage } from '@/lib/api-error'
import { Button } from '@/components/ui/button'
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import { PasswordInput } from '@/components/password-input'

function buildChangePasswordSchema(t: (key: string) => string) {
  return z
    .object({
      oldPassword: z
        .string()
        .min(1, t('account.changePassword.oldPasswordEmpty')),
      newPassword: z
        .string()
        .min(1, t('account.changePassword.newPasswordEmpty'))
        .min(8, t('account.changePassword.newPasswordTooShort')),
      confirmPassword: z
        .string()
        .min(1, t('account.changePassword.confirmPasswordEmpty')),
    })
    .refine((data) => data.newPassword === data.confirmPassword, {
      message: t('account.changePassword.passwordMismatch'),
      path: ['confirmPassword'],
    })
}

type ChangePasswordFormValues = z.infer<
  ReturnType<typeof buildChangePasswordSchema>
>

export function ChangePasswordForm() {
  const { t } = useTranslation('settings')
  const { auth } = useAuthStore()
  const [isLoading, setIsLoading] = useState(false)

  const formSchema = buildChangePasswordSchema(t)

  const form = useForm<ChangePasswordFormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      oldPassword: '',
      newPassword: '',
      confirmPassword: '',
    },
  })

  async function onSubmit(data: ChangePasswordFormValues) {
    setIsLoading(true)
    try {
      const session = await changePassword(data.oldPassword, data.newPassword)
      // 密码修改后旧令牌立即失效，换发新令牌保持当前登录状态。
      auth.setSession(
        session.accessToken,
        session.expiresAt,
        session.refreshToken
      )
      form.reset()
      toast.success(t('account.changePassword.toast.success'))
    } catch (error) {
      toast.error(
        getApiErrorMessage(error, t('account.changePassword.toast.error'))
      )
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <Form {...form}>
      <form
        onSubmit={form.handleSubmit(onSubmit)}
        className='space-y-8'
        aria-label={t('account.changePassword.title')}
      >
        <FormField
          control={form.control}
          name='oldPassword'
          render={({ field }) => (
            <FormItem>
              <FormLabel>
                {t('account.changePassword.oldPasswordLabel')}
              </FormLabel>
              <FormControl>
                <PasswordInput
                  placeholder={t(
                    'account.changePassword.oldPasswordPlaceholder'
                  )}
                  {...field}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name='newPassword'
          render={({ field }) => (
            <FormItem>
              <FormLabel>
                {t('account.changePassword.newPasswordLabel')}
              </FormLabel>
              <FormControl>
                <PasswordInput
                  placeholder={t(
                    'account.changePassword.newPasswordPlaceholder'
                  )}
                  {...field}
                />
              </FormControl>
              <FormDescription>
                {t('account.changePassword.newPasswordDesc')}
              </FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name='confirmPassword'
          render={({ field }) => (
            <FormItem>
              <FormLabel>
                {t('account.changePassword.confirmPasswordLabel')}
              </FormLabel>
              <FormControl>
                <PasswordInput
                  placeholder={t(
                    'account.changePassword.confirmPasswordPlaceholder'
                  )}
                  {...field}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <Button type='submit' disabled={isLoading}>
          {isLoading ? <Loader2 className='animate-spin' /> : <KeyRound />}
          {t('account.changePassword.submit')}
        </Button>
      </form>
    </Form>
  )
}
