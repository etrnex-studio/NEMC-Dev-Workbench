<script setup lang="ts">
/** 反馈沟通记录（docs/internal/platform/features/feedback-messages.md §6.3）：可展开的记录卡片，底部继续回复。 */
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton, NInput, NTag } from 'naive-ui'
import type { FeedbackHistoryView } from '../../../../../shared/dto/community'
import AsyncReveal from '../../../components/base/AsyncReveal.vue'
import EmptyState from '../../../components/base/EmptyState.vue'
import { useRequest } from '../../../composables/use-request'
import { formatDateTimeSec } from '../../../lib/date-format'
import { messagesApi } from '../messages-api'
import RichTextBlock from './RichTextBlock.vue'

const props = defineProps<{ feedbackId: string }>()
const emit = defineEmits<{ search: [feedbackId: string]; continue: [feedbackId: string] }>()
const { t } = useI18n()
const { run } = useRequest()
const input = ref(props.feedbackId)
const entries = ref<FeedbackHistoryView[] | null>(null)
const loading = ref(false)
const open = ref<number[]>([])

const summary = (entry: FeedbackHistoryView): string =>
  entry.body.map((p) => p.map((s) => s.text).join('')).join(' ')

function toggle(index: number): void {
  open.value = open.value.includes(index)
    ? open.value.filter((i) => i !== index)
    : [...open.value, index]
}

async function load(id: string): Promise<void> {
  entries.value = null
  open.value = []
  if (!id) return
  loading.value = true
  try {
    entries.value = (await run(() => messagesApi.history(id))) ?? null
    // 默认展开最新一条
    if (entries.value?.length) open.value = [entries.value.length - 1]
  } finally {
    loading.value = false
  }
}

watch(
  () => props.feedbackId,
  (id) => {
    input.value = id
    void load(id)
  },
  { immediate: true }
)
</script>

<template>
  <div class="history">
    <div class="history__search">
      <NInput
        v-model:value="input"
        size="small"
        clearable
        :placeholder="t('community.support.history.placeholder')"
        @keyup.enter="emit('search', input.trim())"
      />
      <NButton size="small" type="primary" @click="emit('search', input.trim())">{{
        t('community.common.search')
      }}</NButton>
    </div>
    <AsyncReveal :ready="!loading">
      <EmptyState v-if="!feedbackId" :title="t('community.support.history.intro')" />
      <EmptyState v-else-if="!entries?.length" :title="t('community.support.history.empty')" />
      <template v-else>
        <h3 class="history__title">
          {{ t('community.support.form.continueTitle', { id: feedbackId }) }}
        </h3>
        <div
          v-for="(entry, i) in entries"
          :key="i"
          class="entry nw-rise nw-pressable"
          :class="{ 'is-open': open.includes(i) }"
          :style="{ '--i': i }"
          @click="toggle(i)"
        >
          <div class="entry__head">
            <NTag
              size="small"
              :bordered="false"
              :type="entry.fromOfficial ? 'success' : 'default'"
              >{{
                entry.fromOfficial
                  ? t('community.support.history.official')
                  : t('community.support.history.developer')
              }}</NTag
            >
            <span v-if="!open.includes(i)" class="entry__summary">{{ summary(entry) }}</span>
            <span v-else class="entry__name">{{ entry.title }}</span>
            <span class="entry__time">{{ formatDateTimeSec(entry.createdAt) }}</span>
          </div>
          <Transition name="nw-fade">
            <div v-if="open.includes(i)" class="entry__body" @click.stop>
              <div class="entry__published">
                {{ t('community.mail.publishedAt', { time: formatDateTimeSec(entry.createdAt) }) }}
              </div>
              <RichTextBlock :body="entry.body" @link="messagesApi.openExternal" />
              <a
                v-for="(file, k) in entry.attachments"
                :key="file.url"
                class="entry__file"
                @click="messagesApi.openExternal(file.url)"
                >{{ t('community.mail.attachment', { n: k + 1, name: file.name || file.url }) }}</a
              >
            </div>
          </Transition>
        </div>
        <div class="history__actions">
          <NButton type="primary" @click="emit('continue', feedbackId)">{{
            t('community.support.history.continue')
          }}</NButton>
        </div>
      </template>
    </AsyncReveal>
  </div>
</template>

<style scoped>
.history {
  display: grid;
  gap: var(--nw-sp-3);
  width: 100%;
  max-width: 820px;
  margin: 0 auto;
}

.history__search {
  display: flex;
  gap: var(--nw-sp-2);
  max-width: 420px;
}

.history__title {
  margin: var(--nw-sp-2) 0 0;
  font-size: var(--nw-fs-md);
  font-weight: 600;
}

.entry {
  display: grid;
  gap: var(--nw-sp-3);
  padding: var(--nw-sp-3) var(--nw-sp-4);
  border: 1px solid var(--nw-border);
  border-radius: var(--nw-radius-md);
  background: var(--nw-bg-raised);
  cursor: pointer;
}

.entry.is-open {
  border-color: var(--nw-border-strong);
}

.entry__head {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  gap: var(--nw-sp-2);
}

.entry__summary {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  color: var(--nw-text-2);
}

.entry__name {
  min-width: 0;
  font-weight: 600;
  overflow-wrap: anywhere;
}

.entry__time,
.entry__published {
  font-size: var(--nw-fs-xs);
  color: var(--nw-text-3);
  font-variant-numeric: tabular-nums;
}

.entry__time {
  white-space: nowrap;
}

.entry__body {
  display: grid;
  gap: var(--nw-sp-2);
  cursor: auto;
}

.entry__file {
  color: var(--nw-primary);
  cursor: pointer;
}

.history__actions {
  display: flex;
  justify-content: flex-end;
}
</style>
