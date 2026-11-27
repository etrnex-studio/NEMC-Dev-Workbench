<script setup lang="ts">
/** C++ 插件声明：每个插件一块，路径只读（经系统对话框添加）；id、加载顺序与配置可改，配置须为 JSON 对象。 */
import { reactive } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton, NInput, NInputNumber, NSwitch } from 'naive-ui'
import { FolderPlus, Plus, Trash2 } from 'lucide-vue-next'
import type { McdkPathTarget, McdkPlugin } from '../../../../../../shared/dto/mcdk'
import MarqueeText from '../../../../components/base/MarqueeText.vue'

const props = defineProps<{ plugins: readonly McdkPlugin[]; choosing: McdkPathTarget | null }>()
const emit = defineEmits<{ change: [plugins: McdkPlugin[]]; add: [target: McdkPathTarget] }>()
const { t } = useI18n()
/** 正在编辑、还不是有效 JSON 对象的配置文本。 */
const drafts = reactive<Record<string, string>>({})

function patch(key: string, change: Partial<McdkPlugin>): void {
  emit(
    'change',
    props.plugins.map((p) => (p.key === key ? { ...p, ...change } : p))
  )
}

const isObject = (text: string): boolean => {
  try {
    const value: unknown = JSON.parse(text)
    return typeof value === 'object' && value !== null && !Array.isArray(value)
  } catch {
    return false
  }
}

const invalid = (key: string): boolean => {
  const draft = drafts[key]
  return draft !== undefined && !isObject(draft)
}

function onConfig(key: string, text: string): void {
  if (!isObject(text)) {
    drafts[key] = text
    return
  }
  delete drafts[key]
  patch(key, { config: text })
}
</script>

<template>
  <p class="note">{{ t('settings.mcdkOptions.fields.pluginsNote') }}</p>
  <p v-if="plugins.length === 0" class="empty">{{ t('settings.mcdkOptions.fields.noPlugins') }}</p>
  <ul v-else class="plugins">
    <li v-for="p in plugins" :key="p.key" class="plugin">
      <div class="plugin__head">
        <NSwitch
          size="small"
          :value="p.enable"
          :aria-label="t('settings.mcdkOptions.fields.pluginEnable')"
          @update:value="(v: boolean) => patch(p.key, { enable: v })"
        />
        <MarqueeText class="plugin__path" :text="p.path" />
        <NButton
          size="small"
          quaternary
          :aria-label="t('settings.mcdkOptions.fields.removePlugin')"
          @click="
            emit(
              'change',
              plugins.filter((x) => x.key !== p.key)
            )
          "
        >
          <template #icon><Trash2 :size="14" /></template>
        </NButton>
      </div>
      <div class="plugin__fields">
        <label class="field">
          <span class="field__label">{{ t('settings.mcdkOptions.fields.pluginId') }}</span>
          <NInput
            size="small"
            :value="p.id"
            :maxlength="128"
            :placeholder="t('settings.mcdkOptions.fields.pluginIdHint')"
            @change="(v: string) => patch(p.key, { id: v.trim() })"
          />
        </label>
        <label class="field">
          <span class="field__label">{{ t('settings.mcdkOptions.fields.priority') }}</span>
          <NInputNumber
            size="small"
            :value="p.priority"
            :min="-1000"
            :max="1000"
            :update-value-on-input="false"
            :placeholder="t('settings.mcdkOptions.fields.priorityHint')"
            @update:value="(v: number | null) => patch(p.key, { priority: Math.trunc(v ?? 0) })"
          />
        </label>
        <label class="field field--wide">
          <span class="field__label">{{ t('settings.mcdkOptions.fields.pluginConfig') }}</span>
          <NInput
            type="textarea"
            size="small"
            class="mono"
            :autosize="{ minRows: 1, maxRows: 6 }"
            :status="invalid(p.key) ? 'error' : undefined"
            :value="drafts[p.key] ?? p.config"
            @update:value="(v: string) => (drafts[p.key] = v)"
            @change="(v: string) => onConfig(p.key, v)"
          />
          <span v-if="invalid(p.key)" class="field__error">
            {{ t('settings.mcdkOptions.fields.pluginConfigInvalid') }}
          </span>
        </label>
      </div>
    </li>
  </ul>
  <div class="actions">
    <NButton size="small" :loading="choosing === 'pluginDir'" @click="emit('add', 'pluginDir')">
      <template #icon><FolderPlus :size="14" /></template>
      {{ t('settings.mcdkOptions.fields.addDir') }}
    </NButton>
    <NButton size="small" :loading="choosing === 'pluginFile'" @click="emit('add', 'pluginFile')">
      <template #icon><Plus :size="14" /></template>
      {{ t('settings.mcdkOptions.fields.addFile') }}
    </NButton>
  </div>
</template>

<style scoped>
.note,
.empty {
  margin: 0 0 var(--nw-sp-2);
  color: var(--nw-text-3);
  font-size: var(--nw-fs-sm);
}

.plugins {
  display: grid;
  gap: var(--nw-sp-2);
  margin: 0 0 var(--nw-sp-2);
  padding: 0;
  list-style: none;
}

.plugin {
  display: grid;
  gap: var(--nw-sp-2);
  padding: var(--nw-sp-2) var(--nw-sp-3);
  border: 1px solid var(--nw-border);
  border-radius: var(--nw-radius-md);
}

.plugin__head {
  display: flex;
  align-items: center;
  gap: var(--nw-sp-2);
  min-width: 0;
}

.plugin__path {
  flex: 1;
  min-width: 0;
  font-family: var(--nw-mono);
  font-size: var(--nw-fs-sm);
}

.plugin__fields {
  display: grid;
  grid-template-columns: minmax(0, 2fr) minmax(0, 1fr);
  gap: var(--nw-sp-2) var(--nw-sp-3);
}

.field {
  display: grid;
  gap: 2px;
}

.field--wide {
  grid-column: 1 / -1;
}

.field__label {
  color: var(--nw-text-3);
  font-size: var(--nw-fs-sm);
}

.field__error {
  color: var(--nw-error);
  font-size: var(--nw-fs-sm);
}

.mono :deep(textarea) {
  font-family: var(--nw-mono);
}

.actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--nw-sp-2);
}
</style>
