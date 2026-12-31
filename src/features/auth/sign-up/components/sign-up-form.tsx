import { useState } from 'react'
import { z } from 'zod'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useNavigate } from '@tanstack/react-router'
import { useTranslation } from '@/i18n'
import { Loader2, UserPlus } from 'lucide-react'
import { toast } from 'sonner'
import { IconFacebook, IconGithub } from '@/assets/brand-icons'
import { register } from '@/api/auth'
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

function buildSignUpSchema(t: (key: string) => string) {
  return z
    .object({
      username: z
        .string()
        .min(1, t('signUp.usernameEmpty'))
        .min(3, t('signUp.usernameMin')),
      email: z.email({
        error: (iss) => (iss.input === '' ? t('signUp.emailEmpty') : undefined),
      }),
      password: z
        .string()
        .min(1, t('signUp.passwordEmpty'))
        .min(8, t('signUp.passwordTooShort')),
      confirmPassword: z.string().min(1, t('signUp.confirmPasswordEmpty')),
    })
    .refine((data) => data.password === data.confirmPassword, {
      message: t('signUp.passwordMismatch'),
      path: ['confirmPassword'],
    })
}

type SignUpFormValues = z.infer<ReturnType<typeof buildSignUpSchema>>

export function SignUpForm({
  className,
  ...props
}: React.HTMLAttributes<HTMLFormElement>) {
  const { t } = useTranslation('auth')
  const [isLoading, setIsLoading] = useState(false)
  const navigate = useNavigate()
  const { auth } = useAuthStore()

  const formSchema = buildSignUpSchema(t)

  const form = useForm<SignUpFormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      username: '',
      email: '',
      password: '',
      confirmPassword: '',
    },
  })

  async function onSubmit(data: SignUpFormValues) {
    setIsLoading(true)
    try {
      const session = await register(data.username, data.email, data.password)
      // 注册成功后直接登录并进入首页。
      auth.setUser(session.user)
      auth.setSession(
        session.accessToken,
        session.expiresAt,
        session.refreshToken
      )
      navigate({ to: '/', replace: true })
      toast.success(t('signUp.toast.success', { name: session.user.username }))
    } catch (error) {
      toast.error(getApiErrorMessage(error, t('signUp.toast.error')))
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
          name='username'
          render={({ field }) => (
            <FormItem>
              <FormLabel>{t('signUp.usernameLabel')}</FormLabel>
              <FormControl>
                <Input
                  placeholder={t('signUp.usernamePlaceholder')}
                  {...field}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name='email'
          render={({ field }) => (
            <FormItem>
              <FormLabel>{t('signUp.emailLabel')}</FormLabel>
              <FormControl>
                <Input placeholder={t('signUp.emailPlaceholder')} {...field} />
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
              <FormLabel>{t('signUp.passwordLabel')}</FormLabel>
              <FormControl>
                <PasswordInput
                  placeholder={t('signUp.passwordPlaceholder')}
                  {...field}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name='confirmPassword'
          render={({ field }) => (
            <FormItem>
              <FormLabel>{t('signUp.confirmPasswordLabel')}</FormLabel>
              <FormControl>
                <PasswordInput
                  placeholder={t('signUp.passwordPlaceholder')}
                  {...field}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <Button className='mt-2' disabled={isLoading}>
          {isLoading ? <Loader2 className='animate-spin' /> : <UserPlus />}
          {t('signUp.submit')}
        </Button>

        <div className='relative my-2'>
          <div className='absolute inset-0 flex items-center'>
            <span className='w-full border-t' />
          </div>
          <div className='relative flex justify-center text-xs uppercase'>
            <span className='bg-background px-2 text-muted-foreground'>
              {t('signUp.orContinueWith')}
            </span>
          </div>
        </div>

        <div className='grid grid-cols-2 gap-2'>
          <Button
            variant='outline'
            className='w-full'
            type='button'
            disabled={isLoading}
          >
            <IconGithub className='h-4 w-4' /> {t('signUp.github')}
          </Button>
          <Button
            variant='outline'
            className='w-full'
            type='button'
            disabled={isLoading}
          >
            <IconFacebook className='h-4 w-4' /> {t('signUp.facebook')}
          </Button>
        </div>
      </form>
    </Form>
  )
}
