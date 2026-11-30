<script setup lang="ts">
/** 编辑页主体：左侧分区导航与操作区、分区卡片（独立滚动）与提审弹窗。 */
import { onMounted, provide, reactive, type Component } from 'vue'
import { useI18n } from 'vue-i18n'
import { NAlert, NButton } from 'naive-ui'
import { useSessionStore } from '../../../../stores/session.store'
import ApplyReviewDialog from '../../../../domains/listing/dialogs/ApplyReviewDialog.vue'
import { useEditorSave } from '../composables/use-editor-save'
import { provideEditorState } from '../composables/use-editor-state'
import { PROJECT_LINK } from '../composables/project-link-key'
import { useProjectLink } from '../composables/use-project-link'
import { useReview } from '../composables/use-review'
import { useSectionNav } from '../composables/use-section-nav'
import { useSections } from '../composables/use-sections'
import type { EditorEnv, EditorForm, Variant } from '../model/form'
import type { ProjectLink } from '../model/project-link'
import type { SectionId } from '../model/validate'
import BasicSection from './basic/BasicSection.vue'
import DetailSection from './detail/DetailSection.vue'
import GuideSection from './detail/GuideSection.vue'
import OnlineSection from './detail/OnlineSection.vue'
import SummarySection from './detail/SummarySection.vue'
import ImagesSection from './media/ImagesSection.vue'
import MediaPlaceholder from './media/MediaPlaceholder.vue'
import VideoSection from './media/VideoSection.vue'
import PriceSection from './price/PriceSection.vue'
import ResourceSection from './resource/ResourceSection.vue'
import ActionBar from './shell/ActionBar.vue'
import EditorHeader from './shell/EditorHeader.vue'
import ReviewConflict from './shell/ReviewConflict.vue'
import SectionCard from './shell/SectionCard.vue'
import SectionNav from './shell/SectionNav.vue'

const props = defineProps<{ env: EditorEnv; initial: EditorForm; link: ProjectLink | null }>()
const emit = defineEmits<{ variant: [value: Variant] }>()
const { t } = useI18n()

const SECTIONS: Readonly<Record<SectionId, Component>> = {
  basic: BasicSection,
  price: PriceSection,
  detail: DetailSection,
  guide: GuideSection,
  summary: SummarySection,
  online: OnlineSection,
  resource: ResourceSection,
  images: ImagesSection,
  video: VideoSection
}

const state = provideEditorState(props.env, reactive(props.initial), props.link)
const { ids, sections, invalid } = useSections(state)
const nav = useSectionNav(ids)
const linked = useProjectLink(state)
provide(PROJECT_LINK, linked)
const back = linked.back
const review = useReview(state, back)
// 保存期间切换了账号：外壳已换回列表页，关联项目、提审与跳转都不再以新账号进行
const session = useSessionStore()
const accountId = session.view?.activeId
const sameAccount = (): boolean => session.view?.activeId === accountId
const saver = useEditorSave(state, {
  order: ids,
  scrollTo: nav.scrollTo,
  onSubmitted: (itemId) => sameAccount() && void review.open(itemId),
  onSaved: () => sameAccount() && void linked.afterSave(),
  onCreated: (itemId) => (sameAccount() ? linked.bind(itemId) : Promise.resolve())
})

// 推送：进入后立即把项目打包上传，放进资源包位置等待确认保存
onMounted(() => props.link?.autoPack && void linked.pack())
</script>

<template>
  <div class="page">
    <EditorHeader @variant="(v: Variant) => emit('variant', v)" />
    <div
      v-if="(link && link.total > 1) || (link?.autoPack && env.item?.status === 'online')"
      class="page__alerts"
    >
      <NAlert v-if="link && link.total > 1" type="info" :show-icon="false">
        <div class="queue">
          <span>{{
            t('editor.project.queue', { n: link.total - link.queue.length, total: link.total })
          }}</span>
          <NButton size="small" text type="primary" @click="linked.skip">
            {{ t(link.queue.length ? 'editor.project.skip' : 'editor.project.skipLast') }}
          </NButton>
        </div>
      </NAlert>
      <NAlert
        v-if="link?.autoPack && env.item?.status === 'online'"
        type="warning"
        :show-icon="false"
      >
        {{
          t(
            link.selfTestAfterSave
              ? 'editor.project.onlinePushSelfTest'
              : 'editor.project.onlinePush'
          )
        }}
      </NAlert>
    </div>
    <div class="page__body">
      <SectionNav
        :sections="sections"
        :active="nav.active.value"
        :invalid="invalid"
        @select="nav.scrollTo"
      >
        <template #footer>
          <ActionBar
            :busy="saver.busy.value"
            @back="back"
            @save="saver.save"
            @submit="saver.submit"
          />
        </template>
      </SectionNav>
      <TransitionGroup name="nw-fade" tag="div" class="page__sections">
        <SectionCard
          v-for="(s, i) in sections"
          :key="s.id"
          :ref="(el: unknown) => nav.register(s.id, (el as { $el?: unknown } | null)?.$el)"
          :title="s.title"
          :index="i"
          :invalid="invalid.has(s.id)"
        >
          <template v-if="s.id === 'images' || s.id === 'video'" #extra>
            <MediaPlaceholder :kind="s.id === 'images' ? 'images' : 'video'" />
          </template>
          <component :is="SECTIONS[s.id]" />
        </SectionCard>
      </TransitionGroup>
    </div>
    <ApplyReviewDialog
      :name="review.target.value?.name ?? null"
      :busy="review.busy.value"
      @close="review.target.value = null"
      @confirm="(text: string) => review.submit(text)"
    >
      <ReviewConflict
        v-if="review.conflictVisible()"
        v-model:notify="review.notify.value"
        :scopes="review.scopes.value"
        @update:scopes="review.updateScopes"
      />
    </ApplyReviewDialog>
  </div>
</template>

<style scoped>
.page {
  display: flex;
  flex-direction: column;
  gap: var(--nw-sp-4);
  height: 100%;
}

.page__alerts {
  display: grid;
  gap: var(--nw-sp-2);
  flex: none;
}

.queue {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--nw-sp-3);
}

.page__body {
  display: grid;
  grid-template-columns: 180px minmax(0, 1fr);
  gap: var(--nw-sp-5);
  flex: 1;
  min-height: 0;
}

/* 只有表单区滚动：左侧导航与操作区始终可见 */
.page__sections {
  display: grid;
  align-content: start;
  gap: var(--nw-sp-4);
  min-width: 0;
  min-height: 0;
  overflow-y: auto;
  padding-right: var(--nw-sp-2);
  padding-bottom: var(--nw-sp-6);
}
</style>
