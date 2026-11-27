<script setup lang="ts">
/**
 * 信息页的世界（只读部分与图标）：世界目录、版本、上次游玩、世界图标，以及世界启用的包（不属于项目的条目可以删掉）。
 * 行与上方的世界设置同在一个表单里，共用一列标签。
 */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton, NFormItem, NTag } from 'naive-ui'
import type { WorldInfoView, WorldPackView } from '../../../../../../../shared/dto/projects'
import MarqueeText from '../../../../../components/base/MarqueeText.vue'
import { formatDateTimeMin } from '../../../../../lib/date-format'
import { PACK_TONES } from '../../../labels'

const props = defineProps<{ world: WorldInfoView; busy: boolean }>()
const emit = defineEmits<{
  icon: [source: 'file' | 'cover']
  removeEntry: [entry: WorldPackView]
}>()
const { t } = useI18n()

const level = computed(() => props.world.level)
const dir = computed(() => (props.world.path === '.' ? './' : `${props.world.path ?? ''}/`))
</script>

<template>
  <div class="facts">
    <NFormItem :label="t('projects.info.world.dir')" :show-feedback="false">
      <div class="value">
        <MarqueeText class="mono grow" :text="dir" :title="dir" />
      </div>
    </NFormItem>
    <template v-if="level">
      <NFormItem :label="t('projects.info.world.lastOpenedWith')" :show-feedback="false">
        <div class="value">
          <span class="mono">{{ level.lastOpenedWith ?? t('projects.info.world.unknown') }}</span>
        </div>
      </NFormItem>
      <NFormItem :label="t('projects.info.world.minimumClient')" :show-feedback="false">
        <div class="value">
          <span class="mono">{{ level.minimumClient ?? t('projects.info.world.unknown') }}</span>
        </div>
      </NFormItem>
      <NFormItem :label="t('projects.info.world.lastPlayed')" :show-feedback="false">
        <div class="value">
          {{
            level.lastPlayed
              ? formatDateTimeMin(level.lastPlayed)
              : t('projects.info.world.neverPlayed')
          }}
        </div>
      </NFormItem>
    </template>
    <NFormItem :label="t('projects.info.world.icon')" :show-feedback="false">
      <div class="value">
        <span>{{
          t(world.hasIcon ? 'projects.info.world.iconYes' : 'projects.info.world.iconNo')
        }}</span>
        <NButton size="small" text type="primary" :disabled="busy" @click="emit('icon', 'file')">
          {{ t('projects.info.world.iconFile') }}
        </NButton>
        <NButton size="small" text type="primary" :disabled="busy" @click="emit('icon', 'cover')">
          {{ t('projects.info.world.iconCover') }}
        </NButton>
      </div>
    </NFormItem>
    <NFormItem :label="t('projects.info.world.packs')" :show-feedback="false">
      <div class="value">
        <span v-if="!world.packs.length" class="muted">{{ t('projects.info.world.noPacks') }}</span>
        <ul v-else class="packs">
          <li v-for="p in world.packs" :key="`${p.kind}:${p.uuid}`" class="packs__item">
            <NTag size="small" :bordered="false" :type="PACK_TONES[p.kind]">
              {{ t(`projects.packKinds.${p.kind}`) }}
            </NTag>
            <span v-if="p.name" class="packs__name">{{ p.name }}</span>
            <NTag v-else size="small" :bordered="false" type="warning">
              {{ t('projects.info.world.packNotInProject') }}
            </NTag>
            <span class="mono muted packs__id">{{ p.uuid }} · {{ p.version || '—' }}</span>
            <NButton
              v-if="p.name === null"
              size="small"
              text
              type="error"
              :disabled="busy"
              @click="emit('removeEntry', p)"
            >
              {{ t('projects.info.world.removeEntry') }}
            </NButton>
          </li>
        </ul>
      </div>
    </NFormItem>
  </div>
</template>

<style scoped>
.facts {
  display: grid;
  gap: var(--nw-sp-1);
}

.value {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--nw-sp-2);
  min-width: 0;
  width: 100%;
}

.grow {
  flex: 1 1 auto;
  min-width: 0;
}

.muted {
  color: var(--nw-text-3);
}

.mono {
  font-family: var(--nw-mono);
}

.packs {
  display: grid;
  margin: 0;
  padding: 0;
  list-style: none;
}

/* 每行与输入框等高，第一行和左侧标签对齐 */
.packs__item {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--nw-sp-2);
  min-width: 0;
  min-height: var(--n-blank-height);
}

.packs__name {
  color: var(--nw-text);
}

.packs__id {
  font-size: var(--nw-fs-xs);
  overflow-wrap: anywhere;
}
</style>
