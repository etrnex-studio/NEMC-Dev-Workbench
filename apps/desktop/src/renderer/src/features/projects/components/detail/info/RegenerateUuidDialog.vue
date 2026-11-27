<script setup lang="ts">
/** 重新生成包的 UUID 前的确认：本项目要改写的文件与推送设置的重置；其他项目的依赖要另外勾选才一起改写。 */
import { ref, shallowRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton, NCheckbox } from 'naive-ui'
import type { UuidPlanView } from '../../../../../../../shared/dto/projects'
import AppDialog from '../../../../../components/base/AppDialog.vue'

const props = defineProps<{ plan: UuidPlanView | null; busy: boolean }>()
const emit = defineEmits<{ close: []; submit: [withOthers: boolean] }>()
const { t } = useI18n()
const withOthers = ref(false)
/** 关闭的过渡中仍显示上一次的内容。 */
const view = shallowRef<UuidPlanView | null>(null)

watch(
  () => props.plan,
  (plan) => {
    if (!plan) return
    view.value = plan
    withOthers.value = false
  },
  { immediate: true }
)
</script>

<template>
  <AppDialog
    :show="plan !== null"
    :title="t('projects.info.packs.uuid.title')"
    size="md"
    :mask-closable="false"
    @close="emit('close')"
  >
    <div v-if="view" class="body">
      <p class="lead">
        {{ t('projects.info.packs.uuid.lead', { name: view.name, n: view.modules }) }}
      </p>
      <div class="row">
        <span class="row__label">{{ t('projects.info.packs.uuid.current') }}</span>
        <span class="mono">{{ view.uuid }}</span>
      </div>
      <section class="section">
        <div class="section__title">{{ t('projects.info.packs.uuid.own') }}</div>
        <ul class="files">
          <li v-for="f in view.files" :key="f" class="mono">{{ f }}</li>
        </ul>
        <p v-if="view.resets" class="warn">
          {{ t('projects.info.packs.uuid.resets', { n: view.resets }) }}
        </p>
      </section>
      <section v-if="view.others.length" class="section">
        <div class="section__title">{{ t('projects.info.packs.uuid.others') }}</div>
        <div v-for="p in view.others" :key="p.id" class="project">
          <span class="project__name">{{ p.name }}</span>
          <span v-for="f in p.files" :key="f" class="mono">{{ f }}</span>
        </div>
        <NCheckbox v-model:checked="withOthers" class="confirm">
          {{ t('projects.info.packs.uuid.withOthers', { n: view.others.length }) }}
        </NCheckbox>
      </section>
      <section v-if="view.kept.length" class="section">
        <div class="section__title">{{ t('projects.info.packs.uuid.kept') }}</div>
        <p class="muted">{{ t('projects.info.packs.uuid.keptReason') }}</p>
        <div class="row">
          <span class="row__label">{{ t('projects.info.packs.uuid.holders') }}</span>
          <span class="holders">
            <span v-for="h in view.holders" :key="`${h.project}/${h.path}`" class="project">
              <span>{{ h.project }}</span>
              <span class="mono">{{ h.path }}</span>
            </span>
          </span>
        </div>
        <div v-for="p in view.kept" :key="p.id" class="project project--kept">
          <span class="project__name">{{ p.name }}</span>
          <span v-for="f in p.files" :key="f" class="mono">{{ f }}</span>
        </div>
      </section>
    </div>
    <template #action>
      <div class="actions">
        <NButton :disabled="busy" @click="emit('close')">{{ t('common.cancel') }}</NButton>
        <NButton type="primary" :loading="busy" @click="emit('submit', withOthers)">
          {{ t('projects.info.packs.uuid.go') }}
        </NButton>
      </div>
    </template>
  </AppDialog>
</template>

<style scoped>
.body {
  display: grid;
  gap: var(--nw-sp-3);
}

.lead {
  margin: 0;
  color: var(--nw-text-2);
}

.row {
  display: flex;
  align-items: baseline;
  gap: var(--nw-sp-3);
}

.row__label {
  flex: none;
  color: var(--nw-text-3);
  font-size: var(--nw-fs-sm);
}

.section {
  display: grid;
  gap: var(--nw-sp-2);
}

.section__title {
  color: var(--nw-text-2);
  font-weight: 600;
}

.files {
  display: grid;
  gap: var(--nw-sp-1);
  margin: 0;
  padding: 0;
  list-style: none;
}

.holders {
  display: grid;
  gap: var(--nw-sp-1);
}

.project {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: var(--nw-sp-1) var(--nw-sp-3);
}

.project__name {
  font-weight: 600;
}

.project--kept {
  color: var(--nw-text-3);
}

.confirm {
  margin-top: var(--nw-sp-1);
}

.mono {
  font-family: var(--nw-mono);
  font-size: var(--nw-fs-sm);
  overflow-wrap: anywhere;
}

.warn {
  margin: 0;
  color: var(--nw-warning);
  font-size: var(--nw-fs-sm);
}

.muted {
  margin: 0;
  color: var(--nw-text-3);
  font-size: var(--nw-fs-sm);
}

.actions {
  display: flex;
  justify-content: flex-end;
  gap: var(--nw-sp-2);
}
</style>
