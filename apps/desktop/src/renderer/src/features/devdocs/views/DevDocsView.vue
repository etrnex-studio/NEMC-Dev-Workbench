<script setup lang="ts">
/**
 * 开发文档：上方部分切换、面包屑与搜索，左侧目录，正文与本页小节；占满可用宽度；Ctrl+F 页内查找。
 * 全文搜索的结果显示在正文区（docs/architecture/devdocs.md）。
 */
import { computed, nextTick, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { NBreadcrumb, NBreadcrumbItem, NButton, NSpin, NTab, NTabs } from 'naive-ui'
import { Star } from 'lucide-vue-next'
import type { DocTextHit, DocTextResult } from '../../../../../shared/dto/devdocs'
import EmptyState from '../../../components/base/EmptyState.vue'
import PageLayout from '../../../layouts/PageLayout.vue'
import DocArticle from '../components/DocArticle.vue'
import DocFavorites from '../components/DocFavorites.vue'
import DocSearch from '../components/DocSearch.vue'
import DocTextResults from '../components/DocTextResults.vue'
import DocToc from '../components/DocToc.vue'
import DocTree from '../components/DocTree.vue'
import DocWelcome from '../components/DocWelcome.vue'
import FindBar from '../components/FindBar.vue'
import { useDocs } from '../composables/use-docs'
import { useFavorites } from '../composables/use-favorites'
import { useFindInPage } from '../composables/use-find-in-page'
import { useTextSearch } from '../composables/use-text-search'
import { devdocsApi } from '../devdocs-api'
import { classifyLink, DOCS_LEGACY_SECTIONS, DOCS_NEW_SECTIONS } from '../markdown/links'
import type { DocHit } from '../markdown/search'
import { slugify } from '../markdown/slugify'
import { trailOf } from '../markdown/tree'

const { t } = useI18n()
const docs = useDocs()
const favorites = useFavorites(docs)
const showFavorites = ref(false)
const scroller = ref<HTMLElement | null>(null)
const active = ref<string | null>(null)
const findBar = ref<InstanceType<typeof FindBar> | null>(null)
const find = useFindInPage(scroller, () => void findBar.value?.focus())
const textSearch = useTextSearch(docs.section, docs.textQuery)

const tree = computed(() => docs.catalog.value?.tree ?? [])
const visibleSections = computed(() =>
  docs.source.value === 'newdev' ? DOCS_NEW_SECTIONS : DOCS_LEGACY_SECTIONS
)
const trail = computed(() => trailOf(tree.value, docs.currentPath.value))
const crumbs = computed(() => trail.value.map((n) => n.title))
const children = computed(() => trail.value.at(-1)?.children ?? [])
const sectionLabel = computed(() => t(`devdocs.sections.${docs.section.value}`))
const error = computed(() => docs.catalogError.value ?? docs.pageError.value)

function jump(id: string): void {
  const target = scroller.value?.querySelector(`[id="${CSS.escape(id)}"]`)
  target?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  active.value = id
}

// 换页后回到顶部；地址里带小节时跳到小节；从全文搜索打开时查找关键词并定位到那一处，否则在新内容里重新查找
watch(
  () => [docs.rendered.value, docs.anchor.value, docs.findTarget.value] as const,
  async ([rendered, anchor, target]) => {
    if (!rendered || docs.page.value?.path !== docs.currentPath.value) return
    await nextTick()
    if (anchor) jump(anchor)
    else scroller.value?.scrollTo({ top: 0 })
    if (target) find.search(target.text, target.occurrence - 1)
    else if (find.open.value) find.refresh()
  }
)

// 回到首页或进入搜索结果时关闭页内查找并回到顶部
watch(
  () => [docs.currentPath.value, docs.textQuery.value] as const,
  ([path]) => {
    if (path) return
    find.close()
    scroller.value?.scrollTo({ top: 0 })
  }
)

function openHit(hit: DocHit): void {
  docs.open({ path: hit.path, anchor: hit.heading ? slugify(hit.heading) : null })
}

function openResult(result: DocTextResult, hit: DocTextHit | undefined): void {
  const text = textSearch.view.value?.keyword ?? ''
  docs.open({ ...result, find: { text, occurrence: hit?.occurrence ?? 1 } })
}

function onLink(href: string): void {
  const link = classifyLink(href)
  if (link?.kind === 'anchor') return jump(link.anchor)
  if (link?.kind === 'doc') return docs.open(link)
  if (link?.kind === 'external') void devdocsApi.openExternal(link.url)
}

/** 记下滚动位置之上最后一个标题，用来在小节列表中高亮。 */
function onScroll(): void {
  const top = scroller.value?.getBoundingClientRect().top ?? 0
  const passed = (docs.rendered.value?.headings ?? []).filter((h) => {
    const el = scroller.value?.querySelector(`[id="${CSS.escape(h.id)}"]`)
    return el && el.getBoundingClientRect().top - top < 80
  })
  active.value = passed.at(-1)?.id ?? null
}
</script>

<template>
  <PageLayout fill wide>
    <div class="docs">
      <header class="docs__bar">
        <NTabs
          type="segment"
          size="small"
          class="docs__source"
          :value="docs.source.value"
          @update:value="docs.switchSource"
        >
          <NTab name="newdev">{{ t('devdocs.sources.newdev') }}</NTab>
          <NTab name="legacy">{{ t('devdocs.sources.legacy') }}</NTab>
        </NTabs>
        <NTabs
          type="segment"
          size="small"
          class="docs__sections"
          :value="docs.section.value"
          @update:value="docs.switchSection"
        >
          <NTab v-for="s in visibleSections" :key="s" :name="s">
            {{ t(`devdocs.sections.${s}`) }}
          </NTab>
        </NTabs>
        <NBreadcrumb class="docs__crumbs">
          <NBreadcrumbItem :clickable="false">{{ sectionLabel }}</NBreadcrumbItem>
          <NBreadcrumbItem v-for="(crumb, i) in crumbs" :key="i" :clickable="false">
            {{ crumb }}
          </NBreadcrumbItem>
        </NBreadcrumb>
        <NButton
          size="small"
          :secondary="showFavorites"
          :quaternary="!showFavorites"
          @click="showFavorites = !showFavorites"
        >
          <template #icon><Star :size="14" /></template>
          {{ t('devdocs.favorites.title', { count: favorites.count.value }) }}
        </NButton>
        <DocSearch
          :pages="docs.catalog.value?.pages ?? []"
          :section-label="sectionLabel"
          @open="openHit"
          @search="docs.searchText"
        />
      </header>
      <Transition name="nw-fade">
        <DocFavorites
          v-if="showFavorites"
          :items="favorites.items.value"
          :current="docs.currentPath.value"
          :current-section="docs.section.value"
          @open="(f) => docs.open({ section: f.section, path: f.path })"
          @remove="(f) => favorites.toggle(f.section, f.path, false)"
        />
      </Transition>
      <div class="docs__main">
        <aside class="docs__tree">
          <NSpin :show="docs.loading.value" class="docs__tree-spin">
            <DocTree
              :tree="tree"
              :current="docs.currentPath.value"
              @open="(path: string) => docs.open({ path })"
            />
          </NSpin>
        </aside>
        <section class="docs__content">
          <FindBar
            ref="findBar"
            v-model:query="find.query.value"
            :open="find.open.value"
            :count="find.count.value"
            :index="find.index.value"
            @next="find.next"
            @previous="find.previous"
            @close="find.close"
          />
          <div ref="scroller" class="docs__scroll" @scroll.passive="onScroll">
            <DocTextResults
              v-if="docs.textQuery.value && !docs.currentPath.value"
              :keyword="docs.textQuery.value"
              :section-label="sectionLabel"
              :view="textSearch.view.value"
              :loading="textSearch.loading.value"
              :error="textSearch.error.value"
              @open="openResult"
              @source="(url: string) => devdocsApi.openExternal(url)"
              @retry="textSearch.retry"
              @close="docs.closeSearch"
            />
            <EmptyState v-else-if="error" :title="t('devdocs.failed')" :description="error">
              <template #action>
                <NButton size="small" @click="docs.retry">{{ t('devdocs.retry') }}</NButton>
              </template>
            </EmptyState>
            <DocWelcome
              v-else-if="docs.catalog.value && !docs.currentPath.value"
              :section-label="sectionLabel"
              :page-count="docs.catalog.value.pages.length"
              :favorites="favorites.inSection.value"
              @open="(path: string) => docs.open({ path })"
            />
            <NSpin v-else :show="docs.pageLoading.value" class="docs__spin">
              <DocArticle
                v-if="docs.page.value && docs.rendered.value"
                :page="docs.page.value"
                :rendered="docs.rendered.value"
                :updated="docs.catalog.value?.updated ?? false"
                :children="children"
                :favorite="favorites.current.value"
                @link="onLink"
                @open="(path: string) => docs.open({ path })"
                @favorite="favorites.toggleCurrent"
                @source="(url: string) => devdocsApi.openExternal(url)"
              />
            </NSpin>
          </div>
          <DocToc
            v-if="docs.currentPath.value"
            :headings="docs.rendered.value?.headings ?? []"
            :active="active"
            @jump="jump"
          />
        </section>
      </div>
    </div>
  </PageLayout>
</template>

<style scoped>
.docs {
  display: flex;
  flex-direction: column;
  gap: var(--nw-sp-3);
  height: 100%;
}

.docs__bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--nw-sp-3);
}

.docs__source,
.docs__sections {
  /* NTabs 默认占满一行，这里只占自身宽度，给面包屑与搜索留位置 */
  flex: none;
  width: auto;
}

.docs__crumbs {
  flex: 1 1 160px;
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
}

.docs__main {
  flex: 1;
  display: grid;
  grid-template-columns: 280px minmax(0, 1fr);
  min-height: 0;
  border: 1px solid var(--nw-border);
  border-radius: var(--nw-radius-lg);
  background: var(--nw-bg-raised);
  overflow: hidden;
}

.docs__tree {
  display: flex;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
  padding: var(--nw-sp-3);
  border-right: 1px solid var(--nw-border);
}

.docs__tree-spin,
.docs__tree-spin :deep(.n-spin-content) {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-width: 0;
  min-height: 0;
}

.docs__tree-spin :deep(.tree) {
  flex: 1;
}

.docs__content {
  position: relative;
  min-height: 0;
}

.docs__scroll {
  height: 100%;
  overflow-y: auto;
}

.docs__spin {
  min-height: 240px;
}
</style>
