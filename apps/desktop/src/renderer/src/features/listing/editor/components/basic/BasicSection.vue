<script setup lang="ts">
/** 基本信息：名称、编号、“我的山头”、合集、第一方模组、原创与证明、版本、活动说明、双端同步。 */
import { isOk } from '@workbench/shared'
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { NAlert, NForm, NFormItem, NInput, useMessage } from 'naive-ui'
import UploadSlot from '../../../../../components/domain/UploadSlot.vue'
import { useConfirm } from '../../../../../composables/use-confirm'
import { useEditorState } from '../../composables/use-editor-state'
import { useUploads } from '../../composables/use-uploads'
import { editorApi } from '../../editor-api'
import { emptyMedia } from '../../model/form'
import { PRI } from '../../model/visibility'
import FieldNote from '../shell/FieldNote.vue'
import YesNo from '../shell/YesNo.vue'
import BasicLinks from './BasicLinks.vue'
import RemoteSelect, { type RemoteOption } from './RemoteSelect.vue'

const { t } = useI18n()
const message = useMessage()
const confirm = useConfirm()
const { env, form, vis, fieldProps } = useEditorState()
const uploads = useUploads()
const item = env.item
const prerequisite = computed(() => form.priType === PRI.prerequisite)
// 前置模组强制为原创；主类别为联机大厅时不能同步生成 PC 模组
const syncLocked = computed(() => form.priType === PRI.lobby)
const DOMAIN_PRICES = ['diamond', 'unrestricted_diamond', 'nosale']
const DOMAIN_TYPES: readonly number[] = [PRI.map, PRI.addon, PRI.texture]

async function setDomain(value: boolean): Promise<void> {
  if (!value) return void (form.domainServer = false)
  if (!(await confirm({ content: t('editor.basic.domainConfirm') }))) return
  if (form.priceType && !DOMAIN_PRICES.includes(form.priceType))
    return void message.error(t('editor.basic.domainPrice'))
  if (form.priType !== null && !DOMAIN_TYPES.includes(form.priType))
    return void message.error(t('editor.basic.domainType'))
  form.domainServer = true
}

function setCollection(joined: boolean): void {
  form.inCollection = joined
  if (!joined) form.collection = null
}

const collectionValue = computed<RemoteOption | null>(() =>
  form.collection ? { id: String(form.collection.id), name: form.collection.name } : null
)
async function searchCollections(keyword: string): Promise<RemoteOption[]> {
  const result = await editorApi.searchCollections(keyword)
  return isOk(result) ? result.value.map((c) => ({ id: String(c.id), name: c.title })) : []
}
const pickCollection = (o: RemoteOption | null) =>
  (form.collection = o ? { id: Number(o.id), name: o.name } : null)

function setSync(value: boolean): void {
  form.syncPc = value
  if (value)
    Object.assign(form, {
      priType: null,
      subType: null,
      modSecondType: null,
      bodyType: null,
      labels: []
    })
}

function setOriginal(value: boolean): void {
  form.original = value
  if (value) form.proof = emptyMedia()
}
</script>

<template>
  <NForm label-placement="left" label-width="180" size="small" class="form">
    <NFormItem :label="t('editor.basic.name')" required v-bind="fieldProps('name')">
      <NInput v-model:value="form.name" :placeholder="t('editor.basic.namePlaceholder')" />
    </NFormItem>
    <template v-if="item && !prerequisite">
      <NFormItem :label="t('editor.basic.itemId')">
        <span class="plain">{{ item.itemId }}</span>
      </NFormItem>
      <NFormItem v-if="item.normalNumber" :label="t('editor.basic.normalNumber')">
        <span class="plain">{{ item.normalNumber }}</span>
      </NFormItem>
      <NFormItem v-if="item.vanityNumber" :label="t('editor.basic.vanityNumber')">
        <span class="plain">{{ item.vanityNumber }}</span>
      </NFormItem>
    </template>
    <NFormItem v-if="vis.domain" :label="t('editor.basic.domain')">
      <YesNo :value="form.domainServer" @update:value="setDomain" />
    </NFormItem>
    <NFormItem
      v-if="vis.removeReason"
      :label="t('editor.basic.removeReason')"
      required
      v-bind="fieldProps('removeReason')"
    >
      <NInput v-model:value="form.removeDomainReason" :maxlength="500" />
    </NFormItem>
    <NFormItem v-if="vis.collection" :label="t('editor.basic.inCollection')">
      <YesNo :value="form.inCollection" @update:value="setCollection" />
    </NFormItem>
    <Transition name="nw-fade">
      <NFormItem
        v-if="vis.collection && form.inCollection"
        :label="t('editor.basic.collection')"
        required
        v-bind="fieldProps('collection')"
      >
        <RemoteSelect
          :value="collectionValue"
          :search="searchCollections"
          :placeholder="t('editor.basic.collectionPlaceholder')"
          auto-pick-exact
          @update:value="pickCollection"
        />
      </NFormItem>
    </Transition>
    <NFormItem v-if="vis.officialItem" :label="t('editor.basic.officialItem')">
      <div>
        <YesNo v-model:value="form.officialItem" />
        <FieldNote :text="t('editor.basic.officialItemNote')" />
      </div>
    </NFormItem>
    <NFormItem :label="t('editor.basic.original')" required v-bind="fieldProps('original')">
      <YesNo
        :value="prerequisite ? true : form.original"
        :disabled="prerequisite"
        @update:value="setOriginal"
      />
    </NFormItem>
    <Transition name="nw-fade">
      <NFormItem
        v-if="vis.proof && !prerequisite"
        :label="t('editor.basic.proof')"
        required
        v-bind="fieldProps('proof')"
      >
        <div class="proof">
          <UploadSlot
            kind="image"
            :preview-url="form.proof.url"
            :file-name="form.proof.ref ? form.proof.name || t('editor.common.uploaded') : ''"
            :loading="uploads.busy.value === 'proof'"
            droppable
            :accept="['png', 'jpg', 'jpeg']"
            @pick="uploads.proof(form.proof)"
            @drop="(file: File) => uploads.proofDrop(form.proof, file)"
            @remove="form.proof = emptyMedia()"
          />
          <FieldNote :text="t('editor.basic.proofRule')" />
        </div>
      </NFormItem>
    </Transition>
    <BasicLinks />
    <NFormItem v-if="item?.version" :label="t('editor.basic.version')">
      <span class="plain">{{ item.version }}</span>
    </NFormItem>
    <NFormItem :label="t('editor.basic.activityDesc')">
      <NInput
        v-model:value="form.activityDesc"
        type="textarea"
        :maxlength="2000"
        show-count
        :autosize="{ minRows: 2, maxRows: 8 }"
        :placeholder="t('editor.basic.activityPlaceholder')"
      />
    </NFormItem>
    <NFormItem v-if="vis.syncPc" :label="t('editor.basic.syncPc')">
      <div class="sync">
        <YesNo
          :value="syncLocked ? false : form.syncPc"
          :disabled="syncLocked"
          @update:value="setSync"
        />
        <Transition name="nw-fade">
          <NAlert v-if="form.syncPc && !syncLocked" type="info" :bordered="false">
            {{ t('editor.basic.syncPcNote') }}
          </NAlert>
        </Transition>
      </div>
    </NFormItem>
  </NForm>
</template>

<style scoped>
.plain {
  color: var(--nw-text-2);
  font-variant-numeric: tabular-nums;
}

.proof,
.sync {
  display: grid;
  gap: var(--nw-sp-2);
  width: 100%;
}
</style>
