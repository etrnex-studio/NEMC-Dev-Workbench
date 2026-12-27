<script setup lang="ts">
/** 资源库：项目、构建产物、测试数据与缓存所在的目录；未设置时显示建议位置。 */
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton, NCard } from 'naive-ui'
import type { LibraryStatus } from '../../../../../shared/dto/projects'
import { useRequest } from '../../../composables/use-request'
import AsyncReveal from '../../../components/base/AsyncReveal.vue'
import CardTitle from '../../../components/base/CardTitle.vue'
import InfoRow from '../../../components/base/InfoRow.vue'
import InfoRows from '../../../components/base/InfoRows.vue'
import StatusDot from '../../../components/base/StatusDot.vue'
import { libraryApi } from '../library-api'

const { t } = useI18n()
const { run } = useRequest()
const status = ref<LibraryStatus | null>(null)
/** 资源库的位置定下或换了：存储卡片据此重新读取。 */
const emit = defineEmits<{ changed: [] }>()
const busy = ref(false)

async function apply(action: 'status' | 'confirm' | 'choose') {
  busy.value = true
  try {
    const next = await run(libraryApi[action])
    status.value = next ?? status.value
    if (next && action !== 'status') emit('changed')
  } finally {
    busy.value = false
  }
}

onMounted(() => apply('status'))
</script>

<template>
  <NCard>
    <template #header>
      <CardTitle :title="t('settings.library.title')" :help="t('settings.library.help')" />
    </template>
    <template v-if="status" #header-extra>
      <span class="state-plain">
        <StatusDot :tone="status.configured ? 'success' : 'muted'" />
        {{ status.configured ? t('settings.library.ready') : t('settings.library.unset') }}
      </span>
    </template>
    <AsyncReveal :ready="status !== null">
      <div v-if="status" class="body">
        <InfoRows>
          <InfoRow
            :label="
              status.configured ? t('settings.library.path') : t('settings.library.suggested')
            "
            :path="status.path"
          />
        </InfoRows>
        <div class="actions">
          <NButton
            v-if="!status.configured"
            type="primary"
            size="small"
            :loading="busy"
            @click="apply('confirm')"
          >
            {{ t('settings.library.useSuggested') }}
          </NButton>
          <NButton size="small" :disabled="busy" @click="apply('choose')">
            {{ t('settings.library.choose') }}
          </NButton>
          <NButton v-if="status.configured" size="small" quaternary @click="run(libraryApi.open)">
            {{ t('settings.library.open') }}
          </NButton>
        </div>
      </div>
    </AsyncReveal>
  </NCard>
</template>

<style scoped>
.state-plain {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: var(--nw-fs-xs);
  color: var(--nw-text-2);
}

.body {
  display: grid;
  gap: var(--nw-sp-3);
}

.actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--nw-sp-2);
}
</style>
