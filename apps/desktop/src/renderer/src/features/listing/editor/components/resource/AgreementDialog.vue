<script setup lang="ts">
/** 《模组畅玩计划合作协议》：个人开发者取 _1，其余取 _2；正文为主进程转好的纯文本。 */
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { NSpin } from 'naive-ui'
import AppDialog from '../../../../../components/base/AppDialog.vue'
import { useRequest } from '../../../../../composables/use-request'
import { editorApi } from '../../editor-api'

const props = defineProps<{ show: boolean; individual: boolean }>()
const emit = defineEmits<{ close: [] }>()
const { t } = useI18n()
const { run } = useRequest()
const text = ref('')
const loading = ref(false)

watch(
  () => props.show,
  async (show) => {
    if (!show || text.value) return
    loading.value = true
    const type = props.individual ? 'subscription_dev_agreement_1' : 'subscription_dev_agreement_2'
    const agreement = await run(() => editorApi.agreement(type))
    loading.value = false
    text.value = agreement?.text ?? ''
  }
)
</script>

<template>
  <AppDialog
    :show="show"
    :title="t('editor.resource.planAgreementTitle')"
    size="lg"
    @close="emit('close')"
  >
    <NSpin :show="loading">
      <p class="agreement nw-selectable">{{ text }}</p>
    </NSpin>
  </AppDialog>
</template>

<style scoped>
.agreement {
  min-height: 120px;
  margin: 0;
  line-height: 1.7;
  white-space: pre-line;
}
</style>
