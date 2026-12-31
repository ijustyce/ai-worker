import { z } from 'zod'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { showSubmittedData } from '@/lib/show-submitted-data'
import { useTranslation } from '@/i18n'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'

const items = [
  {
    id: 'recents',
    label: 'display.items.recents',
  },
  {
    id: 'home',
    label: 'display.items.home',
  },
  {
    id: 'applications',
    label: 'display.items.applications',
  },
  {
    id: 'desktop',
    label: 'display.items.desktop',
  },
  {
    id: 'downloads',
    label: 'display.items.downloads',
  },
  {
    id: 'documents',
    label: 'display.items.documents',
  },
] as const

const buildDisplayFormSchema = (t: (key: string) => string) =>
  z.object({
    items: z.array(z.string()).refine((value) => value.some((item) => item), {
      message: t('display.atLeastOne'),
    }),
  })

type DisplayFormValues = z.infer<ReturnType<typeof buildDisplayFormSchema>>

// This can come from your database or API.
const defaultValues: Partial<DisplayFormValues> = {
  items: ['recents', 'home'],
}

export function DisplayForm() {
  const { t } = useTranslation('settings')
  const displayFormSchema = buildDisplayFormSchema(t)
  const form = useForm<DisplayFormValues>({
    resolver: zodResolver(displayFormSchema),
    defaultValues,
  })

  return (
    <Form {...form}>
      <form
        onSubmit={form.handleSubmit((data) => showSubmittedData(data))}
        className='space-y-8'
      >
        <FormField
          control={form.control}
          name='items'
          render={() => (
            <FormItem>
              <div className='mb-4'>
                <FormLabel className='text-base'>{t('display.sidebar')}</FormLabel>
                <FormDescription>{t('display.sidebarDesc')}</FormDescription>
              </div>
              {items.map((item) => (
                <FormField
                  key={item.id}
                  control={form.control}
                  name='items'
                  render={({ field }) => {
                    return (
                      <FormItem
                        key={item.id}
                        className='flex flex-row items-start'
                      >
                        <FormControl>
                          <Checkbox
                            checked={field.value?.includes(item.id)}
                            onCheckedChange={(checked) => {
                              return checked
                                ? field.onChange([...field.value, item.id])
                                : field.onChange(
                                    field.value?.filter(
                                      (value) => value !== item.id
                                    )
                                  )
                            }}
                          />
                        </FormControl>
                        <FormLabel className='font-normal'>
                          {t(item.label)}
                        </FormLabel>
                      </FormItem>
                    )
                  }}
                />
              ))}
              <FormMessage />
            </FormItem>
          )}
        />
        <Button type='submit'>{t('display.updateDisplay')}</Button>
      </form>
    </Form>
  )
}
