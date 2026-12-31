import { useTranslation } from '@/i18n'
import { ContentSection } from '../components/content-section'
import { AppearanceForm } from './appearance-form'

export function SettingsAppearance() {
  const { t } = useTranslation('settings')
  return (
    <ContentSection title={t('appearance.title')} desc={t('appearance.desc')}>
      <AppearanceForm />
    </ContentSection>
  )
}