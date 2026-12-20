<script setup lang="ts">
/** 插件安装与权限确认弹窗：展示清单预览、信任徽章、高危提醒并支持一步确认安装启用。 */
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import type { PluginPermission } from '@workbench/plugin-contract'
import { NAlert, NButton, NCheckbox, NTag } from 'naive-ui'
import type { PluginInstallPreview } from '../../../../../shared/dto/plugins'
import AppDialog from '../../../components/base/AppDialog.vue'
import InfoRow from '../../../components/base/InfoRow.vue'
import InfoRows from '../../../components/base/InfoRows.vue'
import PluginIcon from '../../../components/domain/PluginIcon.vue'
import { riskTagTone, trustTagTone } from '../composables/plugins-badges'

const props = defineProps<{
  preview: PluginInstallPreview | null
  busy: boolean
}>()

const emit = defineEmits<{
  close: []
  confirm: [enableNow: boolean, grantedPermissions: readonly PluginPermission[]]
}>()

const { t } = useI18n()
const selectedPerms = ref<PluginPermission[]>([])

watch(
  () => props.preview?.previewId,
  () => {
    selectedPerms.value = props.preview
      ? props.preview.permissions.map((item) => item.permission)
      : []
  },
  { immediate: true }
)

function togglePerm(perm: PluginPermission, checked: boolean): void {
  const next = new Set(selectedPerms.value)
  if (checked) next.add(perm)
  else next.delete(perm)
  selectedPerms.value = (props.preview?.permissions ?? [])
    .map((item) => item.permission)
    .filter((p) => next.has(p))
}

const highRiskReasons = computed(() => {
  if (!props.preview) return []
  const out: string[] = []
  const perms = new Set(props.preview.permissions.map((p) => p.permission))
  if (props.preview.hasMcdkDll) out.push(t('plugins.install.riskMcdkDll'))
  if (props.preview.hasSidecar) out.push(t('plugins.install.riskSidecar'))
  if (perms.has('testing:mcdk-execute')) out.push(t('plugins.install.riskExecuteCode'))
  if (perms.has('platform:write')) out.push(t('plugins.install.riskPlatformWrite'))
  if (perms.has('platform:publish')) out.push(t('plugins.install.riskPlatformPublish'))
  return out
})
</script>

