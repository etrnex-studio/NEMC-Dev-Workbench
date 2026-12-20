<script setup lang="ts">
/** 插件概览页签内容：展示插件元信息、可折叠命令列表、可交互权限管理与 MCP 扩展工具。 */
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { getPermissionMeta, type PluginPermission } from '@workbench/plugin-contract'
import { Play } from 'lucide-vue-next'
import { NButton, NSwitch, NTag } from 'naive-ui'
import type { PluginDetail } from '../../../../../shared/dto/plugins'
import CollapsibleCard from '../../../components/base/CollapsibleCard.vue'
import InfoRow from '../../../components/base/InfoRow.vue'
import InfoRows from '../../../components/base/InfoRows.vue'
import { riskTagTone } from '../composables/plugins-badges'

const props = defineProps<{
  detail: PluginDetail
  busy: boolean
}>()

const emit = defineEmits<{
  runCommand: [commandId: string]
  updatePermissions: [grantedPermissions: readonly PluginPermission[]]
}>()

const { t } = useI18n()
const commandsOpen = ref(true)
const permissionsOpen = ref(true)
const mcpToolsOpen = ref(false)

interface PermissionRow {
  readonly permission: PluginPermission
  readonly granted: boolean
  readonly declared: boolean
  readonly obsolete: boolean
  readonly risk: 'low' | 'medium' | 'high'
}

const declaredPerms = computed(() => props.detail.manifest.permissions)
const grantedSet = computed(() => new Set<PluginPermission>(props.detail.grantedPermissions))

const riskOf = (perm: PluginPermission): PermissionRow['risk'] =>
  getPermissionMeta(perm)?.risk ?? 'medium'

const permissionRows = computed<readonly PermissionRow[]>(() => {
  const declaredSet = new Set<PluginPermission>(declaredPerms.value)
  const rows: PermissionRow[] = declaredPerms.value.map((perm) => ({
    permission: perm,
    granted: grantedSet.value.has(perm),
    declared: true,
    obsolete: false,
    risk: riskOf(perm)
  }))
  for (const perm of props.detail.grantedPermissions) {
    if (!declaredSet.has(perm)) {
      rows.push({
        permission: perm,
        granted: true,
        declared: false,
        obsolete: true,
        risk: riskOf(perm)
      })
    }
  }
  return rows
})

const grantedDeclaredCount = computed(
  () => declaredPerms.value.filter((perm) => grantedSet.value.has(perm)).length
)
const hasPendingPerms = computed(() => grantedDeclaredCount.value < declaredPerms.value.length)
const hasObsoletePerms = computed(() => permissionRows.value.some((row) => row.obsolete))

function togglePermission(perm: PluginPermission, enabled: boolean): void {
  const next = new Set<PluginPermission>(declaredPerms.value.filter((p) => grantedSet.value.has(p)))
  if (enabled) next.add(perm)
  else next.delete(perm)
  emit(
    'updatePermissions',
    declaredPerms.value.filter((p) => next.has(p))
  )
}

function grantAll(): void {
  emit('updatePermissions', [...declaredPerms.value])
}

function revokeAll(): void {
  emit('updatePermissions', [])
}

function cleanObsolete(): void {
  emit(
    'updatePermissions',
    declaredPerms.value.filter((p) => grantedSet.value.has(p))
  )
}
</script>

