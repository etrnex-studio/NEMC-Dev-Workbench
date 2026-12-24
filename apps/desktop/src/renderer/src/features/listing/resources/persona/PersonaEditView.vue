<script setup lang="ts">
/**
 * 个性化皮肤编辑（id 为 new 时新建）：基本信息、资源管理、详情与图片。
 * 编辑已有套装时三块先锁定，标题旁“更新”解锁（pe-resources.md 三 §4）。
 */
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { NButton, NCard, NForm, NFormItem, NInput, NRadio, NRadioGroup, NSelect } from 'naive-ui'
import type { ResourceImageSlot } from '../../../../../../shared/dto/resources'
import AsyncReveal from '../../../../components/base/AsyncReveal.vue'
import PageHeader from '../../../../components/base/PageHeader.vue'
import RichEditor from '../../../../components/domain/rich/RichEditor.vue'
import { useRichImageDrop } from '../../../../components/domain/rich/use-rich-image-drop'
import RichView from '../../../../components/domain/rich/RichView.vue'
import ImageField from '../../../../components/domain/ImageField.vue'
import PlaceholderButton from '../../../../components/domain/PlaceholderButton.vue'
import { usePlaceholders } from '../../../../composables/use-placeholders'
import { useRequest } from '../../../../composables/use-request'
import PageLayout from '../../../../layouts/PageLayout.vue'
import { IMAGE_MAX_BYTES } from '../../media-limits'
import { resourcesApi } from '../resources-api'
import PersonaPartsField from './PersonaPartsField.vue'
import PricingField from './PricingField.vue'
import { usePersonaForm, type PersonaBlock } from './use-persona-form'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const { run } = useRequest()
const uploadRichImage = async () =>
  (await run(() => resourcesApi.uploadRichImage()))?.previewUrl || undefined
const uploadRichImageFile = useRichImageDrop(
  async (input) =>
    (await run(() => resourcesApi.uploadRichImageData(input)))?.previewUrl || undefined
)
const id = () => String(route.params['id'] ?? 'new')
const f = usePersonaForm(id)
const { form, locked, images, selectedParts, context, parts, loading, saving, slots, isNew } = f
const basicEl = ref<HTMLElement | null>(null)
const infoEl = ref<HTMLElement | null>(null)
const imagesEl = ref<HTMLElement | null>(null)
const blocks = { basic: basicEl, info: infoEl, images: imagesEl }

const consts = computed(() => context.value?.consts)
const rarityOptions = computed(() =>
  (consts.value?.rarities ?? []).map((r) => ({ label: r.title, value: r.id }))
)

const uploader = (slot: ResourceImageSlot) => (bytes: Uint8Array, fileName: string) =>
  run(() => resourcesApi.uploadImage({ bytes, fileName, width: slot.width, height: slot.height }))

const placeholders = usePlaceholders()

function generateImages(): void {
  const targets = slots.value.map((slot) => ({
    width: slot.width,
    height: slot.height,
    filled: Boolean(images[slot.id]?.url),
    upload: async (bytes: Uint8Array, fileName: string) => {
      const result = await uploader(slot)(bytes, fileName)
      if (result) setImage(slot.id, { url: result.url, name: result.fileName })
      return result
    }
  }))
  void placeholders.images(form.name, targets)
}

function setImage(slotId: number, patch: Partial<{ url: string; name: string }>): void {
  images[slotId] = { url: '', name: '', ...images[slotId], ...patch }
}

