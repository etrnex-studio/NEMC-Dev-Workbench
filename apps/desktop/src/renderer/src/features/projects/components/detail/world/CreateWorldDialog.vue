<script setup lang="ts">
/** 给还没有世界的地图或联机大厅创建世界：世界设置，并列出要移进 behavior_packs/、resource_packs/ 的包。 */
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { NAlert, NButton, NForm, NFormItem } from 'naive-ui'
import type { ProjectPackView, WorldSettingsInput } from '../../../../../../../shared/dto/projects'
import AppDialog from '../../../../../components/base/AppDialog.vue'
import WorldSettingsFields from '../../create/WorldSettingsFields.vue'
import {
  blankWorldSettings,
  seedValid,
  toWorldSettings,
  type WorldSettingsForm
} from '../../create/world-settings'
import { packMoves } from '../info/pack-layout'

const props = defineProps<{ show: boolean; busy: boolean; packs: readonly ProjectPackView[] }>()
const emit = defineEmits<{ close: []; submit: [settings: WorldSettingsInput] }>()
const { t } = useI18n()
const settings = ref<WorldSettingsForm>(blankWorldSettings())

watch(
  () => props.show,
  (show) => show && (settings.value = blankWorldSettings())
)

const moves = computed(() => packMoves(props.packs))
/** 项目根本身就是包时没法移进容器（主进程同样拒绝）。 */
const atRoot = computed(() => props.packs.some((p) => p.path === '.'))
const valid = computed(() => seedValid(settings.value.seed) && !atRoot.value)

function submit(): void {
  if (valid.value && !props.busy) emit('submit', toWorldSettings(settings.value))
}
</script>

<template>
  <AppDialog
    :show="show"
    :title="t('projects.info.world.createTitle')"
    size="md"
    :mask-closable="false"
    @close="emit('close')"
  >
    <div class="body">
      <p class="lead">{{ t('projects.info.world.createLead') }}</p>
      <NForm label-placement="top">
        <WorldSettingsFields v-model="settings" />
        <NFormItem :label="t('projects.info.world.moves')" :show-feedback="false">
          <NAlert v-if="atRoot" type="warning" :show-icon="false" class="grow">
            {{ t('projects.info.world.packAtRoot') }}
          </NAlert>
          <span v-else-if="!moves.length" class="muted">{{
            t('projects.info.world.noMoves')
          }}</span>
          <ul v-else class="moves">
            <li v-for="m in moves" :key="m.from" class="mono">
              {{ t('projects.info.world.move', { from: m.from, to: m.to }) }}
            </li>
          </ul>
        </NFormItem>
      </NForm>
    </div>
    <template #action>
      <div class="actions">
        <NButton :disabled="busy" @click="emit('close')">{{ t('common.cancel') }}</NButton>
        <NButton type="primary" :disabled="!valid" :loading="busy" @click="submit">
          {{ t('projects.info.world.create') }}
        </NButton>
      </div>
    </template>
  </AppDialog>
</template>

<style scoped>
.body {
  display: grid;
  gap: var(--nw-sp-3);
}

.lead {
  margin: 0;
  color: var(--nw-text-2);
}

.grow {
  flex: 1;
}

.muted {
  color: var(--nw-text-3);
}

.moves {
  display: grid;
  gap: var(--nw-sp-1);
  margin: 0;
  padding: 0;
  list-style: none;
}

.mono {
  font-family: var(--nw-mono);
  font-size: var(--nw-fs-sm);
  overflow-wrap: anywhere;
}

.actions {
  display: flex;
  justify-content: flex-end;
  gap: var(--nw-sp-2);
}
</style>
