<script setup lang="ts">
/** 整合包新建与编辑（docs/internal/platform/features/pe-resources.md 一 §4 编辑页、§5 表单规则）。 */
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import {
  NButton,
  NCard,
  NForm,
  NFormItem,
  NInput,
  NRadio,
  NRadioGroup,
  NSpin,
  useMessage
} from 'naive-ui'
import { ArrowLeft, Users } from 'lucide-vue-next'
import type { ComboPeItem } from '../../../../../../shared/dto/resources'
import AsyncReveal from '../../../../components/base/AsyncReveal.vue'
import PageHeader from '../../../../components/base/PageHeader.vue'
import RichEditor from '../../../../components/domain/rich/RichEditor.vue'
import { useRichImageDrop } from '../../../../components/domain/rich/use-rich-image-drop'
import { useRequest } from '../../../../composables/use-request'
import PageLayout from '../../../../layouts/PageLayout.vue'
import ApplyReviewDialog from '../../../../domains/listing/dialogs/ApplyReviewDialog.vue'
import { comboApi, resourcesApi } from '../resources-api'
import AddResourceDialog from './edit/AddResourceDialog.vue'
import ComboDiscountField from './edit/ComboDiscountField.vue'
import { totalPrice, type TimeDiscount } from './edit/combo-form'
import ComboMediaCards from './edit/ComboMediaCards.vue'
import ComboResourceTable from './edit/ComboResourceTable.vue'
import ComboUnionPanel from './edit/ComboUnionPanel.vue'
import { MAX_ITEMS } from './edit/combo-rules'
import { useComboEdit } from './edit/use-combo-edit'
import { useComboItems, useComboUnion } from './edit/use-combo-union'
import { useApplyReview } from './use-apply-review'

const { t } = useI18n()
const router = useRouter()
const message = useMessage()
const { run } = useRequest()
const edit = useComboEdit()
const union = useComboUnion(edit)
const itemOps = useComboItems(edit)
const review = useApplyReview(edit.context.data, () => router.back())
const { form } = edit
const picking = ref(false)
const PACK_TYPES = [0, 1, 2, 3]

const ctx = computed(() => edit.context.data.value)
const total = computed(() => totalPrice(form.items))
const baseDiscounts = computed<TimeDiscount[]>(() =>
  form.baseDiscount === null ? [] : [{ percent: form.baseDiscount, beginAt: 0, endAt: 0 }]
)
// 参与者只在服务端开放添加时可以加；发起者在锁定后不能再加
const canAdd = computed(() => {
  const u = edit.union.value
  if (!u) return true
  return edit.partner.value ? u.serverStatus === 1 : u.step === 0
})

async function submitReview(): Promise<void> {
  const id = await edit.persist()
  if (!id) return
  await review.start({ id, name: form.name, onlineAt: edit.detail.value?.onlineAt ?? null })
}

async function onPicked(items: ComboPeItem[]): Promise<void> {
  if (form.items.length + items.length > MAX_ITEMS) return
  if (await itemOps.addItems(items)) picking.value = false
}

async function syncCore(): Promise<void> {
  const core = form.items.find((i) => i.core)
  if (!core) return void message.warning(t('resources.combo.items.needCore'))
  const info = await run(() => comboApi.coreInfo(core.id), t('resources.combo.items.synced'))
  if (!info) return
  form.infoHtml = info.infoHtml
  form.images = Object.fromEntries(info.images.map((i) => [i.channelId, i.url]))
}

const uploadRichImage = async () =>
  (await run(() => resourcesApi.uploadRichImage()))?.previewUrl || undefined
const uploadRichImageFile = useRichImageDrop(
  async (input) =>
    (await run(() => resourcesApi.uploadRichImageData(input)))?.previewUrl || undefined
)

// 更新纪要输入时删除全部空白字符
const setSummary = (value: string) => (form.updateSummary = value.replace(/\s/g, ''))

function setWeakOffline(value: boolean): void {
  form.weakOffline = value
  if (!value) form.weakOfflineReason = ''
}

watch(
  () => edit.id.value,
  () => void edit.load(),
  { immediate: true }
)
onMounted(() => void edit.context.load())
</script>