async function save(): Promise<void> {
  const failed: PersonaBlock | null = await f.save()
  if (failed) blocks[failed].value?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

// 在 setup 中开始读取，首帧即处于加载状态
void f.load()
</script>

<template>
  <PageLayout>
    <PageHeader
      :title="t(isNew ? 'resources.persona.edit.titleNew' : 'resources.persona.edit.titleEdit')"
      :crumbs="[t('nav.groups.works'), t('nav.listing'), t('resources.persona.title')]"
    >
      <template #actions>
        <NButton @click="router.back()">{{ t('resources.common.back') }}</NButton>
        <NButton type="primary" :loading="saving" :disabled="loading" @click="save">{{
          t('resources.common.save')
        }}</NButton>
      </template>
    </PageHeader>
    <AsyncReveal :ready="!loading">
      <div class="cards">
        <div ref="basicEl" class="nw-rise">
          <NCard
            :title="t('resources.persona.edit.basic')"
            size="small"
            :class="{ 'is-locked': locked.basic }"
          >
            <template v-if="locked.basic" #header-extra>
              <NButton size="small" @click="locked.basic = false">{{
                t('resources.persona.edit.unlock')
              }}</NButton>
            </template>
            <NForm label-placement="left" :label-width="100" size="small" :disabled="locked.basic">
              <NFormItem :label="t('resources.persona.edit.name')" required>
                <NInput v-model:value="form.name" :maxlength="100" />
              </NFormItem>
              <NFormItem v-if="!isNew" :label="t('resources.persona.edit.id')">
                <span class="mono">{{ id() }}</span>
              </NFormItem>
              <NFormItem :label="t('resources.persona.edit.recommended')">
                <NRadioGroup v-model:value="form.recommended">
                  <NRadio :value="true" :label="t('resources.common.yes')" />
                  <NRadio :value="false" :label="t('resources.common.no')" />
                </NRadioGroup>
              </NFormItem>
              <NFormItem :label="t('resources.persona.edit.price')" required>
                <PricingField
                  v-model:price-type="form.priceType"
                  v-model:price="form.price"
                  :types="consts?.priceTypes ?? []"
                  :emerald-closed="context?.emeraldClosed ?? false"
                  :disabled="locked.basic"
                />
              </NFormItem>
              <NFormItem :label="t('resources.persona.edit.chargeDesc')" required>
                <NInput v-model:value="form.chargeDesc" :maxlength="500" />
              </NFormItem>
            </NForm>
          </NCard>
        </div>
        <NCard
          :title="t('resources.persona.edit.manage')"
          size="small"
          class="nw-rise"
          :style="{ '--i': 1 }"
        >
          <NForm label-placement="left" :label-width="100" size="small">
            <NFormItem :label="t('resources.persona.edit.rarity')" required>
              <NSelect
                v-model:value="form.rarity"
                :options="rarityOptions"
                clearable
                class="narrow"
              />
            </NFormItem>
          </NForm>
          <PersonaPartsField
            v-model="selectedParts"
            :groups="consts?.personaTypes ?? []"
            :parts="parts"
          />
          <NForm label-placement="left" :label-width="100" size="small" class="dyeing">
            <NFormItem :label="t('resources.persona.edit.dyeing')" :show-feedback="false">
              <NInput
                v-model:value="form.dyeing"
                :maxlength="32"
                class="narrow"
                :placeholder="t('resources.persona.edit.dyeingPlaceholder')"
              />
            </NFormItem>
          </NForm>
        </NCard>
        <div ref="infoEl" class="nw-rise" :style="{ '--i': 2 }">
          <NCard
            :title="t('resources.persona.edit.info')"
            size="small"
            :class="{ 'is-locked': locked.info }"
          >
            <template v-if="locked.info" #header-extra>
              <NButton size="small" @click="locked.info = false">{{
                t('resources.persona.edit.unlock')
              }}</NButton>
            </template>
            <RichView
              v-if="locked.info"
              class="locked-rich"
              :html="form.descriptionHtml"
              tone="app"
            />
            <RichEditor
              v-else
              v-model:html="form.descriptionHtml"
              :placeholder="t('resources.persona.edit.infoPlaceholder')"
              :upload-image="uploadRichImage"
              :upload-image-file="uploadRichImageFile"
            />
          </NCard>
        </div>
        <div ref="imagesEl" class="nw-rise" :style="{ '--i': 3 }">
          <NCard
            :title="t('resources.persona.edit.images')"
            size="small"
            :class="{ 'is-locked': locked.images }"
          >
            <template #header-extra>
              <NButton v-if="locked.images" size="small" @click="locked.images = false">{{
                t('resources.persona.edit.unlock')
              }}</NButton>
              <PlaceholderButton
                v-else
                :label="t('placeholder.images')"
                :loading="placeholders.busy.value === 'images'"
                :disabled="!slots.length"
                @click="generateImages"
              />
            </template>
            <div v-if="slots.length" class="images" :class="{ 'is-disabled': locked.images }">
              <div v-for="slot in slots" :key="slot.id" class="images__slot">
                <span class="images__title">{{ slot.title }}</span>
                <ImageField
                  :url="images[slot.id]?.url ?? ''"
                  :name="images[slot.id]?.name ?? ''"
                  :width="slot.width"
                  :height="slot.height"
                  :max-bytes="IMAGE_MAX_BYTES"
                  :max-height="180"
                  :upload="uploader(slot)"
                  @update:url="(url: string) => setImage(slot.id, { url })"
                  @update:name="(name: string) => setImage(slot.id, { name })"
                />
              </div>
            </div>
            <p v-else class="hint">{{ t('resources.combo.images.none') }}</p>
          </NCard>
        </div>
      </div>
    </AsyncReveal>
  </PageLayout>
</template>

<style scoped>
.cards {
  display: grid;
  gap: var(--nw-sp-4);
}

.is-locked :deep(.n-card-content) {
  opacity: 0.6;
  transition: opacity var(--nw-dur) var(--nw-ease);
}

.is-disabled {
  pointer-events: none;
}

.narrow {
  width: 260px;
}

.dyeing {
  margin-top: var(--nw-sp-3);
}

.mono {
  font-family: var(--nw-mono);
  color: var(--nw-text-2);
}

.locked-rich {
  max-height: 320px;
  overflow: auto;
  padding: var(--nw-sp-3) var(--nw-sp-4);
  border-radius: var(--nw-radius-md);
  background: var(--nw-bg-raised);
  opacity: 0.8;
}

.hint {
  margin: var(--nw-sp-2) 0 0;
  font-size: var(--nw-fs-xs);
  color: var(--nw-text-3);
  white-space: pre-line;
}

.images {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  gap: var(--nw-sp-4);
  margin-top: var(--nw-sp-3);
}

.images__slot {
  display: grid;
  gap: var(--nw-sp-2);
}

.images__title {
  font-size: var(--nw-fs-sm);
  color: var(--nw-text-2);
}
</style>
