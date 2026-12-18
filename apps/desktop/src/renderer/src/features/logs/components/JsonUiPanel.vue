<script setup lang="ts">
/**
 * JSON UI 检查：选择界面，从它的根控件（原版界面的候选根与模组自定义界面）逐层展开，
 * 选中控件查看类型、尺寸位置、布局与文本（MCDK 的 jsonui_debugger）。
 */
import { computed, h, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton, NSelect, NTree, type TreeOption } from 'naive-ui'
import { RefreshCw } from 'lucide-vue-next'
import { isOk, type Result } from '@workbench/shared'
import type { JsonUiNode } from '../../../../../shared/dto/logs'
import { useRequest } from '../../../composables/use-request'
import { logsApi } from '../logs-api'

const props = defineProps<{
  sourceId: string | null
  /** 不能检查的原因（实例还没进入存档）；可以时为 null。 */
  blocked: string | null
}>()
const { t } = useI18n()
const { failureText } = useRequest()

const screens = ref<string[]>([])
const screen = ref<string | null>(null)
const nodes = ref<TreeOption[]>([])
/** 选中的界面没有找到根控件。 */
const noRoots = ref(false)
const detail = ref('')
const error = ref<string | null>(null)
const loading = ref(false)
const screenOptions = computed(() => screens.value.map((s) => ({ label: s, value: s })))

/** 调用一次调试器；失败时记下原因，结果为 null。 */
async function request<T>(call: (sourceId: string) => Promise<Result<T>>): Promise<T | null> {
  if (!props.sourceId || props.blocked) return null
  const done = await call(props.sourceId)
  error.value = isOk(done) ? null : failureText(done)
  return isOk(done) ? done.value : null
}

let screensGen = 0
let selectGen = 0

async function loadScreens(): Promise<void> {
  const current = ++screensGen
  loading.value = true
  try {
    const listed = await request(logsApi.jsonUiScreens)
    if (current !== screensGen || !listed) return
    screens.value = [...listed.screens]
    screen.value = listed.top ?? screens.value[0] ?? null
  } finally {
    if (current === screensGen) loading.value = false
  }
}

/** 树节点：子控件数为 0 时是叶子；类型显示在名称右侧。 */
const optionOf = (n: JsonUiNode): TreeOption => ({
  key: n.path,
  label: n.name,
  isLeaf: n.childCount === 0,
  suffix: n.type ? () => h('span', { class: 'ui__type' }, n.type ?? '') : undefined
})

async function onLoad(node: TreeOption): Promise<void> {
  const current = screen.value
  if (!current) return
  const listed = await request((id) => logsApi.jsonUiChildren(id, current, String(node.key)))
  if (screen.value !== current) return
  node.children = (listed?.nodes ?? []).map(optionOf)
  if (node.children.length === 0) node.isLeaf = true
}

async function select(keys: (string | number)[]): Promise<void> {
  const path = keys[0]
  const current = screen.value
  const gen = ++selectGen
  if (path === undefined || !current) return
  const text = await request((id) => logsApi.jsonUiNode(id, current, String(path)))
  if (gen === selectGen && screen.value === current) detail.value = text ?? ''
}

watch(screen, async (current) => {
  nodes.value = []
  detail.value = ''
  noRoots.value = false
  if (!current) return
  const roots = await request((id) => logsApi.jsonUiRoots(id, current))
  if (screen.value !== current || !roots) return
  nodes.value = roots.map(optionOf)
  noRoots.value = roots.length === 0
})
watch(
  () => props.blocked,
  (now, before) => {
    if (before && !now) void loadScreens()
  }
)
onMounted(loadScreens)
</script>

<template>
  <div class="ui">
    <div class="ui__row">
      <NSelect
        v-model:value="screen"
        size="small"
        :options="screenOptions"
        :placeholder="t('logs.ui.pickScreen')"
        :disabled="blocked !== null"
      />
      <NButton size="small" :loading="loading" :disabled="blocked !== null" @click="loadScreens">
        <template #icon><RefreshCw :size="13" /></template>
        {{ t('logs.ui.refresh') }}
      </NButton>
    </div>
    <p v-if="blocked || error" class="ui__hint" :class="{ 'is-error': error }">
      {{ error ?? blocked }}
    </p>
    <p v-else-if="noRoots" class="ui__hint">{{ t('logs.ui.noRoots') }}</p>
    <p v-else class="ui__hint">{{ t('logs.ui.intro') }}</p>
    <div class="ui__body">
      <NTree
        class="ui__tree"
        block-line
        remote
        :data="nodes"
        :on-load="onLoad"
        @update:selected-keys="select"
      />
      <pre v-if="detail" class="ui__detail nw-selectable">{{ detail }}</pre>
    </div>
  </div>
</template>

<style scoped>
.ui {
  display: grid;
  grid-template-rows: auto auto minmax(0, 1fr);
  gap: var(--nw-sp-2);
  min-height: 0;
  padding: 0 var(--nw-sp-3) var(--nw-sp-3);
}

.ui__row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: var(--nw-sp-2);
}

.ui__hint {
  margin: 0;
  color: var(--nw-text-3);
  font-size: var(--nw-fs-xs);
}

.ui__hint.is-error {
  color: var(--nw-error);
}

.ui__body {
  display: grid;
  grid-template-rows: minmax(0, 1fr) auto;
  gap: var(--nw-sp-2);
  min-height: 0;
}

.ui__tree {
  min-height: 0;
  overflow: auto;
  font-family: var(--nw-mono);
  font-size: var(--nw-fs-sm);
}

.ui__tree :deep(.ui__type) {
  color: var(--nw-text-3);
  font-size: var(--nw-fs-xs);
}

.ui__detail {
  max-height: 260px;
  margin: 0;
  padding: var(--nw-sp-2);
  overflow: auto;
  border: 1px solid var(--nw-border);
  border-radius: var(--nw-radius-md);
  background: var(--nw-bg-panel);
  font-family: var(--nw-mono);
  font-size: var(--nw-fs-xs);
  white-space: pre-wrap;
  word-break: break-all;
}
</style>
