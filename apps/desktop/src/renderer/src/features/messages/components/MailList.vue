<script setup lang="ts">
/** 邮件列表：可选的“未读重要通知”分组、勾选、已读置灰、相对时间，滚动到底加载更多。 */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { NCheckbox, NSpin } from 'naive-ui'
import { Mail, MailOpen } from 'lucide-vue-next'
import type { MailSummary } from '../../../../../shared/dto/community'
import { relativeTime } from '../mail-time'

const props = defineProps<{
  grouped: boolean
  important: readonly MailSummary[]
  items: readonly MailSummary[]
  selected: readonly string[]
  activeId: string | null
  loading: boolean
  done: boolean
}>()
const emit = defineEmits<{
  open: [mail: MailSummary]
  'update:selected': [ids: string[]]
  more: []
}>()
const { t } = useI18n()

const groups = computed(() =>
  props.grouped
    ? [
        { key: 'important', title: t('community.mail.importantGroup'), mails: props.important },
        { key: 'all', title: t('community.mail.allGroup'), mails: props.items }
      ].filter((g) => g.mails.length > 0)
    : [{ key: 'all', title: '', mails: props.items }]
)

function timeText(mail: MailSummary): string {
  const r = relativeTime(mail.time, Date.now())
  if (r.unit === 'full') return r.text
  return r.unit === 'now'
    ? t('community.mail.time.now')
    : t(`community.mail.time.${r.unit}`, { n: r.n })
}

function toggle(id: string, checked: boolean): void {
  const rest = props.selected.filter((x) => x !== id)
  emit('update:selected', checked ? [...rest, id] : rest)
}

function onScroll(event: Event): void {
  const el = event.target as HTMLElement
  if (el.scrollTop + el.clientHeight >= el.scrollHeight - 40) emit('more')
}
</script>

<template>
  <div class="mails" @scroll.passive="onScroll">
    <section v-for="group in groups" :key="group.key" class="mails__group">
      <h3 v-if="group.title" class="mails__title">{{ group.title }}</h3>
      <div
        v-for="(mail, i) in group.mails"
        :key="mail.id"
        class="mail nw-rise"
        :class="{ 'is-read': mail.read, 'is-active': mail.id === activeId }"
        :style="{ '--i': i }"
        @click="emit('open', mail)"
      >
        <NCheckbox
          :checked="selected.includes(mail.id)"
          @click.stop
          @update:checked="(v: boolean) => toggle(mail.id, v)"
        />
        <MailOpen v-if="mail.read" :size="16" class="mail__icon" />
        <Mail v-else :size="16" class="mail__icon mail__icon--unread" />
        <span class="mail__title">{{ mail.title }}</span>
        <span class="mail__time">{{ timeText(mail) }}</span>
      </div>
    </section>
    <div v-if="loading" class="mails__loading"><NSpin size="small" /></div>
    <div v-else-if="!done" class="mails__more" @click="emit('more')">
      {{ t('community.mail.loadMore') }}
    </div>
  </div>
</template>

<style scoped>
.mails {
  height: 100%;
  overflow-y: auto;
  padding: var(--nw-sp-1);
}

.mails__group + .mails__group {
  margin-top: var(--nw-sp-3);
}

.mails__title {
  margin: var(--nw-sp-1) var(--nw-sp-2) var(--nw-sp-1);
  font-size: var(--nw-fs-xs);
  font-weight: 600;
  color: var(--nw-text-3);
}

.mail {
  display: grid;
  grid-template-columns: auto auto minmax(0, 1fr) auto;
  align-items: center;
  gap: var(--nw-sp-2);
  padding: var(--nw-sp-2) var(--nw-sp-2);
  border-radius: var(--nw-radius-md);
  cursor: pointer;
  transition: background-color var(--nw-dur) var(--nw-ease);
}

.mail:hover {
  background: var(--nw-bg-raised);
}

.mail.is-active {
  background: var(--nw-primary-soft);
}

.mail__icon {
  color: var(--nw-text-3);
}

.mail__icon--unread {
  color: var(--nw-primary);
}

.mail__title {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  font-weight: 600;
  color: var(--nw-text);
}

.mail.is-read .mail__title {
  font-weight: 400;
  color: var(--nw-text-3);
}

.mail__time {
  font-size: var(--nw-fs-xs);
  font-variant-numeric: tabular-nums;
  color: var(--nw-text-3);
  white-space: nowrap;
}

.mails__loading,
.mails__more {
  display: grid;
  place-items: center;
  padding: var(--nw-sp-3);
  font-size: var(--nw-fs-sm);
  color: var(--nw-text-3);
}

.mails__more {
  cursor: pointer;
}
</style>
