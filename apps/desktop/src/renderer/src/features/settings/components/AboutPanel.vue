<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { NAlert, NCard, NDataTable, NSpin, type DataTableColumns } from 'naive-ui'
import type { LicenseEntry } from '../../../../../shared/dto/app'
import logoUrl from '../../../assets/logo.svg'
import { useAbout } from '../composables/use-about'
import CardTitle from '../../../components/base/CardTitle.vue'
import InfoRow from '../../../components/base/InfoRow.vue'
import InfoRows from '../../../components/base/InfoRows.vue'
import { tableScrollX } from '../../../components/base/table-width'
import LicenseTextModal from './LicenseTextModal.vue'
import UpdateCard from './UpdateCard.vue'

/** 产品名不翻译；许可与仓库根目录的 LICENSE 一致。 */
const PRODUCT = 'NEMC Workbench'
const LICENSE = 'MIT'
const COPYRIGHT = 'Copyright (c) 2026 wuming233qwq'

const { t } = useI18n()
const { info, report, failure, loading, openLink } = useAbout()
const selected = ref<LicenseEntry | null>(null)

const columns = computed<DataTableColumns<LicenseEntry>>(() => [
  { title: t('settings.about.columns.name'), key: 'name', ellipsis: { tooltip: true } },
  { title: t('settings.about.columns.version'), key: 'version', width: 140 },
  { title: t('settings.about.columns.license'), key: 'license', width: 200 }
])
const rowProps = (row: LicenseEntry) => ({
  class: 'about__row',
  onClick: () => {
    if (typeof window !== 'undefined' && window.getSelection()?.toString().trim()) return
    selected.value = row
  }
})
</script>

<template>
  <div class="about">
    <NCard>
      <div class="hero">
        <img :src="logoUrl" alt="" class="hero__logo" />
        <div class="hero__main">
          <div class="hero__title">
            <h2>{{ PRODUCT }}</h2>
            <span v-if="info" class="hero__ver mono">{{ `v${info.version}` }}</span>
          </div>
          <p class="hero__tagline">{{ t('settings.about.tagline') }}</p>
        </div>
      </div>
      <InfoRows v-if="info" class="about__meta">
        <InfoRow :label="t('settings.about.license')">
          <span class="mono">{{ LICENSE }}</span>
        </InfoRow>
        <InfoRow :label="t('settings.about.copyright')">{{ COPYRIGHT }}</InfoRow>
        <InfoRow :label="t('settings.about.runtime')">
          <span class="mono">
            {{
              `Electron ${info.versions.electron} · Chromium ${info.versions.chrome} · Node ${info.versions.node}`
            }}
          </span>
        </InfoRow>
      </InfoRows>
    </NCard>

    <UpdateCard :version="info?.version ?? null" />

    <NCard>
      <template #header>
        <CardTitle
          :title="t('settings.about.thirdParty')"
          :help="t('settings.about.thirdPartyHelp')"
        />
      </template>
      <NAlert v-if="failure" type="error" :show-icon="true">{{
        t('settings.about.loadFailed')
      }}</NAlert>
      <NAlert
        v-else-if="report && !report.complete"
        type="info"
        :show-icon="true"
        class="about__alert"
      >
        {{ t('settings.about.incomplete') }}
      </NAlert>
      <NSpin :show="loading">
        <NDataTable
          :columns="columns"
          :scroll-x="tableScrollX(columns)"
          :data="report?.entries ?? []"
          :row-props="rowProps"
          :row-key="(row: LicenseEntry) => `${row.name}@${row.version}`"
          size="small"
          :max-height="420"
          virtual-scroll
        />
      </NSpin>
    </NCard>

    <LicenseTextModal :entry="selected" @close="selected = null" @open="openLink" />
  </div>
</template>

<style scoped>
.about {
  display: grid;
  gap: var(--nw-sp-4);
}

.hero {
  display: flex;
  align-items: center;
  gap: var(--nw-sp-5);
}

.hero__logo {
  flex: none;
  width: 80px;
  height: 80px;
  image-rendering: pixelated;
}

.hero__main {
  display: grid;
  gap: var(--nw-sp-2);
  min-width: 0;
}

.hero__title {
  display: flex;
  align-items: center;
  gap: var(--nw-sp-3);
}

.hero__title h2 {
  margin: 0;
  font-size: var(--nw-fs-xl);
  font-weight: 700;
  color: var(--nw-text);
}

.hero__ver {
  padding: 2px 8px;
  border: 1px solid var(--nw-border);
  border-radius: var(--nw-radius-sm);
  background: var(--nw-bg-panel);
  color: var(--nw-text-2);
}

.hero__tagline {
  margin: 0;
  color: var(--nw-text-2);
}

.about__meta {
  margin-top: var(--nw-sp-5);
  padding-top: var(--nw-sp-4);
  border-top: 1px solid var(--nw-border);
}

.mono {
  font-family: var(--nw-mono);
  font-size: var(--nw-fs-xs);
}

.about__alert {
  margin-bottom: var(--nw-sp-3);
}

:deep(.about__row) {
  cursor: pointer;
}
</style>
