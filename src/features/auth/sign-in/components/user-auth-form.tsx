import { useState } from 'react'
import { z } from 'zod'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useNavigate } from '@tanstack/react-router'
import { useTranslation } from '@/i18n'
import { Loader2, LogIn } from 'lucide-react'
import { toast } from 'sonner'
import { login } from '@/api/auth'
import { useAuthStore } from '@/stores/auth-store'
import { getApiErrorMessage } from '@/lib/api-error'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { PasswordInput } from '@/components/password-input'

function buildSignInSchema(t: (key: string) => string) {
  return z.object({
    account: z.string().min(1, t('signIn.accountEmpty')),
    password: z.string().min(1, t('signIn.passwordEmpty')),
  })
}

type SignInFormValues = z.infer<ReturnType<typeof buildSignInSchema>>

interface UserAuthFormProps extends React.HTMLAttributes<HTMLFormElement> {
  redirectTo?: string
}

export function UserAuthForm({
  className,
  redirectTo,
  ...props
}: UserAuthFormProps) {
  const { t } = useTranslation('auth')
  const [isLoading, setIsLoading] = useState(false)
  const navigate = useNavigate()
  const { auth } = useAuthStore()

  const formSchema = buildSignInSchema(t)

  const form = useForm<SignInFormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      account: '',
      password: '',
    },
  })

  async function onSubmit(data: SignInFormValues) {
    setIsLoading(true)
    try {
      const session = await login(data.account, data.password)
      auth.setUser(session.user)
      auth.setSession(
        session.accessToken,
        session.expiresAt,
        session.refreshToken
      )

      // Redirect to the stored location or default to dashboard
      const targetPath = redirectTo || '/'
      navigate({ to: targetPath, replace: true })

      toast.success(t('signIn.toast.success', { name: session.user.username }))
    } catch (error) {
      toast.error(getApiErrorMessage(error, t('signIn.toast.error')))
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <Form {...form}>
      <form
        onSubmit={form.handleSubmit(onSubmit)}
        className={cn('grid gap-3', className)}
        {...props}
      >
        <FormField
          control={form.control}
          name='account'
          render={({ field }) => (
            <FormItem>
              <FormLabel>{t('signIn.accountLabel')}</FormLabel>
              <FormControl>
                <Input
                  placeholder={t('signIn.accountPlaceholder')}
                  {...field}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name='password'
          render={({ field }) => (
            <FormItem>
              <FormLabel>{t('signIn.passwordLabel')}</FormLabel>
              <FormControl>
                <PasswordInput
                  placeholder={t('signIn.passwordPlaceholder')}
                  {...field}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <Button className='mt-2' disabled={isLoading}>
          {isLoading ? <Loader2 className='animate-spin' /> : <LogIn />}
          {t('signIn.submit')}
        </Button>
      </form>
    </Form>
  )
}
