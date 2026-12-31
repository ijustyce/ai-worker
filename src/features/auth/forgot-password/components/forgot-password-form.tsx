import { useState } from 'react'
import { z } from 'zod'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useNavigate } from '@tanstack/react-router'
import { ArrowRight, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { sleep, cn } from '@/lib/utils'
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
import { useTranslation } from '@/i18n'

function buildForgotPasswordSchema(t: (key: string) => string) {
  return z.object({
    email: z.email({
      error: (iss) =>
        iss.input === '' ? t('forgotPassword.emailEmpty') : undefined,
    }),
  })
}

type ForgotPasswordFormValues = z.infer<
  ReturnType<typeof buildForgotPasswordSchema>
>

export function ForgotPasswordForm({
  className,
  ...props
}: React.HTMLAttributes<HTMLFormElement>) {
  const { t } = useTranslation('auth')
  const navigate = useNavigate()
  const [isLoading, setIsLoading] = useState(false)

  const formSchema = buildForgotPasswordSchema(t)

  const form = useForm<ForgotPasswordFormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: { email: '' },
  })

  function onSubmit(data: ForgotPasswordFormValues) {
    setIsLoading(true)

    toast.promise(sleep(2000), {
      loading: t('forgotPassword.toast.loading'),
      success: () => {
        setIsLoading(false)
        form.reset()
        navigate({ to: '/otp' })
        return t('forgotPassword.toast.success', { email: data.email })
      },
      error: t('forgotPassword.toast.error'),
    })
  }

  return (
    <Form {...form}>
      <form
        onSubmit={form.handleSubmit(onSubmit)}
        className={cn('grid gap-2', className)}
        {...props}
      >
        <FormField
          control={form.control}
          name='email'
          render={({ field }) => (
            <FormItem>
              <FormLabel>{t('forgotPassword.emailLabel')}</FormLabel>
              <FormControl>
                <Input
                  placeholder={t('forgotPassword.emailPlaceholder')}
                  {...field}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <Button className='mt-2' disabled={isLoading}>
          {t('forgotPassword.submit')}
          {isLoading ? <Loader2 className='animate-spin' /> : <ArrowRight />}
        </Button>
      </form>
    </Form>
  )
}
