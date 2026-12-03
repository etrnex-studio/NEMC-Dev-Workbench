<script setup lang="ts">
/** 项目资源抽屉虚拟滚动文件网格：支持点击打开界面、右键菜单与拖拽至 Agent 上下文。 */
import { computed, toRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { NTooltip } from 'naive-ui'
import type { ProjectAssetEntry } from '../../../../../shared/dto/studio-editor'
import {
  AGENT_FILE_DRAG_MIME,
  type AgentDragFilePayload
} from '../agent/session/editor-agent-adapter'
import { CATEGORY_ICON_COLOR, CATEGORY_ICONS, useVirtualGrid } from './asset-drawer-tree'

const props = defineProps<{
  readonly files: readonly ProjectAssetEntry[]
  readonly activeFilePath: string | null
  readonly resetKey: string
}>()

const emit = defineEmits<{
  openFile: [filePath: string]
  contextMenu: [file: ProjectAssetEntry, event: MouseEvent]
}>()

const { t } = useI18n()
const filesList = computed(() => props.files)
const resetRef = toRef(props, 'resetKey')

const {
  containerRef: filesRef,
  gridWin,
  visibleItems: visibleFiles,
  onScroll: onFilesScroll
} = useVirtualGrid(filesList, [resetRef])

function handleFileClick(file: ProjectAssetEntry): void {
  if (file.category === 'ui') emit('openFile', file.filePath)
}

function onFileDragStart(file: ProjectAssetEntry, e: DragEvent): void {
  if (!e.dataTransfer) return
  const payload: AgentDragFilePayload = {
    name: file.name,
    relativePath: file.relativePath,
    filePath: file.filePath,
    category: file.category
  }
  e.dataTransfer.setData(AGENT_FILE_DRAG_MIME, JSON.stringify(payload))
  e.dataTransfer.setData('text/plain', file.relativePath)
  e.dataTransfer.effectAllowed = 'copy'
}
</script>

<template>
  <div ref="filesRef" class="drawer__files-wrap" @scroll.passive="onFilesScroll">
    <div
      v-if="files.length > 0"
      class="drawer__files"
      :style="{
        gridTemplateColumns: `repeat(${gridWin.cols}, minmax(0, 1fr))`,
        paddingTop: `${gridWin.topPad + 8}px`,
        paddingBottom: `${gridWin.bottomPad + 8}px`
      }"
    >
      <NTooltip v-for="file in visibleFiles" :key="file.filePath" placement="top" :delay="450">
        <template #trigger>
          <button
            type="button"
            class="file-tile"
            :class="{
              'file-tile--ui': file.category === 'ui',
              'file-tile--active': activeFilePath === file.filePath
            }"
            draggable="true"
            @dragstart="(e) => onFileDragStart(file, e)"
            @click="handleFileClick(file)"
            @contextmenu.prevent="(e) => emit('contextMenu', file, e)"
          >
            <component
              :is="CATEGORY_ICONS[file.category]"
              :size="15"
              class="file-tile__icon"
              :style="{ color: CATEGORY_ICON_COLOR[file.category] }"
            />
            <div class="file-tile__meta">
              <span class="file-tile__name">{{ file.name }}</span>
              <span class="file-tile__path">{{ file.relativePath }}</span>
            </div>
          </button>
        </template>
        {{ file.category === 'ui' ? t('studioEditor.drawer.openUiHint') : file.relativePath }}
      </NTooltip>
    </div>
    <p v-else class="drawer__empty">
      {{ t('studioEditor.drawer.noFiles') }}
    </p>
  </div>
</template>

<style scoped>
.drawer__files-wrap {
  flex: 1;
  min-width: 0;
  overflow-y: auto;
}
.drawer__files {
  padding: 0 10px;
  display: grid;
  align-content: start;
  gap: 8px;
}
.file-tile {
  height: 52px;
  padding: 0 10px;
  border: 1px solid var(--nw-border);
  border-radius: var(--nw-radius-sm);
  background: var(--nw-bg-raised);
  display: flex;
  align-items: center;
  gap: 10px;
  text-align: left;
  cursor: pointer;
  min-width: 0;
  transition:
    border-color var(--nw-dur-fast) var(--nw-ease),
    background-color var(--nw-dur-fast) var(--nw-ease),
    transform var(--nw-dur-fast) var(--nw-ease);
}
.file-tile:hover {
  transform: translateY(-1px);
}
.file-tile:active {
  transform: scale(0.985);
}
.file-tile:hover,
.file-tile--active {
  border-color: var(--nw-primary);
}
.file-tile--active {
  background: color-mix(in srgb, var(--nw-primary) 10%, var(--nw-bg-raised));
}
.file-tile__icon {
  flex-shrink: 0;
}
.file-tile__meta {
  display: flex;
  flex-direction: column;
  min-width: 0;
  flex: 1;
  gap: 1px;
}
.file-tile__name,
.file-tile__path {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.file-tile__name {
  font-size: var(--nw-fs-sm);
  font-weight: 500;
  color: var(--nw-text);
}
.file-tile__path {
  font-family: var(--nw-mono);
  font-size: var(--nw-fs-xs);
  color: var(--nw-text-3);
}
.drawer__empty {
  margin: 0;
  padding: var(--nw-sp-3);
  color: var(--nw-text-3);
  font-size: var(--nw-fs-xs);
  grid-column: 1 / -1;
}
</style>
