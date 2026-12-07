<script setup lang="ts">
/** 资源管理：主类别、次类别、次类别(新)、特效、推荐标签、品级，以及资源扩展项与资源包。 */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { NCascader, NForm, NFormItem, NSelect, useMessage } from 'naive-ui'
import { useEditorState } from '../../composables/use-editor-state'
import { emptyMedia } from '../../model/form'
import {
  effectOptions,
  lobbySubType,
  modSecondOptions,
  priTypeOptions,
  subTypeOptions
} from '../../model/options'
import { dropStaleImagePack, formPackageRule } from '../../model/package'
import { LABEL_LIMIT } from '../../model/validate'
import { PRI } from '../../model/visibility'
import PackageField from './PackageField.vue'
import ResourceExtras from './ResourceExtras.vue'

const { t } = useI18n()
const message = useMessage()
const { env, form, vis, fieldProps } = useEditorState()

const priOptions = computed(() => priTypeOptions(form, env, t('editor.resource.prerequisiteType')))
const subOptions = computed(() => subTypeOptions(form, env))
const secondOptions = computed(() => modSecondOptions(form, env))
const effects = computed(() => effectOptions(form, env))
const rarities = computed(() =>
  env.ctx.consts.rarities.map((r) => ({ value: r.id, label: r.title }))
)
const labelTree = computed(() => [
  {
    label: t('editor.resource.playLabels'),
    value: 'play',
    children: env.ctx.consts.playLabels.map((l) => ({ label: l.title, value: l.id }))
  },
  {
    label: t('editor.resource.themeLabels'),
    value: 'theme',
    children: env.ctx.consts.themeLabels.map((l) => ({ label: l.title, value: l.id }))
  }
])

const PLAN_TYPES: readonly number[] = [PRI.map, PRI.addon, PRI.texture]
const EA_TYPES: readonly number[] = [PRI.map, PRI.addon]
const MOUNT_TYPES: readonly number[] = [PRI.map, PRI.addon, PRI.lobby]

/** 换主类别时清空依赖它的字段（docs/internal/platform/features/components.md §4.7.5）。 */
function setPriType(pri: number): void {
  const before = formPackageRule(form, env)
  Object.assign(form, {
    priType: pri,
    subType: null,
    modSecondType: null,
    bodyType: null,
    labels: [],
    priEffect: null,
    subEffect: null,
    banner: emptyMedia()
  })
  if (pri === PRI.gift) form.pack = null
  if (!MOUNT_TYPES.includes(pri)) form.mountCall = null
  if (!EA_TYPES.includes(pri)) form.ea = false
  if (!PLAN_TYPES.includes(pri)) Object.assign(form, { playPlan: false, playPlanMonths: null })
  if (pri === PRI.lobby) {
    form.subType = lobbySubType(env)
    form.syncPc = false
  }
  dropStaleImagePack(form, env, before)
}

function setSubType(sub: number): void {
  const before = formPackageRule(form, env)
  Object.assign(form, { subType: sub, bodyType: null, priEffect: null, subEffect: null })
  dropStaleImagePack(form, env, before)
}

function setPriEffect(pri: number): void {
  Object.assign(form, { priEffect: pri, subEffect: null })
}

function setLabels(next: (string | number)[] | null): void {
  const ids = (next ?? []).filter((v): v is number => typeof v === 'number')
  if (ids.length > LABEL_LIMIT) return void message.error(t('editor.rules.labelsMax'))
  form.labels = ids
}
</script>

<template>
  <NForm label-placement="left" label-width="180" size="small" class="form">
    <NFormItem :label="t('editor.resource.priType')" required v-bind="fieldProps('priType')">
      <NSelect
        :value="form.priType"
        :options="priOptions"
        :placeholder="t('editor.resource.priPlaceholder')"
        @update:value="setPriType"
      />
    </NFormItem>
    <NFormItem
      v-if="vis.subType"
      :label="t('editor.resource.subType')"
      required
      v-bind="fieldProps('subType')"
    >
      <NSelect
        :value="form.subType"
        :options="subOptions"
        :placeholder="t('editor.resource.subPlaceholder')"
        @update:value="setSubType"
      />
    </NFormItem>
    <NFormItem
      v-if="vis.modSecond"
      :label="t('editor.resource.modSecond')"
      :required="!form.officialItem"
      v-bind="fieldProps('modSecond')"
    >
      <NSelect
        v-model:value="form.modSecondType"
        :options="secondOptions"
        :placeholder="t('editor.resource.modSecondPlaceholder')"
      />
    </NFormItem>
    <template v-if="vis.effects">
      <NFormItem :label="t('editor.resource.priEffect')" required v-bind="fieldProps('effects')">
        <NSelect :value="form.priEffect" :options="effects.pri" @update:value="setPriEffect" />
      </NFormItem>
      <NFormItem :label="t('editor.resource.subEffect')" required>
        <NSelect v-model:value="form.subEffect" :options="effects.sub" />
      </NFormItem>
    </template>
    <NFormItem
      v-if="vis.labels"
      :label="t('editor.resource.labels')"
      :required="!form.officialItem"
      v-bind="fieldProps('labels')"
    >
      <NCascader
        :value="form.labels"
        :options="labelTree"
        multiple
        clearable
        check-strategy="child"
        :show-path="false"
        :style="{ width: '300px' }"
        :placeholder="t('editor.resource.labelsPlaceholder')"
        @update:value="setLabels"
      />
    </NFormItem>
    <NFormItem
      v-if="vis.rarity"
      :label="t('editor.resource.rarity')"
      required
      v-bind="fieldProps('rarity')"
    >
      <NSelect v-model:value="form.rarity" :options="rarities" />
    </NFormItem>
    <ResourceExtras />
    <PackageField v-if="vis.pack" />
  </NForm>
</template>
