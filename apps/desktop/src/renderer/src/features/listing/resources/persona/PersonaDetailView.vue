<script setup lang="ts">
/** 个性化皮肤详情：基本信息、资源管理（类别、品级、子部件、染色）、详情介绍与图片集（pe-resources.md 三 §4）。 */
import { computed, shallowRef } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { NButton, NCard, NDescriptions, NDescriptionsItem, NTag } from 'naive-ui'
import type {
  PersonaDetailView,
  PersonaPart,
  ResourcesContextView
} from '../../../../../../shared/dto/resources'
import AsyncReveal from '../../../../components/base/AsyncReveal.vue'
import PageHeader from '../../../../components/base/PageHeader.vue'
import RichView from '../../../../components/domain/rich/RichView.vue'
import { useRequest } from '../../../../composables/use-request'
import PageLayout from '../../../../layouts/PageLayout.vue'
import { personaApi, resourcesApi } from '../resources-api'
import { personaSlots, priceTypeTitle } from './persona-format'

const i18n = useI18n()
const { t } = i18n
const route = useRoute()
const router = useRouter()
const { run } = useRequest()
const id = computed(() => String(route.params['id'] ?? ''))
const context = shallowRef<ResourcesContextView | null>(null)
const detail = shallowRef<PersonaDetailView | null>(null)
const parts = shallowRef<PersonaPart[]>([])
const loading = shallowRef(false)

const consts = computed(() => context.value?.consts)
const category = computed(
  () => consts.value?.peTypes.find((p) => p.id === 7)?.title || t('resources.types.t7')
)
const rarity = computed(() => {
  const value = detail.value?.rarity
  if (value === null || value === undefined) return null
  return consts.value?.rarities.find((r) => r.id === value)?.title ?? String(value)
})
const price = computed(() => {
  const d = detail.value
  return d ? `${priceTypeTitle(consts.value?.priceTypes ?? [], d.priceType, i18n)} ${d.price}` : ''
})
const slotTitle = computed(() => personaSlots(consts.value)[0]?.title ?? '')
const partsOf = (subTypeId: number) => parts.value.filter((p) => p.subTypeId === subTypeId)

async function load(): Promise<void> {
  loading.value = true
  try {
    const [ctx, d] = await Promise.all([
      run(() => resourcesApi.context()),
      run(() => personaApi.detail(id.value))
    ])
    context.value = ctx ?? null
    detail.value = d ?? null
    if (d) parts.value = (await run(() => personaApi.parts([...d.partIds]))) ?? []
  } finally {
    loading.value = false
  }
}

// 在 setup 中开始读取，首帧即处于加载状态
void load()
</script>

<template>
  <PageLayout>
    <PageHeader
      :title="t('resources.persona.detail.title')"
      :crumbs="[t('nav.groups.works'), t('nav.listing'), t('resources.persona.title')]"
    >
      <template #actions>
        <NButton @click="router.back()">{{ t('resources.common.back') }}</NButton>
        <NButton
          type="primary"
          @click="router.replace({ name: 'listingPersonaEdit', params: { id } })"
          >{{ t('resources.common.edit') }}</NButton
        >
      </template>
    </PageHeader>
    <AsyncReveal :ready="!loading">
      <div v-if="detail" class="cards">
        <NCard :title="t('resources.persona.edit.basic')" size="small" class="nw-rise">
          <NDescriptions :column="2" label-placement="left" size="small">
            <NDescriptionsItem :label="t('resources.persona.edit.name')">{{
              detail.name
            }}</NDescriptionsItem>
            <NDescriptionsItem :label="t('resources.persona.edit.id')">{{
              detail.id
            }}</NDescriptionsItem>
            <NDescriptionsItem :label="t('resources.persona.edit.recommended')">{{
              t(detail.recommended ? 'resources.common.yes' : 'resources.common.no')
            }}</NDescriptionsItem>
            <NDescriptionsItem :label="t('resources.persona.detail.price')">{{
              price
            }}</NDescriptionsItem>
            <NDescriptionsItem :label="t('resources.persona.edit.chargeDesc')">{{
              detail.chargeDesc
            }}</NDescriptionsItem>
          </NDescriptions>
        </NCard>
        <NCard
          :title="t('resources.persona.edit.manage')"
          size="small"
          class="nw-rise"
          :style="{ '--i': 1 }"
        >
          <NDescriptions :column="1" label-placement="left" size="small">
            <NDescriptionsItem :label="t('resources.persona.edit.category')">{{
              category
            }}</NDescriptionsItem>
            <NDescriptionsItem v-if="rarity !== null" :label="t('resources.persona.edit.rarity')">{{
              rarity
            }}</NDescriptionsItem>
          </NDescriptions>
          <section v-for="group in consts?.personaTypes ?? []" :key="group.id" class="group">
            <h4>{{ t('resources.persona.edit.parts', { group: group.title }) }}</h4>
            <div v-for="sub in group.subTypes" :key="sub.id" class="group__row">
              <span class="group__label">{{ sub.title }}</span>
              <NTag v-for="p in partsOf(sub.id)" :key="p.id" size="small" :bordered="false">{{
                `${p.name}/${p.id}`
              }}</NTag>
            </div>
          </section>
          <NDescriptions :column="1" label-placement="left" size="small" class="dyeing">
            <NDescriptionsItem :label="t('resources.persona.edit.dyeing')">{{
              detail.dyeing || '-'
            }}</NDescriptionsItem>
          </NDescriptions>
        </NCard>
        <NCard
          :title="t('resources.persona.detail.intro')"
          size="small"
          class="nw-rise"
          :style="{ '--i': 2 }"
        >
          <RichView :html="detail.descriptionHtml" tone="app" />
        </NCard>
        <NCard
          :title="t('resources.persona.detail.gallery', { name: detail.name })"
          size="small"
          class="nw-rise"
          :style="{ '--i': 3 }"
        >
          <figure v-if="detail.iconUrl" class="gallery nw-rise">
            <img :src="detail.iconUrl" alt="" />
            <figcaption v-if="slotTitle">{{ slotTitle }}</figcaption>
          </figure>
        </NCard>
      </div>
    </AsyncReveal>
  </PageLayout>
</template>

<style scoped>
.cards {
  display: grid;
  gap: var(--nw-sp-4);
}

.group {
  display: grid;
  gap: var(--nw-sp-2);
  margin-top: var(--nw-sp-3);
}

.group h4 {
  margin: 0;
  font-size: var(--nw-fs-sm);
  font-weight: 600;
  color: var(--nw-text-2);
}

.group__row {
  display: flex;
  align-items: center;
  gap: var(--nw-sp-2);
  flex-wrap: wrap;
}

.group__label {
  min-width: 100px;
  font-size: var(--nw-fs-sm);
  color: var(--nw-text-3);
}

.dyeing {
  margin-top: var(--nw-sp-3);
}

.text {
  margin: 0;
  white-space: pre-line;
}

.gallery {
  display: inline-grid;
  gap: var(--nw-sp-1);
  margin: 0;
}

.gallery img {
  max-width: 240px;
  max-height: 240px;
  border-radius: var(--nw-radius-md);
}

.gallery figcaption {
  font-size: var(--nw-fs-xs);
  color: var(--nw-text-3);
}
</style>