<template>
  <PageLayout>
    <PageHeader
      :title="t(edit.id.value ? 'resources.combo.edit.titleEdit' : 'resources.combo.edit.titleNew')"
      :crumbs="[t('nav.groups.works'), t('nav.listing'), t('resources.combo.title')]"
    >
      <template #actions>
        <NButton @click="router.back()"
          ><ArrowLeft :size="14" />{{ t('resources.common.back') }}</NButton
        >
        <template v-if="!edit.partner.value">
          <NButton
            v-if="edit.id.value && !edit.union.value"
            :loading="union.busy.value"
            @click="union.toUnion"
            ><Users :size="14" />{{ t('resources.combo.edit.toUnion') }}</NButton
          >
          <NButton :loading="edit.saving.value" @click="submitReview">{{
            t('resources.common.submitReview')
          }}</NButton>
          <NButton type="primary" :loading="edit.saving.value" @click="edit.save">{{
            t('resources.common.save')
          }}</NButton>
        </template>
      </template>
    </PageHeader>
    <AsyncReveal :ready="!(edit.loading.value && !edit.detail.value)">
      <NSpin :show="edit.loading.value">
        <div class="edit">
          <ComboUnionPanel
            v-if="edit.union.value"
            id="combo-sec-union"
            :union="edit.union.value"
            :partner="edit.partner.value"
            :item-count="form.items.length"
            :busy="union.busy.value"
            @lock="union.lock"
            @open="union.open"
            @partner-confirm="union.partnerConfirm"
            @final-confirm="union.finalConfirm"
            @refresh="union.refresh"
            @copy="union.copy"
          />
          <NCard
            id="combo-sec-basic"
            :title="t('resources.combo.basic.title')"
            size="small"
            class="nw-rise"
          >
            <NForm label-placement="left" label-width="120" :show-feedback="false" class="form">
              <NFormItem v-if="edit.id.value" :label="t('resources.combo.basic.id')">{{
                edit.id.value
              }}</NFormItem>
              <NFormItem
                v-if="edit.detail.value?.packType !== null && edit.detail.value"
                :label="t('resources.combo.basic.packType')"
              >
                <NRadioGroup :value="edit.detail.value.packType" disabled>
                  <NRadio v-for="p in PACK_TYPES" :key="p" :value="p">{{
                    t(`resources.combo.packTypes.p${p}`)
                  }}</NRadio>
                </NRadioGroup>
              </NFormItem>
              <NFormItem :label="t('resources.combo.basic.name')" required>
                <NInput
                  v-model:value="form.name"
                  :disabled="edit.partner.value"
                  :placeholder="t('resources.combo.basic.namePlaceholder')"
                />
              </NFormItem>
              <NFormItem :label="t('resources.combo.basic.baseDiscount')" required>
                <div class="stack">
                  <ComboDiscountField
                    :discounts="baseDiscounts"
                    :limited="false"
                    :total="total"
                    :min-price="ctx?.comboMinPrice ?? 0"
                    :readonly="edit.partner.value"
                    @update:discounts="(v) => (form.baseDiscount = v[0]?.percent ?? null)"
                  />
                </div>
              </NFormItem>
              <NFormItem :label="t('resources.combo.basic.timeDiscount')">
                <ComboDiscountField
                  v-model:discounts="form.timeDiscounts"
                  :limited="true"
                  :total="total"
                  :min-price="ctx?.comboMinPrice ?? 0"
                  :readonly="edit.partner.value"
                />
              </NFormItem>
            </NForm>
          </NCard>
          <p class="tip">{{ t('resources.combo.edit.guide') }}</p>
          <ComboResourceTable
            id="combo-sec-items"
            v-model:items="form.items"
            :pe-types="ctx?.consts.peTypes ?? []"
            :partner="edit.partner.value"
            :can-add="canAdd"
            @add="picking = true"
            @sync="syncCore"
            @unlink="itemOps.unlink"
          />
          <NCard
            v-if="edit.listingCard.value"
            id="combo-sec-listing"
            :title="t('resources.combo.listing.title')"
            size="small"
          >
            <NForm label-placement="left" label-width="120" :show-feedback="false" class="form">
              <NFormItem :label="t('resources.combo.listing.weakOffline')">
                <NRadioGroup :value="form.weakOffline" @update:value="setWeakOffline">
                  <NRadio :value="false">{{ t('resources.common.no') }}</NRadio>
                  <NRadio :value="true">{{ t('resources.common.yes') }}</NRadio>
                </NRadioGroup>
              </NFormItem>
              <NFormItem
                v-if="form.weakOffline"
                :label="t('resources.combo.listing.reason')"
                required
              >
                <NInput
                  v-model:value="form.weakOfflineReason"
                  type="textarea"
                  :maxlength="500"
                  :autosize="{ minRows: 2 }"
                />
              </NFormItem>
            </NForm>
          </NCard>
          <NCard id="combo-sec-info" :title="t('resources.combo.info.title')" size="small">
            <RichEditor
              v-model:html="form.infoHtml"
              :placeholder="t('resources.combo.info.placeholder')"
              :upload-image="uploadRichImage"
              :upload-image-file="uploadRichImageFile"
            />
          </NCard>
          <NCard :title="t('resources.combo.summary.title')" size="small">
            <NInput
              :value="form.updateSummary"
              type="textarea"
              :rows="5"
              :maxlength="200"
              show-count
              @update:value="setSummary"
            />
          </NCard>
          <ComboMediaCards
            v-model:images="form.images"
            v-model:video="form.video"
            :name="[form.name, form.items.find((i) => i.core)?.name ?? '']"
            :slots="ctx?.consts.peChannels ?? []"
          />
        </div>
      </NSpin>
    </AsyncReveal>
    <AddResourceDialog
      :show="picking"
      :existing="form.items"
      :pe-types="ctx?.consts.peTypes ?? []"
      :new-price-rank-switch="ctx?.newPriceRankSwitch ?? false"
      @close="picking = false"
      @confirm="onPicked"
    />
    <ApplyReviewDialog
      :name="review.target.value?.name ?? null"
      :busy="review.busy.value"
      @close="review.target.value = null"
      @confirm="review.submit"
    />
  </PageLayout>
</template>

<style scoped>
.edit {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--nw-sp-4);
}

.edit :deep(.n-card-content) {
  display: grid;
  gap: var(--nw-sp-2);
}

.form {
  display: grid;
  gap: var(--nw-sp-3);
}

.stack {
  display: grid;
  gap: var(--nw-sp-2);
  width: 100%;
}

.tip {
  margin: 0;
  white-space: pre-line;
  font-size: var(--nw-fs-xs);
  color: var(--nw-text-3);
}
</style>
