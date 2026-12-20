<script setup lang="ts">
/** 包列表：类型、名称、版本、最低引擎版本与 UUID；登记计划与项目详情共用。 */
import { useI18n } from 'vue-i18n'
import { NTag } from 'naive-ui'
import type { ProjectPackView } from '../../../../../shared/dto/projects'
import { PACK_TONES } from '../labels'

defineProps<{ packs: readonly ProjectPackView[] }>()
const { t } = useI18n()
</script>

<template>
  <ul class="packs">
    <li v-for="pack in packs" :key="pack.path" class="pack">
      <NTag size="small" :bordered="false" :type="PACK_TONES[pack.kind]">
        {{ t(`projects.packKinds.${pack.kind}`) }}
      </NTag>
      <span class="pack__main nw-selectable">
        <span class="pack__name" :title="pack.name">{{ pack.name }}</span>
        <span class="pack__path" :title="pack.path">{{ pack.path }}</span>
        <span class="pack__uuid">{{ pack.uuid }}</span>
      </span>
      <span class="pack__side">
        <span class="pack__version">{{ pack.version }}</span>
        <span v-if="pack.minEngine" class="pack__engine">
          {{ t('projects.detail.packs.minEngine', { v: pack.minEngine }) }}
        </span>
      </span>
    </li>
  </ul>
</template>

<style scoped>
.packs {
  display: grid;
  gap: var(--nw-sp-2);
  margin: 0;
  padding: 0;
  list-style: none;
}

.pack {
  display: flex;
  align-items: flex-start;
  gap: var(--nw-sp-2);
  min-width: 0;
}

.pack__main {
  flex: 1;
  display: grid;
  gap: 2px;
  min-width: 0;
}

.pack__name {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.pack__path,
.pack__uuid,
.pack__version {
  font-family: var(--nw-mono);
  font-size: var(--nw-fs-xs);
  color: var(--nw-text-3);
}

.pack__path {
  color: var(--nw-text-2);
  overflow-wrap: anywhere;
}

.pack__uuid {
  overflow-wrap: anywhere;
}

.pack__side {
  flex: none;
  display: grid;
  justify-items: end;
  gap: 2px;
}

.pack__engine {
  color: var(--nw-text-3);
  font-size: var(--nw-fs-xs);
}

.pack__version {
  flex: none;
  font-size: var(--nw-fs-sm);
  color: var(--nw-text-2);
}
</style>
