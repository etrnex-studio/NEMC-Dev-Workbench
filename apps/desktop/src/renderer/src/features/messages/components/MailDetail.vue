<script setup lang="ts">
/** 邮件详情：标题与时间取自列表行；问题反馈邮件可查看沟通记录或继续沟通。 */
import { useI18n } from 'vue-i18n'
import { NButton, NSpin } from 'naive-ui'
import { Paperclip, Trash2 } from 'lucide-vue-next'
import type { MailDetailView, MailSummary } from '../../../../../shared/dto/community'
import { formatDateTimeSec } from '../../../lib/date-format'
import RichTextBlock from './RichTextBlock.vue'

defineProps<{ mail: MailSummary; detail: MailDetailView | null; loading: boolean }>()
const emit = defineEmits<{
  delete: []
  link: [url: string]
  history: [feedbackId: string]
  continue: [feedbackId: string]
}>()
const { t } = useI18n()
</script>

<template>
  <article class="detail">
    <header class="detail__head">
      <div>
        <h2 class="detail__title">{{ mail.title }}</h2>
        <div class="detail__time">
          {{ t('community.mail.publishedAt', { time: formatDateTimeSec(mail.time) }) }}
        </div>
      </div>
      <NButton size="small" quaternary type="error" @click="emit('delete')">
        <template #icon><Trash2 :size="14" /></template>
        {{ t('community.mail.delete') }}
      </NButton>
    </header>
    <div v-if="loading" class="detail__loading"><NSpin size="small" /></div>
    <Transition name="nw-fade" mode="out-in">
      <div v-if="detail" :key="mail.id" class="detail__body">
        <RichTextBlock :body="detail.body" @link="(url) => emit('link', url)" />
        <ul v-if="detail.attachments.length" class="detail__files">
          <li v-for="(file, i) in detail.attachments" :key="file.url">
            <Paperclip :size="14" />
            <a class="detail__link" @click="emit('link', file.url)">{{
              t('community.mail.attachment', { n: i + 1, name: file.name || file.url })
            }}</a>
          </li>
        </ul>
        <div v-if="detail.showHistory || detail.showContinue" class="detail__actions">
          <NButton
            v-if="detail.showHistory"
            size="small"
            @click="emit('history', detail.feedbackId)"
            >{{ t('community.mail.viewHistory') }}</NButton
          >
          <NButton
            v-if="detail.showContinue"
            size="small"
            type="primary"
            @click="emit('continue', detail.feedbackId)"
            >{{ t('community.mail.continue') }}</NButton
          >
        </div>
      </div>
    </Transition>
  </article>
</template>

<style scoped>
.detail {
  display: grid;
  align-content: start;
  gap: var(--nw-sp-4);
}

.detail__head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--nw-sp-3);
  padding-bottom: var(--nw-sp-3);
  border-bottom: 1px solid var(--nw-border);
}

.detail__title {
  margin: 0 0 var(--nw-sp-1);
  font-size: var(--nw-fs-lg);
  font-weight: 600;
}

.detail__time {
  font-size: var(--nw-fs-sm);
  color: var(--nw-text-3);
}

.detail__loading {
  display: grid;
  place-items: center;
  padding: var(--nw-sp-6);
}

.detail__body {
  display: grid;
  gap: var(--nw-sp-4);
}

.detail__files {
  display: grid;
  gap: var(--nw-sp-1);
  margin: 0;
  padding: 0;
  list-style: none;
}

.detail__files li {
  display: flex;
  align-items: center;
  gap: var(--nw-sp-1);
  color: var(--nw-text-3);
}

.detail__link {
  color: var(--nw-primary);
  cursor: pointer;
}

.detail__actions {
  display: flex;
  gap: var(--nw-sp-2);
}
</style>
