<script setup lang="ts">
/**
 * 反馈、退款与评论共用的详情侧栏：标题为相关模组，下面是作者、时间与星级、类型标签、内容与图片、
 * 已有的回复；能回复时底部是回复框，提交前再预览一次（回复不能撤回）。
 */
import { h, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton, NInput, NTag, useDialog } from 'naive-ui'
import { Send, Star, X } from 'lucide-vue-next'
import MarqueeText from '../../../components/base/MarqueeText.vue'
import type { DetailModel } from '../detail-model'
import { stripEmoji } from '../feedback-format'
import ImageStrip from './ImageStrip.vue'

const props = defineProps<{ detail: DetailModel }>()
const emit = defineEmits<{
  close: []
  done: []
  image: [images: readonly string[], index: number]
  link: [url: string]
}>()
const { t } = useI18n()
const dialog = useDialog()
const content = ref('')
const submitting = ref(false)

watch(
  () => props.detail.key,
  () => (content.value = '')
)

const update = (value: string): void => void (content.value = stripEmoji(value))

function preview(text: string) {
  return () =>
    h('div', { style: { display: 'grid', gap: 'var(--nw-sp-2)' } }, [
      h('div', t('community.reply.confirm')),
      h(
        'div',
        {
          style: {
            whiteSpace: 'pre-wrap',
            padding: 'var(--nw-sp-2) var(--nw-sp-3)',
            borderRadius: 'var(--nw-radius-sm)',
            background: 'var(--nw-bg-raised)',
            color: 'var(--nw-text)'
          }
        },
        text
      )
    ])
}

function submit(): void {
  const reply = props.detail.reply
  const text = content.value.trim()
  if (!reply || !text) return
  dialog.warning({
    title: t('community.reply.confirmTitle'),
    content: preview(text),
    positiveText: reply.submitText,
    negativeText: t('common.cancel'),
    onPositiveClick: async () => {
      submitting.value = true
      try {
        if (await reply.submit(text)) {
          content.value = ''
          emit('done')
        }
      } finally {
        submitting.value = false
      }
    }
  })
}

/** Ctrl+Enter 发送。 */
function onKeydown(event: KeyboardEvent): void {
  if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) submit()
}
</script>

<template>
  <aside class="side">
    <header class="side__head">
      <MarqueeText class="side__title" :text="detail.title" />
      <NButton
        quaternary
        size="small"
        :aria-label="t('community.detail.close')"
        @click="emit('close')"
      >
        <template #icon><X :size="15" /></template>
      </NButton>
    </header>
    <div class="side__body">
      <div class="who">
        <div class="who__main nw-selectable">
          <div class="who__name">{{ detail.author || '-' }}</div>
          <div v-if="detail.authorNote" class="who__note">{{ detail.authorNote }}</div>
        </div>
        <div class="who__meta">
          <div>{{ detail.time }}</div>
          <div v-if="detail.stars !== null" class="stars" :title="t('community.detail.stars')">
            <Star :size="12" fill="currentColor" />{{ detail.stars }}
          </div>
        </div>
      </div>
      <div v-if="detail.chips.length" class="chips">
        <NTag v-for="chip in detail.chips" :key="chip" size="small" :bordered="false">
          {{ chip }}
        </NTag>
      </div>
      <div class="side__rule" />
      <p class="content nw-selectable">{{ detail.content || '-' }}</p>
      <ImageStrip
        v-if="detail.images.length"
        :images="detail.images"
        @open="(i: number) => emit('image', detail.images, i)"
      />
      <dl v-if="detail.fields.length" class="fields">
        <template v-for="f in detail.fields" :key="f.label">
          <dt>{{ f.label }}</dt>
          <dd class="nw-selectable">
            <a v-if="f.link" class="fields__link" @click="emit('link', f.link)">{{ f.value }}</a>
            <span v-else>{{ f.value }}</span>
          </dd>
        </template>
      </dl>
      <div v-if="detail.replies.length" class="replies">
        <div class="replies__label">{{ t('community.detail.replies') }}</div>
        <p v-for="(r, i) in detail.replies" :key="i" class="replies__item nw-selectable">{{ r }}</p>
      </div>
      <div v-if="detail.actions.length" class="actions">
        <NButton v-for="a in detail.actions" :key="a.label" size="small" @click="a.run">
          {{ a.label }}
        </NButton>
      </div>
    </div>
    <footer v-if="detail.reply" class="side__reply">
      <p class="side__hint">{{ detail.reply.hint }}</p>
      <NInput
        :value="content"
        type="textarea"
        :autosize="{ minRows: 1, maxRows: 5 }"
        :maxlength="detail.reply.max"
        show-count
        :placeholder="detail.reply.placeholder"
        @update:value="update"
        @keydown="onKeydown"
      />
      <NButton
        type="primary"
        :disabled="!content.trim()"
        :loading="submitting"
        :aria-label="detail.reply.submitText"
        @click="submit"
      >
        <template #icon><Send :size="14" /></template>
      </NButton>
    </footer>
  </aside>
