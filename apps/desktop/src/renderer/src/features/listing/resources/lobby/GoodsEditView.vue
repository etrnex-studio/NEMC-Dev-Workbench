<script setup lang="ts">
/** 联机大厅商品的新建与编辑（docs/internal/platform/features/pe-resources.md 二 §4、§5）。 */
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import {
  NButton,
  NCard,
  NCheckbox,
  NCheckboxGroup,
  NForm,
  NFormItem,
  NInput,
  NInputNumber,
  NRadio,
  NRadioGroup,
  NSelect,
  useMessage
} from 'naive-ui'
import { ArrowLeft } from 'lucide-vue-next'
import type { GoodsGroup } from '../../../../../../shared/dto/resources'
import PageHeader from '../../../../components/base/PageHeader.vue'
import ImageField from '../../../../components/domain/ImageField.vue'
import { useRequest } from '../../../../composables/use-request'
import PageLayout from '../../../../layouts/PageLayout.vue'
import { IMAGE_MAX_BYTES } from '../../media-limits'
import { lobbyApi, resourcesApi } from '../resources-api'
import { useGoodsLabels } from './goods-labels'
import GroupEditorDialog from './GroupEditorDialog.vue'
import { useGoodsForm, type ImageSlotState } from './use-goods-form'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const message = useMessage()
const { run } = useRequest()
const labels = useGoodsLabels()
const lobbyId = computed(() => String(route.params['lobbyId'] ?? ''))
const goodsId = computed(() => {
  const id = String(route.params['goodsId'] ?? '')
  return id && id !== 'new' ? id : null
})
const goods = useGoodsForm(
  () => lobbyId.value,
  () => goodsId.value
)
const { form } = goods
const saving = ref(false)
const editingGroups = ref(false)

const groupOptions = computed(() => goods.groups.value.map((g) => ({ label: g.name, value: g.id })))
const chargeOptions = computed(() => {
  const codes = [...goods.chargeTypes.value]
  if (form.chargeType && !codes.includes(form.chargeType)) codes.push(form.chargeType)
  return codes.map((code) => ({ label: labels.chargeType(code), value: code }))
})

function uploader(slot: ImageSlotState) {
  return async (bytes: Uint8Array, fileName: string) => {
    const size = { width: slot.width, height: slot.height }
    const result = await run(() => resourcesApi.uploadImage({ bytes, fileName, ...size }))
    if (!result) return undefined
    slot.upload = { url: result.url, title: slot.title }
    return { url: result.url, fileName: result.fileName }
  }
}

function onUrl(slot: ImageSlotState, url: string): void {
  slot.url = url
  if (!url) slot.upload = null
}

function onGroupsSaved(groups: GoodsGroup[]): void {
  goods.groups.value = groups
  editingGroups.value = false
}

async function save(): Promise<void> {
  const error = goods.missing()
  if (error) return void message.warning(error)
  saving.value = true
  try {
    const input = goods.toInput()
    const done = await run(
      () => lobbyApi.saveGoods(lobbyId.value, goodsId.value, input),
      t('resources.common.saved')
    )
    if (done !== undefined) router.back()
  } finally {
    saving.value = false
  }
}

onMounted(() => void goods.load())
</script>

