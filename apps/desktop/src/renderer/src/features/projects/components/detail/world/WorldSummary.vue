<script setup lang="ts">
/** 概览里的世界（只读）：世界名称、游戏模式、世界类型、版本与启用的包数量。 */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import type { WorldInfoView } from '../../../../../../../shared/dto/projects'
import InfoRow from '../../../../../components/base/InfoRow.vue'
import InfoRows from '../../../../../components/base/InfoRows.vue'
import { choiceKey, type WorldChoice } from '../../create/world-settings'

const props = defineProps<{ world: WorldInfoView }>()
const { t, te } = useI18n()

const level = computed(() => props.world.level)
const unknown = computed(() => t('projects.info.world.unknown'))
// 未知的编号原样显示
const named = (choice: WorldChoice, value: number | null): string => {
  if (value === null) return unknown.value
  const key = choiceKey(choice, value)
  return te(key) ? t(key) : String(value)
}
</script>

<template>
  <InfoRows>
    <InfoRow :label="t('projects.info.world.levelName')">
      {{ world.levelName ?? level?.name ?? unknown }}
    </InfoRow>
    <template v-if="level">
      <InfoRow :label="t('projects.info.world.gameType')">
        {{ named('gameType', level.gameType) }}
      </InfoRow>
      <InfoRow :label="t('projects.info.world.generator')">
        {{ named('generator', level.generator) }}
      </InfoRow>
      <InfoRow :label="t('projects.info.world.version')">
        <span class="mono">{{ level.lastOpenedWith ?? unknown }}</span>
      </InfoRow>
    </template>
    <InfoRow v-else :label="t('projects.info.world.levelDat')">
      <span class="muted">{{ t('projects.info.world.levelDatUnreadable') }}</span>
    </InfoRow>
    <InfoRow :label="t('projects.info.world.packs')">
      {{ t('projects.info.world.packCount', { n: world.packs.length }) }}
    </InfoRow>
  </InfoRows>
</template>

<style scoped>
.mono {
  font-family: var(--nw-mono);
}

.muted {
  color: var(--nw-text-3);
}
</style>