<template>
  <div class="detail-overview">
    <InfoRows>
      <InfoRow :label="t('plugins.detail.id')" :path="detail.id" />
      <InfoRow :label="t('plugins.detail.tier')">
        {{ t(`plugins.tiers.${detail.tier}`) }}
      </InfoRow>
      <InfoRow :label="t('plugins.detail.sourceKind')">
        {{
          t(`plugins.sourceKind.${detail.sourceKind === 'dev-dir' ? 'devDir' : detail.sourceKind}`)
        }}
      </InfoRow>
      <InfoRow
        v-if="detail.devLinkPath"
        :label="t('plugins.detail.devPath')"
        :path="detail.devLinkPath"
      />
      <InfoRow :label="t('plugins.detail.memoryLimit')">
        {{ t('plugins.detail.memoryMb', { mb: detail.memoryLimitMb }) }}
      </InfoRow>
      <InfoRow v-if="detail.manifest.engines.workbench" :label="t('plugins.detail.workbenchRange')">
        {{ detail.manifest.engines.workbench }}
      </InfoRow>
      <InfoRow :label="t('plugins.detail.pluginApiRange')">
        {{ detail.manifest.engines.pluginApi }}
      </InfoRow>
      <InfoRow v-if="detail.workerPid" :label="t('plugins.detail.workerPid')">
        {{ detail.workerPid }}
      </InfoRow>
      <InfoRow v-if="detail.previousVersion" :label="t('plugins.detail.previousVersion')">
        {{ detail.previousVersion }}
      </InfoRow>
    </InfoRows>

    <CollapsibleCard
      v-if="detail.commands.length > 0"
      v-model:open="commandsOpen"
      size="small"
      :title="t('plugins.detail.commands')"
    >
      <template #summary>{{ detail.commands.length }}</template>
      <div class="detail-chips">
        <NButton
          v-for="cmd in detail.commands"
          :key="cmd.id"
          size="small"
          :disabled="!detail.enabled || busy"
          @click="emit('runCommand', cmd.id)"
        >
          <template #icon><Play :size="13" /></template>
          {{ cmd.title }}
        </NButton>
      </div>
    </CollapsibleCard>

    <CollapsibleCard
      v-model:open="permissionsOpen"
      size="small"
      :title="t('plugins.detail.permissions')"
    >
      <template #summary>
        {{
          t('plugins.detail.permissionsSummary', {
            granted: grantedDeclaredCount,
            total: declaredPerms.length
          })
        }}
      </template>
      <div v-if="permissionRows.length === 0" class="detail-muted">
        {{ t('plugins.install.noPermissions') }}
      </div>
      <div v-else class="detail-perms-wrap">
        <div class="detail-perms-bar">
          <NButton v-if="hasPendingPerms" size="tiny" :disabled="busy" @click="grantAll">
            {{ t('plugins.detail.grantAllPermissions') }}
          </NButton>
          <NButton v-if="hasObsoletePerms" size="tiny" :disabled="busy" @click="cleanObsolete">
            {{ t('plugins.detail.cleanObsoletePermissions') }}
          </NButton>
          <NButton
            v-if="detail.grantedPermissions.length > 0"
            size="tiny"
            quaternary
            :disabled="busy"
            @click="revokeAll"
          >
            {{ t('plugins.detail.revokeAllPermissions') }}
          </NButton>
        </div>
        <div class="detail-perms">
          <div v-for="row in permissionRows" :key="row.permission" class="detail-perm-row">
            <div class="detail-perm-row__main">
              <div class="detail-perm-row__head">
                <span class="detail-perm-row__code">{{ row.permission }}</span>
                <NTag v-if="row.obsolete" size="tiny" :bordered="false" type="default">
                  {{ t('plugins.detail.permissionObsolete') }}
                </NTag>
                <NTag v-else-if="!row.granted" size="tiny" :bordered="false" type="info">
                  {{ t('plugins.detail.permissionPending') }}
                </NTag>
              </div>
              <span class="detail-perm-row__desc">
                {{ t(`plugins.permissionLabels.${row.permission}`) }}
              </span>
            </div>
            <div class="detail-perm-row__ctrl">
              <NTag
                class="detail-perm-row__risk"
                size="small"
                :bordered="false"
                :type="riskTagTone(row.risk)"
              >
                {{ t(`plugins.risk.${row.risk}`) }}
              </NTag>
              <NSwitch
                size="small"
                :value="row.granted"
                :disabled="busy"
                @update:value="(v: boolean) => togglePermission(row.permission, v)"
              />
            </div>
          </div>
        </div>
      </div>
    </CollapsibleCard>

    <CollapsibleCard
      v-if="detail.mcpTools.length > 0"
      v-model:open="mcpToolsOpen"
      size="small"
      :title="t('plugins.detail.mcpTools')"
    >
      <template #summary>{{ detail.mcpTools.length }}</template>
      <div class="detail-chips">
        <NTag v-for="tool in detail.mcpTools" :key="tool.toolName" size="small" :bordered="false">
          {{ tool.toolName }} ({{ t(`mcp.permissions.${tool.permission}`) }})
        </NTag>
      </div>
    </CollapsibleCard>
  </div>
</template>

<style scoped>
.detail-overview {
  display: grid;
  gap: var(--nw-sp-3);
}

.detail-chips {
  display: flex;
  flex-wrap: wrap;
  gap: var(--nw-sp-2);
}

.detail-perms-wrap {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--nw-sp-2);
}

.detail-perms-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--nw-sp-2);
}

.detail-perms {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 10px;
}

.detail-perm-row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--nw-sp-3);
  min-width: 0;
}

.detail-perm-row__main {
  flex: 1;
  min-width: 0;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 2px;
}

.detail-perm-row__head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.detail-perm-row__code {
  font-family: var(--nw-mono);
  font-size: var(--nw-fs-xs);
  color: var(--nw-text);
  overflow-wrap: anywhere;
}

.detail-perm-row__desc {
  font-size: var(--nw-fs-xs);
  line-height: 1.4;
  color: var(--nw-text-3);
  overflow-wrap: anywhere;
}

.detail-perm-row__ctrl {
  display: inline-flex;
  align-items: center;
  gap: var(--nw-sp-2);
  flex: none;
}

.detail-perm-row__risk {
  flex: none;
}

.detail-muted {
  font-size: var(--nw-fs-sm);
  color: var(--nw-text-3);
}
</style>
