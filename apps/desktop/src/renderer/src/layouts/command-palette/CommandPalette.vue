<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { NSpin } from 'naive-ui'
import { Search, X } from 'lucide-vue-next'
import PaletteRow from './PaletteRow.vue'
import {
  PALETTE_MODES,
  type PaletteItem,
  type PalettePrefix,
  type PaletteSection,
  type PaletteSubAction
} from './palette-types'

const props = defineProps<{
  open: boolean
  query: string
  prefix: PalettePrefix
  sections: readonly PaletteSection[]
  activeIndex: number
  loading: boolean
}>()

const emit = defineEmits<{
  'update:query': [value: string]
  close: []
  setMode: [prefix: PalettePrefix]
  move: [delta: number]
  setActive: [index: number]
  select: [item: PaletteItem]
  subAction: [item: PaletteItem, action: PaletteSubAction]
  runActive: []
}>()

const { t } = useI18n()
const inputRef = ref<HTMLInputElement | null>(null)
const listRef = ref<HTMLElement | null>(null)

const indexedSections = computed(() => {
  let cursor = 0
  return props.sections.map((section) => ({
    id: section.id,
    rows: section.items.map((item) => ({ item, index: cursor++ }))
  }))
})

const placeholder = computed(() => {
  if (props.prefix === '>') return t('palette.placeholders.commands')
  if (props.prefix === '@') return t('palette.placeholders.projects')
  if (props.prefix === '?') return t('palette.placeholders.docs')
  return t('palette.placeholders.all')
})

function focusInput(): void {
  void nextTick(() => inputRef.value?.focus())
}

watch(
  () => props.open,
  (open) => {
    if (open) focusInput()
  }
)

watch(
  () => props.activeIndex,
  async (idx) => {
    await nextTick()
    const el = listRef.value?.querySelector<HTMLElement>(`[data-palette-idx="${idx}"]`)
    el?.scrollIntoView({ block: 'nearest' })
  }
)

function onInput(event: Event): void {
  const target = event.target
  if (target instanceof HTMLInputElement) emit('update:query', target.value)
}

function cycleMode(step: number): void {
  const idx = PALETTE_MODES.findIndex((m) => m.prefix === props.prefix)
  const next = PALETTE_MODES[(idx + step + PALETTE_MODES.length) % PALETTE_MODES.length]
  if (next) emit('setMode', next.prefix)
}

function onInputKeydown(event: KeyboardEvent): void {
  if (event.key === 'ArrowDown') {
    event.preventDefault()
    emit('move', 1)
  } else if (event.key === 'ArrowUp') {
    event.preventDefault()
    emit('move', -1)
  } else if (event.key === 'Enter') {
    event.preventDefault()
    emit('runActive')
  } else if (event.key === 'Tab') {
    event.preventDefault()
    cycleMode(event.shiftKey ? -1 : 1)
  } else if (event.key === 'Escape') {
    event.preventDefault()
    emit('close')
  }
}

function chooseMode(mode: PalettePrefix): void {
  emit('setMode', mode)
  focusInput()
}

function clearQuery(): void {
  emit('update:query', '')
  focusInput()
}
</script>

<template>
  <Teleport to="body">
    <Transition name="nw-fade">
      <div
        v-if="open"
        class="palette-backdrop"
        role="dialog"
        aria-modal="true"
        :aria-label="t('palette.title')"
        @mousedown.self="emit('close')"
      >
        <div class="palette">
          <div class="palette__head">
            <Search :size="17" class="palette__search-icon" />
            <input
              ref="inputRef"
              class="palette__input"
              type="text"
              :value="query"
              :placeholder="placeholder"
              :aria-label="t('palette.title')"
              @input="onInput"
              @keydown="onInputKeydown"
            />
            <NSpin v-if="loading" :size="14" class="palette__spin" />
            <button
              v-if="query"
              type="button"
              class="palette__clear"
              :aria-label="t('palette.clear')"
              @click="clearQuery"
            >
              <X :size="14" />
            </button>
            <kbd class="palette__kbd">{{ t('palette.keys.esc') }}</kbd>
          </div>

          <div class="palette__modes">
            <button
              v-for="mode in PALETTE_MODES"
              :key="mode.labelKey"
              type="button"
              class="palette__mode"
              :class="{ 'is-active': prefix === mode.prefix }"
              @click="chooseMode(mode.prefix)"
            >
              <kbd v-if="mode.prefix" class="palette__mode-key">{{ mode.prefix }}</kbd>
              <span>{{ t(mode.labelKey) }}</span>
            </button>
          </div>

          <div ref="listRef" class="palette__body" role="listbox">
            <template v-if="indexedSections.length">
              <div v-for="section in indexedSections" :key="section.id" class="palette__section">
                <div class="palette__group">{{ t(`palette.groups.${section.id}`) }}</div>
                <div v-for="row in section.rows" :key="row.item.id" :data-palette-idx="row.index">
                  <PaletteRow
                    :item="row.item"
                    :active="row.index === activeIndex"
                    @hover="emit('setActive', row.index)"
                    @select="emit('select', $event)"
                    @sub-action="(item, action) => emit('subAction', item, action)"
                  />
                </div>
              </div>
            </template>
            <div v-else class="palette__empty">
              {{ loading ? t('palette.loading') : t('palette.empty') }}
            </div>
          </div>

          <div class="palette__foot">
            <span class="palette__hint">
              <kbd class="palette__kbd">{{ t('palette.keys.arrows') }}</kbd>
              {{ t('palette.hints.move') }}
            </span>
            <span class="palette__hint">
              <kbd class="palette__kbd">{{ t('palette.keys.enter') }}</kbd>
              {{ t('palette.hints.select') }}
            </span>
            <span class="palette__hint">
              <kbd class="palette__kbd">{{ t('palette.keys.tab') }}</kbd>
              {{ t('palette.hints.mode') }}
            </span>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.palette-backdrop {
  position: fixed;
  inset: 0;
  z-index: 3200;
  display: flex;
  align-items: flex-start;
  justify-content: center;
  padding-top: min(13vh, 112px);
  background: var(--nw-scrim);
  -webkit-app-region: no-drag;
}

