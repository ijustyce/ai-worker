import { useEffect, useState } from 'react'
import { z } from 'zod'
import { useForm } from 'react-hook-form'
import { CaretSortIcon, CheckIcon } from '@radix-ui/react-icons'
import { zodResolver } from '@hookform/resolvers/zod'
import { useTranslation } from '@/i18n'
import { Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { updateAccount } from '@/api/auth'
import { useAuthStore } from '@/stores/auth-store'
import { getApiErrorMessage } from '@/lib/api-error'
import { cn } from '@/lib/utils'
import { useLanguage } from '@/context/language-provider'
import { Button } from '@/components/ui/button'
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command'
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'

const languages = [
  { label: 'account.languages.zh', value: 'zh' },
  { label: 'account.languages.en', value: 'en' },
] as const

const buildAccountFormSchema = (t: (key: string) => string) =>
  z.object({
    account: z
      .string()
      .min(1, t('account.schema.accountRequired'))
      .min(3, t('account.schema.accountMin'))
      .max(50, t('account.schema.accountMax')),
    displayName: z.string().max(50, t('account.schema.displayNameMax')),
    email: z.email({
      error: (iss) =>
        iss.input === undefined
          ? t('account.schema.emailRequired')
          : t('account.schema.emailInvalid'),
    }),
    language: z.enum(['zh', 'en'], {
      message: t('account.schema.languageRequired'),
    }),
  })

type AccountFormValues = z.infer<ReturnType<typeof buildAccountFormSchema>>

export function AccountForm() {
  const { t } = useTranslation('settings')
  const { setLang } = useLanguage()
  const { auth } = useAuthStore()
  const [isLoading, setIsLoading] = useState(false)
  const accountFormSchema = buildAccountFormSchema(t)

  const form = useForm<AccountFormValues>({
    resolver: zodResolver(accountFormSchema),
    defaultValues: {
      account: auth.user?.username ?? '',
      displayName: auth.user?.displayName ?? '',
      email: auth.user?.email ?? '',
      language: auth.user?.language ?? 'zh',
    },
  })

  // 用户信息异步到达（如刷新页面后由 /me 填充）时，同步到表单。
  useEffect(() => {
    if (!auth.user) return
    form.reset({
      account: auth.user.username,
      displayName: auth.user.displayName,
      email: auth.user.email,
      language: auth.user.language,
    })
  }, [auth.user, form])

  async function onSubmit(data: AccountFormValues) {
    setIsLoading(true)
    try {
      const session = await updateAccount(
        data.account,
        data.displayName,
        data.email,
        data.language
      )
      // 账号或邮箱修改后换发新令牌，同步当前用户和界面语言偏好。
      auth.setUser(session.user)
      auth.setSession(
        session.accessToken,
        session.expiresAt,
        session.refreshToken
      )
      setLang(session.user.language)
      toast.success(t('account.toast.success'))
    } catch (error) {
      toast.error(getApiErrorMessage(error, t('account.toast.error')))
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className='space-y-8'>
        <div className='grid grid-cols-1 gap-x-6 gap-y-8 lg:grid-cols-2'>
          <FormField
            control={form.control}
            name='account'
            render={({ field }) => (
              <FormItem>
                <FormLabel>{t('account.account')}</FormLabel>
                <FormControl>
                  <Input
                    placeholder={t('account.accountPlaceholder')}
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
                <FormLabel>{t('account.email')}</FormLabel>
                <FormControl>
                  <Input
                    type='email'
                    inputMode='email'
                    placeholder={t('account.emailPlaceholder')}
                    {...field}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name='displayName'
            render={({ field }) => (
              <FormItem>
                <FormLabel>{t('account.displayName')}</FormLabel>
                <FormControl>
                  <Input
                    placeholder={t('account.displayNamePlaceholder')}
                    {...field}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name='language'
            render={({ field }) => (
              <FormItem className='flex flex-col'>
                <FormLabel>{t('account.language')}</FormLabel>
                <Popover>
                  <PopoverTrigger asChild>
                    <FormControl>
                      <Button
                        variant='outline'
                        role='combobox'
                        className={cn(
                          'w-full justify-between',
                          !field.value && 'text-muted-foreground'
                        )}
                      >
                        {field.value
                          ? t(
                              languages.find(
                                (language) => language.value === field.value
                              )?.label ?? ''
                            )
                          : t('account.languagePlaceholder')}
                        <CaretSortIcon className='ms-2 h-4 w-4 shrink-0 opacity-50' />
                      </Button>
                    </FormControl>
                  </PopoverTrigger>
                  <PopoverContent className='w-50 p-0'>
                    <Command>
                      <CommandInput placeholder={t('account.searchLanguage')} />
                      <CommandEmpty>{t('account.noLanguage')}</CommandEmpty>
                      <CommandGroup>
                        <CommandList>
                          {languages.map((language) => (
                            <CommandItem
                              value={language.label}
                              key={language.value}
                              onSelect={() => {
                                form.setValue('language', language.value)
                              }}
                            >
                              <CheckIcon
                                className={cn(
                                  'size-4',
                                  language.value === field.value
                                    ? 'opacity-100'
                                    : 'opacity-0'
                                )}
                              />
                              {t(language.label)}
                            </CommandItem>
                          ))}
                        </CommandList>
                      </CommandGroup>
                    </Command>
                  </PopoverContent>
                </Popover>

                <FormMessage />
              </FormItem>
            )}
          />
        </div>
        <Button type='submit' disabled={isLoading}>
          {isLoading && <Loader2 className='animate-spin' />}
          {t('account.updateAccount')}
        </Button>
      </form>
    </Form>
  )
}