</template>

<style scoped>
.side {
  display: grid;
  grid-template-rows: auto minmax(0, 1fr) auto;
  min-height: 0;
  max-height: calc(100vh - 220px);
  border: 1px solid var(--nw-border);
  border-radius: var(--nw-radius-md);
  background: var(--nw-bg-raised);
}

.side__head {
  display: flex;
  align-items: center;
  gap: var(--nw-sp-2);
  padding: var(--nw-sp-3) var(--nw-sp-2) var(--nw-sp-3) var(--nw-sp-4);
}

.side__title {
  flex: 1;
  font-size: var(--nw-fs-md);
  font-weight: 600;
}

.side__body {
  display: grid;
  align-content: start;
  gap: var(--nw-sp-3);
  min-height: 0;
  overflow-y: auto;
  padding: 0 var(--nw-sp-4) var(--nw-sp-4);
}

.who {
  display: flex;
  justify-content: space-between;
  gap: var(--nw-sp-3);
}

.who__name {
  font-weight: 600;
}

.who__note,
.who__meta {
  color: var(--nw-text-3);
  font-size: var(--nw-fs-sm);
}

.who__meta {
  display: grid;
  justify-items: end;
  align-content: start;
  gap: 2px;
  white-space: nowrap;
}

.stars {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  color: var(--nw-gold);
  font-weight: 600;
}

.chips {
  display: flex;
  flex-wrap: wrap;
  gap: var(--nw-sp-1);
}

.side__rule {
  height: 1px;
  background: var(--nw-border-strong);
}

.content {
  margin: 0;
  white-space: pre-wrap;
  word-break: break-word;
  line-height: 1.7;
}

.fields {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  gap: var(--nw-sp-1) var(--nw-sp-3);
  margin: 0;
  font-size: var(--nw-fs-sm);
}

.fields dt {
  color: var(--nw-text-3);
}

.fields dd {
  margin: 0;
  white-space: pre-wrap;
  word-break: break-word;
}

.fields__link {
  color: var(--nw-primary);
  cursor: pointer;
  word-break: break-all;
}

.replies {
  display: grid;
  gap: var(--nw-sp-2);
}

.replies__label {
  color: var(--nw-text-3);
  font-size: var(--nw-fs-sm);
}

.replies__item {
  margin: 0;
  padding: var(--nw-sp-2) var(--nw-sp-3);
  border-radius: var(--nw-radius-md);
  background: var(--nw-primary-soft);
  white-space: pre-wrap;
  word-break: break-word;
}

.actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--nw-sp-2);
}

.side__reply {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: end;
  gap: var(--nw-sp-2);
  padding: var(--nw-sp-3);
  border-top: 1px solid var(--nw-border);
}

.side__hint {
  grid-column: 1 / -1;
  margin: 0;
  color: var(--nw-text-3);
  font-size: var(--nw-fs-xs);
}
</style>