.palette {
  width: min(640px, calc(100vw - 32px));
  display: flex;
  flex-direction: column;
  overflow: hidden;
  border: 1px solid var(--nw-border-strong);
  border-radius: var(--nw-radius-lg);
  background: var(--nw-bg-overlay);
  box-shadow: 0 22px 54px var(--nw-shadow);
}

.palette__head {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 14px;
  border-bottom: 1px solid var(--nw-border);
}

.palette__search-icon {
  flex: none;
  color: var(--nw-text-2);
}

.palette__input {
  flex: 1;
  min-width: 0;
  border: none;
  outline: none;
  background: transparent;
  color: var(--nw-text);
  font: var(--nw-fs-md) / 1.4 var(--nw-font);
}

.palette__input::placeholder {
  color: var(--nw-text-3);
}

.palette__spin {
  flex: none;
}

.palette__clear {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  padding: 0;
  border: none;
  border-radius: var(--nw-radius-sm);
  background: transparent;
  color: var(--nw-text-2);
  cursor: pointer;
}

.palette__clear:hover {
  background: var(--nw-bg-strong);
  color: var(--nw-text);
}

.palette__modes {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 14px;
  border-bottom: 1px solid var(--nw-border);
  background: var(--nw-bg-base);
}

.palette__mode {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 26px;
  padding: 0 9px;
  border: 1px solid transparent;
  border-radius: var(--nw-radius-sm);
  background: transparent;
  color: var(--nw-text-2);
  font: var(--nw-fs-xs) var(--nw-font);
  cursor: pointer;
  transition:
    background-color var(--nw-dur-fast) var(--nw-ease),
    border-color var(--nw-dur-fast) var(--nw-ease),
    color var(--nw-dur-fast) var(--nw-ease);
}

.palette__mode:hover {
  background: var(--nw-bg-raised);
  color: var(--nw-text);
}

.palette__mode.is-active {
  border-color: var(--nw-border-strong);
  background: var(--nw-primary-soft);
  color: var(--nw-text);
}

.palette__mode-key {
  font: 600 var(--nw-fs-xs) var(--nw-mono);
  color: var(--nw-primary);
}

.palette__body {
  max-height: min(52vh, 430px);
  overflow-y: auto;
  padding: 8px;
}

.palette__section + .palette__section {
  margin-top: 8px;
}

.palette__group {
  padding: 4px 10px 4px;
  color: var(--nw-text-3);
  font-size: var(--nw-fs-xs);
  font-weight: 600;
}

.palette__empty {
  padding: 36px 16px;
  text-align: center;
  color: var(--nw-text-3);
  font-size: var(--nw-fs-sm);
}

.palette__foot {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 8px 14px;
  border-top: 1px solid var(--nw-border);
  background: var(--nw-bg-base);
  color: var(--nw-text-3);
  font-size: var(--nw-fs-xs);
}

.palette__hint {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.palette__kbd {
  padding: 1px 5px;
  border: 1px solid var(--nw-border-strong);
  border-radius: var(--nw-radius-sm);
  background: var(--nw-bg-raised);
  color: var(--nw-text-2);
  font: var(--nw-fs-xs) var(--nw-mono);
}
</style>
