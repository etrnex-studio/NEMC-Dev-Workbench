<script setup lang="ts">
/** 图片槽位的游戏内效果：悬停显示示意画面，已上传的图片放在对应位置。 */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { NPopover } from 'naive-ui'
import { Gamepad2 } from 'lucide-vue-next'
import GameMockup from '../../../../../components/domain/game-mockup/GameMockup.vue'
import { SLOT_MOCKUPS } from '../../../../../components/domain/game-mockup/game-mockups'

const props = defineProps<{ slotId: number | 'banner'; url: string }>()
const { t } = useI18n()
const target = computed(() => SLOT_MOCKUPS[props.slotId] ?? null)
</script>

<template>
  <NPopover v-if="target" trigger="hover" placement="right" :delay="150" :show-arrow="false">
    <template #trigger>
      <button type="button" class="mockup-link">
        <Gamepad2 :size="12" />{{ t('gameMockup.show') }}
      </button>
    </template>
    <div class="mockup-pop">
      <GameMockup :scene="target.scene">
        <template #[target.area]>
          <img v-if="url" :src="url" alt="" class="mockup-pop__img" />
        </template>
      </GameMockup>
    </div>
  </NPopover>
</template>

<style scoped>
.mockup-link {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 0;
  border: none;
  background: none;
  color: var(--nw-text-3);
  font: inherit;
  font-size: var(--nw-fs-xs);
  cursor: help;
  transition: color var(--nw-dur) var(--nw-ease);
}

.mockup-link:hover {
  color: var(--nw-primary);
}

.mockup-pop {
  width: 520px;
}

.mockup-pop__img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}
</style>
