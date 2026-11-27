<script setup lang="ts">
/**
 * 添加成员：按昵称查找后邀请（account-center.md §8.2）。
 * 网页端每输入一个字就查找一次，这里停止输入 400ms 后再查找。
 */
import { isOk } from '@workbench/shared'
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { NAvatar, NButton, NInput, NSpin, useDialog } from 'naive-ui'
import { Search } from 'lucide-vue-next'
import type { MemberCandidateView } from '../../../../../shared/dto/developer'
import AppDialog from '../../../components/base/AppDialog.vue'
import { useRequest } from '../../../composables/use-request'
import { developerApi } from '../developer-api'

const props = defineProps<{ show: boolean; existing: readonly string[] }>()
const emit = defineEmits<{ close: []; added: []; locate: [nickname: string] }>()
const { t } = useI18n()
const dialog = useDialog()
const { run, failureText } = useRequest()

type State = 'idle' | 'required' | 'exists' | 'searching' | 'found' | 'error'
const nickname = ref('')
const state = ref<State>('idle')
const candidate = ref<MemberCandidateView | null>(null)
const errorText = ref('')
let timer: ReturnType<typeof setTimeout> | undefined
let sequence = 0

const trimmed = computed(() => nickname.value.trim())

/** 返回是否找到；过期的查找结果被丢弃。 */
async function validate(): Promise<boolean> {
  const name = trimmed.value
  const id = ++sequence
  candidate.value = null
  const local: State | null = !name ? 'required' : props.existing.includes(name) ? 'exists' : null
  state.value = local ?? 'searching'
  if (local) return false
  const result = await developerApi.searchMember(name)
  if (id !== sequence) return false
  if (isOk(result)) {
    candidate.value = result.value
    state.value = 'found'
    return true
  }
  errorText.value = failureText(result) ?? ''
  state.value = 'error'
  return false
}

watch(nickname, () => {
  clearTimeout(timer)
  if (props.show) timer = setTimeout(() => void validate(), 400)
})

// 关闭时清空，下次打开从空白开始
watch(
  () => props.show,
  (show) => {
    if (show) return
    sequence += 1
    nickname.value = ''
    state.value = 'idle'
    candidate.value = null
  }
)

onBeforeUnmount(() => clearTimeout(timer))

function submit(): void {
  const name = trimmed.value
  dialog.warning({
    title: t('developer.members.addDialog.confirmTitle'),
    content: t('developer.members.addDialog.confirm', { name }),
    positiveText: t('developer.members.add'),
    negativeText: t('common.cancel'),
    onPositiveClick: async () => {
      // 与网页端一样，提交前再查找一次
      if (!(await validate())) return
      const done = await run(
        () => developerApi.addMember(name),
        t('developer.members.addDialog.added')
      )
      if (done !== undefined) emit('added')
    }
  })
}
</script>

<template>
  <AppDialog
    :show="show"
    :title="t('developer.members.addDialog.title')"
    size="sm"
    :mask-closable="false"
    @close="emit('close')"
  >
    <div class="add">
      <p class="add__desc">{{ t('developer.members.addDialog.desc') }}</p>
      <NInput
        v-model:value="nickname"
        :maxlength="16"
        clearable
        :placeholder="t('developer.members.addDialog.placeholder')"
        :status="
          state === 'required' || state === 'error' || state === 'exists' ? 'error' : undefined
        "
      >
        <template #prefix><Search :size="14" /></template>
      </NInput>
      <Transition name="nw-fade" mode="out-in">
        <div :key="state" class="add__state">
          <NSpin
            v-if="state === 'searching'"
            :size="14"
            :description="t('developer.members.addDialog.searching')"
          />
          <span v-else-if="state === 'required'" class="is-error">{{
            t('developer.members.addDialog.required')
          }}</span>
          <NButton
            v-else-if="state === 'exists'"
            text
            type="warning"
            @click="emit('locate', trimmed)"
            >{{ t('developer.members.addDialog.exists') }}</NButton
          >
          <span v-else-if="state === 'error'" class="is-error">{{ errorText }}</span>
          <div v-else-if="state === 'found' && candidate" class="add__found">
            <span>{{ t('developer.members.addDialog.found') }}</span>
            <NAvatar v-if="candidate.avatarUrl" :size="28" round :src="candidate.avatarUrl" />
            <NAvatar v-else :size="28" round>{{ candidate.nickname.slice(0, 1) }}</NAvatar>
            <b>{{ candidate.nickname }}</b>
          </div>
        </div>
      </Transition>
    </div>
    <template #action>
      <div class="add__actions">
        <NButton @click="emit('close')">{{ t('common.cancel') }}</NButton>
        <NButton type="primary" :disabled="state !== 'found'" @click="submit">{{
          t('developer.members.add')
        }}</NButton>
      </div>
    </template>
  </AppDialog>
</template>

<style scoped>
.add {
  display: grid;
  gap: var(--nw-sp-3);
}

.add__desc {
  margin: 0;
  color: var(--nw-text-2);
}

.add__state {
  min-height: 28px;
  display: flex;
  align-items: center;
  font-size: var(--nw-fs-sm);
}

.add__found {
  display: flex;
  align-items: center;
  gap: var(--nw-sp-2);
}

.is-error {
  color: var(--nw-error);
}

.add__actions {
  display: flex;
  justify-content: flex-end;
  gap: var(--nw-sp-2);
}
</style>
