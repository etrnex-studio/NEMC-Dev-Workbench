<script setup lang="ts">
/**
 * 概览：默认版本、更新（到 MC Studio 检查）、官方工作站目录（怎样找到的放在提示里）、
 * 用户添加的目录与启动参数；各行对齐，补充说明进帮助提示。
 */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton, NCard, NTag } from 'naive-ui'
import type { DevPacksOverview } from '../../../../../shared/dto/devpacks'
import InfoRow from '../../../components/base/InfoRow.vue'
import InfoRows from '../../../components/base/InfoRows.vue'
import MarqueeText from '../../../components/base/MarqueeText.vue'
import LaunchArgsField from './LaunchArgsField.vue'

const props = defineProps<{ overview: DevPacksOverview; busy: boolean }>()
const emit = defineEmits<{
  removeDir: [path: string]
  resetDefault: []
  saveArgs: [args: string]
  openStudio: []
}>()
const { t } = useI18n()

const current = computed(() => props.overview.defaultVersion)
const mcstudio = computed(() => props.overview.sources.find((s) => s.kind === 'mcstudio') ?? null)
const custom = computed(() => props.overview.sources.filter((s) => s.kind === 'custom'))
</script>

<template>
  <NCard size="small" :title="t('devpacks.overview.title')">
    <InfoRows>
      <InfoRow
        :label="t('devpacks.overview.defaultVersion')"
        :hint="current && !current.explicit ? t('devpacks.overview.autoDesc') : undefined"
      >
        <template v-if="current">
          <span class="version">{{ current.version }}</span>
          <NButton
            v-if="current.explicit"
            text
            size="small"
            :disabled="busy"
            @click="emit('resetDefault')"
          >
            {{ t('devpacks.actions.resetDefault') }}
          </NButton>
          <NTag v-else size="small" :bordered="false">{{ t('devpacks.overview.auto') }}</NTag>
        </template>
        <span v-else class="muted">{{ t('devpacks.overview.noDefault') }}</span>
      </InfoRow>
      <InfoRow
        :label="t('devpacks.overview.updates')"
        :hint="overview.officialLatest ? undefined : t('devpacks.overview.officialUnknown')"
      >
        <span v-if="overview.officialLatest">
          {{ t('devpacks.overview.officialLatest') }}
          <span class="version">{{ overview.officialLatest }}</span>
        </span>
        <NButton
          text
          size="small"
          type="primary"
          :disabled="!overview.studioAvailable"
          @click="emit('openStudio')"
        >
          {{ t('devpacks.actions.checkInStudio') }}
        </NButton>
      </InfoRow>
      <InfoRow
        :label="t('devpacks.overview.mcstudio')"
        :path="mcstudio?.path ?? null"
        :hint="mcstudio ? t(`devpacks.overview.detectedBy.${mcstudio.detectedBy}`) : undefined"
      >
        <NTag v-if="mcstudio && !mcstudio.present" size="small" type="warning" :bordered="false">
          {{ t('devpacks.overview.notDownloaded') }}
        </NTag>
        <span v-if="!mcstudio" class="muted">{{ t('devpacks.overview.mcstudioMissing') }}</span>
      </InfoRow>
      <InfoRow :label="t('devpacks.overview.userDirs')">
        <ul v-if="custom.length" class="dirs">
          <li v-for="dir in custom" :key="dir.path" class="dir">
            <MarqueeText class="path" :text="dir.path" :title="dir.path" />
            <NTag v-if="!dir.present" size="small" type="warning" :bordered="false">
              {{ t('devpacks.overview.dirMissing') }}
            </NTag>
            <NButton text size="small" :disabled="busy" @click="emit('removeDir', dir.path)">
              {{ t('devpacks.actions.removeDir') }}
            </NButton>
          </li>
        </ul>
        <span v-else class="muted">{{ t('devpacks.overview.noUserDirs') }}</span>
      </InfoRow>
      <InfoRow :label="t('devpacks.launchArgs.label')" :hint="t('devpacks.launchArgs.hint')">
        <LaunchArgsField
          :value="overview.launchArgs"
          :busy="busy"
          @save="emit('saveArgs', $event)"
        />
      </InfoRow>
    </InfoRows>
  </NCard>
</template>

<style scoped>
.version {
  font-family: var(--nw-mono);
  font-weight: 600;
  color: var(--nw-text);
}

.path {
  flex: 0 1 auto;
  min-width: 0;
  font-family: var(--nw-mono);
}

.muted {
  color: var(--nw-text-3);
}

.dirs {
  display: grid;
  flex: 1;
  gap: var(--nw-sp-1);
  min-width: 0;
  margin: 0;
  padding: 0;
  list-style: none;
}

.dir {
  display: flex;
  align-items: center;
  gap: var(--nw-sp-2);
  min-width: 0;
}
</style>
