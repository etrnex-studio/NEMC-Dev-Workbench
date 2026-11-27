<script setup lang="ts">
/** MCDK 设置：按类别折叠显示 MCDK 的各个配置项，修改即保存，下次启动测试时生效。 */
import { computed, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  NButton,
  NCard,
  NCollapse,
  NCollapseItem,
  NInput,
  NInputNumber,
  NPopconfirm,
  NSelect,
  NSwitch
} from 'naive-ui'
import type { McdkOptions } from '../../../../../../shared/dto/mcdk'
import AsyncReveal from '../../../../components/base/AsyncReveal.vue'
import CardTitle from '../../../../components/base/CardTitle.vue'
import MarqueeText from '../../../../components/base/MarqueeText.vue'
import { useMcdkOptions } from '../../composables/use-mcdk-options'
import KeyCapture from './KeyCapture.vue'
import OptionRow from './OptionRow.vue'
import PluginOptions from './PluginOptions.vue'
import { useOptionField } from './use-option-field'
import WindowOptions from './WindowOptions.vue'

type Group = 'hotReload' | 'keys' | 'experiments' | 'player' | 'window' | 'netease'
type Debugger = keyof McdkOptions['debuggers']

const HOT_RELOAD = ['mods', 'ui', 'shaders', 'materials', 'particles'] as const
const KEYS = ['reload', 'reloadWorld', 'reloadAddon', 'reloadShaders'] as const
const EXPERIMENTS = [
  'dataDrivenBiomes',
  'upcomingCreatorFeatures',
  'experimentalCreatorCameras',
  'gametest',
  'deferredTechnicalPreview'
] as const
const DEBUGGERS: readonly Debugger[] = ['modpc', 'ptvsd']

const { t } = useI18n()
const m = useMcdkOptions()
const o = computed(() => m.options.value)
onMounted(m.load)

const P = 'settings.mcdkOptions'
const field = useOptionField()
const protocolOptions = computed(() =>
  (['stdio', 'safaia'] as const).map((value) => ({
    label: t(`${P}.fields.logProtocols.${value}`),
    value
  }))
)

function setTop(
  patch: Partial<Pick<McdkOptions, 'autoJoin' | 'background' | 'debugMod' | 'logProtocol'>>
) {
  m.set((x) => ({ ...x, ...patch }))
}
function setIn<K extends Group>(group: K, patch: Partial<McdkOptions[K]>): void {
  m.set((x) => ({ ...x, [group]: { ...x[group], ...patch } }))
}
function setDebugger(key: Debugger, patch: Partial<McdkOptions['debuggers'][Debugger]>): void {
  m.set((x) => ({ ...x, debuggers: { ...x.debuggers, [key]: { ...x.debuggers[key], ...patch } } }))
}
</script>

