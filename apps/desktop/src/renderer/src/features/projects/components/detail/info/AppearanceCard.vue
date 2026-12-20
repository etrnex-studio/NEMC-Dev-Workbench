<script setup lang="ts">
/** 封面与背景：左侧是项目卡片上的样子，右侧是当前设置与“更换封面 / 更换背景”（与更多菜单同一组选项）。 */
import { toRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton, NCard, NDescriptions, NDescriptionsItem, NDropdown } from 'naive-ui'
import { ChevronDown } from 'lucide-vue-next'
import type { ProjectDetail } from '../../../../../../../shared/dto/projects'
import { useAppearanceMenu } from '../../../composables/use-appearance-menu'
import CardCover from '../../card/CardCover.vue'
import CardTitle from '../../../../../components/base/CardTitle.vue'

const props = defineProps<{ project: ProjectDetail }>()
const emit = defineEmits<{ changed: [detail: ProjectDetail] }>()
const { t } = useI18n()
const looks = useAppearanceMenu(toRef(props, 'project'), (next) => emit('changed', next))
</script>

<template>
  <NCard>
    <template #header>
      <CardTitle
        :title="t('projects.info.appearance.title')"
        :help="`${t('projects.info.appearance.desc')}\n${t('projects.info.appearance.hint')}`"
      />
    </template>
    <div class="body">
      <Transition name="nw-fade" mode="out-in">
        <div
          :key="`${project.iconUrl.length}:${project.coverPreset}:${project.backgroundUrl.length}`"
          class="preview"
        >
          <CardCover
            :icon-url="project.iconUrl"
            :name="project.name"
            :type="project.type"
            :preset="project.coverPreset"
            :background-url="project.backgroundUrl"
          />
        </div>
      </Transition>
      <div class="side">
        <NDescriptions :column="1" label-placement="left" size="small">
          <NDescriptionsItem :label="t('projects.info.appearance.cover')">
            {{ t(`projects.info.appearance.covers.${project.appearance.cover}`) }}
          </NDescriptionsItem>
          <NDescriptionsItem :label="t('projects.info.appearance.background')">
            {{ t(`projects.info.appearance.backgrounds.${project.appearance.background}`) }}
          </NDescriptionsItem>
        </NDescriptions>
        <div class="actions">
          <NDropdown
            trigger="click"
            :options="looks.cover.value"
            @select="looks.select"
            @update:show="(show: boolean) => show && looks.loadBriefs()"
          >
            <NButton size="small" :loading="looks.busy.value">
              {{ t('projects.info.appearance.changeCover') }}
              <template #icon><ChevronDown :size="14" /></template>
            </NButton>
          </NDropdown>
          <NDropdown
            trigger="click"
            :options="looks.background.value"
            @select="looks.select"
            @update:show="(show: boolean) => show && looks.loadBriefs()"
          >
            <NButton size="small" :disabled="looks.busy.value">
              {{ t('projects.info.appearance.changeBackground') }}
              <template #icon><ChevronDown :size="14" /></template>
            </NButton>
          </NDropdown>
        </div>
      </div>
    </div>
  </NCard>
</template>

<style scoped>
.desc,
.hint {
  margin: 0 0 var(--nw-sp-3);
  font-size: var(--nw-fs-sm);
  color: var(--nw-text-3);
}

.hint {
  margin: 0;
}

.body {
  display: grid;
  grid-template-columns: 320px minmax(0, 1fr);
  gap: var(--nw-sp-4);
  align-items: start;
}

.preview {
  overflow: hidden;
  border: 1px solid var(--nw-border);
  border-radius: var(--nw-radius-lg);
  aspect-ratio: 16 / 8;
}

.side {
  display: grid;
  gap: var(--nw-sp-3);
}

.actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--nw-sp-2);
}
</style>