<template>
  <AppDialog
    :show="Boolean(preview)"
    :title="preview?.isUpgrade ? t('plugins.install.upgradeTitle') : t('plugins.install.title')"
    size="md"
    :mask-closable="false"
    :closable="!busy"
    @close="emit('close')"
  >
    <div v-if="preview" class="install-body">
      <div class="install-head">
        <PluginIcon
          :plugin-id="preview.manifest.id"
          :name="preview.manifest.name"
          :icon="preview.icon"
          :size="48"
        />
        <div class="install-head__info">
          <div class="install-head__title">
            <span>{{ preview.manifest.name }}</span>
            <NTag size="small" :bordered="false" :type="trustTagTone(preview.trustLevel)">
              {{ t(`plugins.trust.${preview.trustLevel}`) }}
            </NTag>
          </div>
          <div class="install-head__sub">
            {{ preview.manifest.id }} ·
            <template v-if="preview.isUpgrade && preview.previousVersion">
              {{
                t('plugins.install.versionUpgrade', {
                  from: preview.previousVersion,
                  to: preview.manifest.version
                })
              }}
            </template>
            <template v-else>{{ preview.manifest.version }}</template>
          </div>
        </div>
      </div>

      <NAlert
        v-if="!preview.compatible"
        type="error"
        :title="t('plugins.install.incompatibleTitle')"
      >
        {{ preview.compatibilityReason || t('plugins.install.incompatibleDesc') }}
      </NAlert>

      <NAlert
        v-if="preview.compatible && (preview.compatibilityWarnings?.length ?? 0) > 0"
        type="warning"
        :title="t('plugins.install.compatWarningsTitle')"
      >
        <div class="install-risks">
          <div v-for="warn in preview.compatibilityWarnings" :key="warn">{{ warn }}</div>
        </div>
      </NAlert>

      <NAlert
        v-if="preview.hasHighRisk || highRiskReasons.length > 0"
        type="warning"
        :title="t('plugins.install.highRiskTitle')"
      >
        <div v-if="highRiskReasons.length > 0" class="install-risks">
          <div v-for="reason in highRiskReasons" :key="reason">{{ reason }}</div>
        </div>
        <div v-else>{{ t('plugins.install.highRiskDesc') }}</div>
      </NAlert>

      <InfoRows>
        <InfoRow :label="t('plugins.detail.author')">
          {{ preview.manifest.author || t('plugins.detail.unknown') }}
        </InfoRow>
        <InfoRow :label="t('plugins.detail.tier')">
          {{ t(`plugins.tiers.${preview.manifest.tier}`) }}
        </InfoRow>
        <InfoRow
          v-if="preview.manifest.engines.workbench"
          :label="t('plugins.detail.workbenchRange')"
        >
          {{ preview.manifest.engines.workbench }}
        </InfoRow>
        <InfoRow :label="t('plugins.detail.pluginApiRange')">
          {{ preview.manifest.engines.pluginApi }}
        </InfoRow>
        <InfoRow :label="t('plugins.install.source')" :path="preview.source.ref" />
        <InfoRow
          v-if="preview.sha256"
          :label="t('plugins.install.sha256')"
          :path="preview.sha256"
        />
      </InfoRows>

      <div class="install-perms">
        <div class="install-perms__title">{{ t('plugins.install.permissionsTitle') }}</div>
        <div v-if="preview.permissions.length === 0" class="install-perms__none">
          {{ t('plugins.install.noPermissions') }}
        </div>
        <div v-else class="install-perms__list">
          <div
            v-for="(item, index) in preview.permissions"
            :key="item.permission"
            class="install-perm-row nw-rise"
            :style="{ '--i': index }"
          >
            <NCheckbox
              class="install-perm-row__check"
              :checked="selectedPerms.includes(item.permission)"
              :disabled="busy"
              @update:checked="(v: boolean) => togglePerm(item.permission, v)"
            />
            <div class="install-perm-row__main">
              <span class="install-perm-row__code">{{ item.permission }}</span>
              <span class="install-perm-row__desc">
                {{ t(`plugins.permissionLabels.${item.permission}`) }}
              </span>
            </div>
            <div class="install-perm-row__tags">
              <NTag v-if="item.newlyAdded" size="small" :bordered="false" type="warning">
                {{ t('plugins.install.newlyAdded') }}
              </NTag>
              <NTag size="small" :bordered="false" :type="riskTagTone(item.risk)">
                {{ t(`plugins.risk.${item.risk}`) }}
              </NTag>
            </div>
          </div>
        </div>
      </div>
    </div>

    <template #action>
      <div class="install-actions">
        <NButton :disabled="busy" @click="emit('close')">{{ t('common.cancel') }}</NButton>
        <NButton
          :disabled="busy || !preview?.compatible"
          @click="emit('confirm', false, selectedPerms)"
        >
          {{ t('plugins.install.installOnly') }}
        </NButton>
        <NButton
          type="primary"
          :loading="busy"
          :disabled="!preview?.compatible"
          @click="emit('confirm', true, selectedPerms)"
        >
          {{ t('plugins.install.installAndEnable') }}
        </NButton>
      </div>
    </template>
  </AppDialog>
</template>

<style scoped>
.install-body {
  display: grid;
  gap: var(--nw-sp-3);
}

.install-head {
  display: flex;
  align-items: center;
  gap: var(--nw-sp-3);
}

.install-head__info {
  flex: 1;
  min-width: 0;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 2px;
}

.install-head__title {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--nw-sp-2);
  font-size: var(--nw-fs-md);
  font-weight: 600;
}

.install-head__sub {
  font-family: var(--nw-mono);
  font-size: var(--nw-fs-xs);
  color: var(--nw-text-3);
  overflow-wrap: anywhere;
}

.install-risks {
  display: grid;
  gap: 2px;
}

.install-perms {
  display: grid;
  gap: var(--nw-sp-2);
}

.install-perms__title {
  font-size: var(--nw-fs-sm);
  font-weight: 600;
}

.install-perms__none {
  font-size: var(--nw-fs-sm);
  color: var(--nw-text-3);
}

.install-perms__list {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 8px;
  max-height: 220px;
  overflow-y: auto;
  padding: var(--nw-sp-2);
  border: 1px solid var(--nw-border);
  border-radius: var(--nw-radius-md);
  background: var(--nw-bg-panel);
}

.install-perm-row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--nw-sp-2);
  min-width: 0;
}

.install-perm-row__check {
  flex: none;
  margin-top: 2px;
}

.install-perm-row__main {
  flex: 1;
  min-width: 0;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 2px;
}

.install-perm-row__code {
  min-width: 0;
  font-family: var(--nw-mono);
  font-size: var(--nw-fs-xs);
  color: var(--nw-text);
  overflow-wrap: anywhere;
}

.install-perm-row__desc {
  min-width: 0;
  font-size: var(--nw-fs-xs);
  line-height: 1.4;
  color: var(--nw-text-3);
  overflow-wrap: anywhere;
}

.install-perm-row__tags {
  display: inline-flex;
  flex: none;
  gap: 4px;
}

.install-actions {
  display: flex;
  justify-content: flex-end;
  gap: var(--nw-sp-2);
  flex-wrap: wrap;
}
</style>