<template>
  <NCard>
    <template #header>
      <CardTitle :title="t(`${P}.title`)" :help="t(`${P}.desc`)" />
    </template>
    <template #header-extra>
      <NPopconfirm @positive-click="m.reset">
        <template #trigger>
          <NButton size="small" quaternary :disabled="!o">{{ t(`${P}.reset`) }}</NButton>
        </template>
        {{ t(`${P}.resetConfirm`) }}
      </NPopconfirm>
    </template>
    <AsyncReveal :ready="o !== null">
      <NCollapse v-if="o" class="sections">
        <NCollapseItem name="launch" :title="t(`${P}.sections.launch`)">
          <OptionRow v-bind="field('autoJoin')">
            <NSwitch :value="o.autoJoin" @update:value="(v: boolean) => setTop({ autoJoin: v })" />
          </OptionRow>
          <OptionRow v-bind="field('background')">
            <NSwitch
              :value="o.background"
              @update:value="(v: boolean) => setTop({ background: v })"
            />
          </OptionRow>
          <OptionRow v-bind="field('debugMod')">
            <NSwitch :value="o.debugMod" @update:value="(v: boolean) => setTop({ debugMod: v })" />
          </OptionRow>
          <OptionRow v-bind="field('logProtocol')">
            <NSelect
              class="select"
              size="small"
              :options="protocolOptions"
              :value="o.logProtocol"
              @update:value="(v: 'stdio' | 'safaia') => setTop({ logProtocol: v })"
            />
          </OptionRow>
        </NCollapseItem>
        <NCollapseItem name="hotReload" :title="t(`${P}.sections.hotReload`)">
          <OptionRow v-for="k in HOT_RELOAD" :key="k" v-bind="field(`hotReload.${k}`)">
            <NSwitch
              :value="o.hotReload[k]"
              @update:value="(v: boolean) => setIn('hotReload', { [k]: v })"
            />
          </OptionRow>
        </NCollapseItem>
        <NCollapseItem name="keys" :title="t(`${P}.sections.keys`)">
          <p class="note">{{ t(`${P}.fields.keyNote`) }}</p>
          <OptionRow v-for="k in KEYS" :key="k" v-bind="field(`keys.${k}`)">
            <KeyCapture
              :value="o.keys[k]"
              @update:value="(v: number | null) => setIn('keys', { [k]: v })"
            />
          </OptionRow>
          <OptionRow v-bind="field('keys.global')">
            <NSwitch
              :value="o.keys.global"
              @update:value="(v: boolean) => setIn('keys', { global: v })"
            />
          </OptionRow>
        </NCollapseItem>
        <NCollapseItem name="player" :title="t(`${P}.sections.player`)">
          <OptionRow v-bind="field('playerName')">
            <NInput
              class="input"
              size="small"
              :maxlength="32"
              :value="o.player.name"
              @change="(v: string) => v.trim() && setIn('player', { name: v.trim() })"
            />
          </OptionRow>
          <OptionRow v-bind="field('skin')">
            <MarqueeText class="path" :text="o.player.skin ?? t(`${P}.fields.skinDefault`)" />
            <NButton size="small" :loading="m.choosing.value === 'skin'" @click="m.choose('skin')">
              {{ t(`${P}.fields.choose`) }}
            </NButton>
            <NButton
              size="small"
              quaternary
              :disabled="o.player.skin === null"
              @click="setIn('player', { skin: null })"
            >
              {{ t(`${P}.fields.clear`) }}
            </NButton>
          </OptionRow>
          <OptionRow v-bind="field('slim')">
            <NSwitch
              :value="o.player.slim"
              @update:value="(v: boolean) => setIn('player', { slim: v })"
            />
          </OptionRow>
        </NCollapseItem>
        <NCollapseItem name="window" :title="t(`${P}.sections.window`)">
          <WindowOptions :value="o.window" @change="(patch) => setIn('window', patch)" />
        </NCollapseItem>
        <NCollapseItem name="experiments" :title="t(`${P}.sections.experiments`)">
          <p class="note">{{ t(`${P}.fields.experimentsNote`) }}</p>
          <OptionRow v-for="k in EXPERIMENTS" :key="k" v-bind="field(`experiments.${k}`)">
            <NSwitch
              :value="o.experiments[k]"
              @update:value="(v: boolean) => setIn('experiments', { [k]: v })"
            />
          </OptionRow>
        </NCollapseItem>
        <NCollapseItem name="debuggers" :title="t(`${P}.sections.debuggers`)">
          <p class="note">{{ t(`${P}.fields.debuggersNote`) }}</p>
          <OptionRow v-for="k in DEBUGGERS" :key="k" v-bind="field(k)">
            <span class="port-label">{{ t(`${P}.fields.port`) }}</span>
            <NInputNumber
              class="port"
              size="small"
              :min="1024"
              :max="65535"
              :show-button="false"
              :update-value-on-input="false"
              :disabled="!o.debuggers[k].enabled"
              :value="o.debuggers[k].port"
              @update:value="(v: number | null) => v !== null && setDebugger(k, { port: v })"
            />
            <NSwitch
              :value="o.debuggers[k].enabled"
              @update:value="(v: boolean) => setDebugger(k, { enabled: v })"
            />
          </OptionRow>
        </NCollapseItem>
        <NCollapseItem name="netease" :title="t(`${P}.sections.netease`)">
          <OptionRow v-bind="field('chatExtension')">
            <NSwitch
              :value="o.netease.chatExtension"
              @update:value="(v: boolean) => setIn('netease', { chatExtension: v })"
            />
          </OptionRow>
        </NCollapseItem>
        <NCollapseItem name="plugins" :title="t(`${P}.sections.plugins`)">
          <PluginOptions
            :plugins="o.plugins"
            :choosing="m.choosing.value"
            @change="(plugins) => m.set((x) => ({ ...x, plugins }))"
            @add="m.choose"
          />
        </NCollapseItem>
      </NCollapse>
    </AsyncReveal>
  </NCard>
</template>

<style scoped>
.note {
  margin: 0 0 var(--nw-sp-1);
  color: var(--nw-text-3);
  font-size: var(--nw-fs-sm);
}

.select {
  width: 200px;
}

.input {
  width: 200px;
}

.path {
  width: 220px;
  color: var(--nw-text-2);
  font-family: var(--nw-mono);
  font-size: var(--nw-fs-sm);
}

.port-label {
  color: var(--nw-text-3);
  font-size: var(--nw-fs-sm);
}

.port {
  width: 96px;
}
</style>