<template>
  <PageLayout>
    <PageHeader
      :title="t(goodsId ? 'resources.lobby.edit.titleEdit' : 'resources.lobby.edit.titleNew')"
      :crumbs="[t('nav.groups.works'), t('nav.listing'), t('resources.lobby.title')]"
    >
      <template #actions>
        <NButton @click="router.back()">
          <template #icon><ArrowLeft :size="16" /></template>
          {{ t('resources.common.back') }}
        </NButton>
        <NButton type="primary" :loading="saving" @click="save">{{
          t('resources.common.save')
        }}</NButton>
      </template>
    </PageHeader>
    <NCard :title="t('resources.lobby.edit.basic')" class="nw-rise" :style="{ '--i': 0 }">
      <NForm label-placement="left" label-width="auto" class="form">
        <NFormItem v-if="goodsId" :label="t('resources.lobby.edit.id')">
          <span>{{ goodsId }}</span>
        </NFormItem>
        <NFormItem :label="t('resources.lobby.edit.name')" required>
          <NInput v-model:value="form.name" :maxlength="16" show-count />
        </NFormItem>
        <NFormItem :label="t('resources.lobby.edit.brief')" required>
          <NInput v-model:value="form.brief" :maxlength="30" show-count />
        </NFormItem>
        <NFormItem :label="t('resources.lobby.edit.price')">
          <div class="price">
            <NInputNumber v-model:value="form.price" :min="0" :max="99999" class="price__input" />
            <NRadioGroup v-model:value="form.priceType">
              <NRadio
                v-for="option in goods.priceOptions.value"
                :key="option.id"
                :value="option.id"
                :disabled="option.disabled"
                >{{ option.label }}</NRadio
              >
            </NRadioGroup>
            <small class="hint">{{ t('resources.lobby.edit.diamondTip') }}</small>
          </div>
        </NFormItem>
        <NFormItem :label="t('resources.lobby.edit.limit')">
          <div class="inline">
            <NInputNumber
              v-model:value="form.purchaseLimit"
              :min="-1"
              :disabled="goodsId !== null"
            />
            <small class="hint">{{ t('resources.lobby.edit.limitNote') }}</small>
          </div>
        </NFormItem>
        <NFormItem :label="t('resources.lobby.edit.scene')" required>
          <NCheckboxGroup v-model:value="form.purchaseScenes">
            <NCheckbox :value="2">{{ t('resources.lobby.edit.scenes.s2') }}</NCheckbox>
            <NCheckbox :value="1">{{ t('resources.lobby.edit.scenes.s1') }}</NCheckbox>
          </NCheckboxGroup>
        </NFormItem>
        <NFormItem :label="t('resources.lobby.edit.group')" required>
          <div class="inline">
            <NSelect v-model:value="form.groupId" :options="groupOptions" class="select" />
            <NButton @click="editingGroups = true">{{
              t('resources.lobby.edit.editGroups')
            }}</NButton>
          </div>
        </NFormItem>
        <NFormItem :label="t('resources.lobby.edit.chargeType')" required>
          <NSelect v-model:value="form.chargeType" :options="chargeOptions" class="select" />
        </NFormItem>
        <NFormItem :label="t('resources.lobby.edit.chargeDesc')" required>
          <NInput v-model:value="form.chargeDesc" :maxlength="500" />
        </NFormItem>
        <NFormItem :label="t('resources.lobby.edit.command')" required>
          <NInput
            v-model:value="form.command"
            type="textarea"
            :maxlength="500"
            show-count
            :autosize="{ minRows: 2, maxRows: 6 }"
          />
        </NFormItem>
      </NForm>
    </NCard>
    <NCard :title="t('resources.lobby.edit.info')" class="nw-rise" :style="{ '--i': 1 }">
      <NInput v-model:value="form.info" type="textarea" :autosize="{ minRows: 6, maxRows: 10 }" />
    </NCard>
    <NCard :title="t('resources.lobby.edit.images')" class="nw-rise" :style="{ '--i': 2 }">
      <div class="images">
        <div v-for="slot in goods.images.value" :key="slot.key" class="images__slot">
          <span class="images__title">{{ slot.title }}</span>
          <ImageField
            :url="slot.url"
            :name="slot.name"
            :width="slot.width"
            :height="slot.height"
            :max-bytes="IMAGE_MAX_BYTES"
            :max-height="160"
            :upload="uploader(slot)"
            @update:url="(url: string) => onUrl(slot, url)"
            @update:name="(name: string) => (slot.name = name)"
          />
        </div>
      </div>
    </NCard>
    <GroupEditorDialog
      :show="editingGroups"
      :lobby-id="lobbyId"
      :groups="goods.groups.value"
      @close="editingGroups = false"
      @saved="onGroupsSaved"
    />
  </PageLayout>
</template>

<style scoped>
.form {
  max-width: 760px;
}

.price,
.inline {
  display: flex;
  align-items: center;
  gap: var(--nw-sp-3);
  flex-wrap: wrap;
}

.price__input {
  width: 140px;
}

.select {
  width: 240px;
}

.hint {
  flex-basis: 100%;
  font-size: var(--nw-fs-xs);
  color: var(--nw-text-3);
}

.inline .hint {
  flex-basis: auto;
}

.images {
  display: flex;
  gap: var(--nw-sp-4);
  flex-wrap: wrap;
}

.images__slot {
  display: grid;
  gap: var(--nw-sp-2);
  align-content: start;
}

.images__title {
  font-size: var(--nw-fs-sm);
  color: var(--nw-text-2);
}
</style>
