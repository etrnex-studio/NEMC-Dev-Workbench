import { useI18n } from 'vue-i18n'

/** MCDK 设置项的名称与说明（settings.mcdkOptions.fields.<key>）；没有说明的项只有名称。 */
export function useOptionField() {
  const { t, te } = useI18n()
  return (key: string) => {
    const base = `settings.mcdkOptions.fields.${key}`
    return { label: t(`${base}.label`), hint: te(`${base}.hint`) ? t(`${base}.hint`) : undefined }
  }
}
