<script setup lang="ts">
/**
 * 联机大厅专属项：反作弊、商业化内购、同步（只在原本已开启时出现）、成就功能与配置、建议游戏人数、
 * 房间限制人数、专区分类。规则见 docs/internal/platform/features/components.md §4.7.5。
 */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { NFormItem, NInputNumber, NSelect } from 'naive-ui'
import ImageField from '../../../../../components/domain/ImageField.vue'
import UploadSlot from '../../../../../components/domain/UploadSlot.vue'
import { useEditorState } from '../../composables/use-editor-state'
import { useUploads } from '../../composables/use-uploads'
import { emptyMedia } from '../../model/form'
import {
  competitiveId,
  setAchievement,
  setCommercial,
  setForceMax,
  setLobbySync,
  setLobbyTags,
  setMapSync,
  setPlayers
} from '../../model/lobby'
import { ACHIEVEMENT, ACHIEVEMENT_MAX_BYTES } from '../media/sizes'
import YesNo from '../shell/YesNo.vue'

const { t } = useI18n()
const { env, form, vis, fieldProps } = useEditorState()
const uploads = useUploads()
const lobby = computed(() => form.lobby)

const supportLabels = computed(
  () => [t('editor.lobby.support'), t('editor.lobby.unsupport')] as const
)

/** 商业化一经开启（详情里已开启）就不能关闭；同步时也锁定。 */
const commercialLocked = computed(() => lobby.value.sync || env.item?.lobby.commercial === true)

const mapTypes = computed(() =>
  (env.ctx.consts.subTypes['1'] ?? []).map((s) => ({ value: s.id, label: s.title }))
)

/** 竞技模式只能单独选；达到上限后其余选项锁定。 */
const tagOptions = computed(() => {
  const selected = lobby.value.tags
  const limit = env.ctx.consts.itemTagLimit
  const competitive = competitiveId(form, env)
  return env.ctx.consts.lobbyTags.map((tag) => ({
    value: tag.id,
    label: tag.title,
    disabled:
      (lobby.value.competitive && tag.id !== competitive) ||
      (selected.length >= limit && !selected.includes(tag.id))
  }))
})

async function pickConfig(): Promise<void> {
  const upload = await uploads.achievement()
  if (!upload) return
  form.lobby.achievementConfig = {
    ref: { kind: 'upload', uploadId: upload.uploadId },
    name: upload.fileName,
    addVersion: false
  }
}

function setBackgroundUrl(url: string): void {
  if (!url) form.lobby.achievementBackground = emptyMedia()
}
</script>

<template>
  <template v-if="vis.lobbyBasics">
    <NFormItem :label="t('editor.lobby.antiCheat')" required>
      <YesNo v-model:value="form.lobby.antiCheat" :labels="supportLabels" />
    </NFormItem>
    <NFormItem :label="t('editor.lobby.commercial')" required>
      <YesNo
        :value="lobby.commercial"
        :labels="supportLabels"
        :disabled="commercialLocked"
        @update:value="(v: boolean) => setCommercial(form, v)"
      />
    </NFormItem>
  </template>
  <NFormItem v-if="vis.mapSync" :label="t('editor.lobby.mapSync')">
    <YesNo :value="lobby.sync" @update:value="(v: boolean) => setMapSync(form, v)" />
  </NFormItem>
  <NFormItem v-if="vis.lobbySync" :label="t('editor.lobby.lobbySync')">
    <YesNo
      :value="lobby.sync"
      :disabled="lobby.commercial"
      @update:value="(v: boolean) => setLobbySync(form, env, v)"
    />
  </NFormItem>
  <NFormItem v-if="vis.lobbyMapType" :label="t('editor.lobby.mapType')" required>
    <NSelect
      v-model:value="form.subType"
      :options="mapTypes"
      :placeholder="t('editor.resource.subPlaceholder')"
    />
  </NFormItem>
  <template v-if="vis.achievement">
    <NFormItem :label="t('editor.lobby.achievement')" required>
      <YesNo
        :value="lobby.achievement"
        :labels="supportLabels"
        @update:value="(v: boolean) => setAchievement(form, v)"
      />
    </NFormItem>
    <template v-if="vis.achievementFiles">
      <NFormItem
        :label="t('editor.lobby.achievementConfig')"
        required
        v-bind="fieldProps('achievementConfig')"
      >
        <UploadSlot
          kind="file"
          :accept="['zip']"
          :file-name="lobby.achievementConfig?.name ?? ''"
          :loading="uploads.busy.value === 'achievement'"
          @pick="pickConfig"
          @remove="form.lobby.achievementConfig = null"
        />
      </NFormItem>
      <NFormItem
        :label="t('editor.lobby.achievementBackground')"
        required
        v-bind="fieldProps('achievementBackground')"
      >
        <ImageField
          :url="lobby.achievementBackground.url"
          :name="lobby.achievementBackground.name"
          :width="ACHIEVEMENT.width"
          :height="ACHIEVEMENT.height"
          :max-bytes="ACHIEVEMENT_MAX_BYTES"
          :max-height="260"
          :upload="uploads.cropped(form.lobby.achievementBackground, ACHIEVEMENT)"
          @update:url="setBackgroundUrl"
        />
      </NFormItem>
    </template>
  </template>
  <template v-if="vis.lobbyPlayers">
    <NFormItem :label="t('editor.lobby.players')">
      <div class="players">
        <NInputNumber
          :value="lobby.minNum"
          :min="0"
          :max="10"
          :step="1"
          class="players__input"
          @update:value="
            (v: number | null) => setPlayers(form, 'min', { value: v ?? 0, previous: lobby.minNum })
          "
        />
        <span class="players__dash">-</span>
        <NInputNumber
          :value="lobby.maxNum"
          :min="0"
          :max="10"
          :step="1"
          class="players__input"
          @update:value="
            (v: number | null) => setPlayers(form, 'max', { value: v ?? 0, previous: lobby.maxNum })
          "
        />
      </div>
    </NFormItem>
    <NFormItem :label="t('editor.lobby.forceMax')">
      <NInputNumber
        :value="lobby.forceMaxNum"
        :min="2"
        :max="10"
        :step="1"
        class="players__input"
        @update:value="(v: number | null) => setForceMax(form, v ?? 2)"
      />
    </NFormItem>
    <NFormItem :label="t('editor.lobby.tags')" required v-bind="fieldProps('lobbyTags')">
      <NSelect
        :value="lobby.tags"
        multiple
        :options="tagOptions"
        :placeholder="t('editor.lobby.tagsPlaceholder')"
        @update:value="(v: number[]) => setLobbyTags(form, env, v)"
      />
    </NFormItem>
  </template>
</template>

<style scoped>
.players {
  display: flex;
  align-items: center;
  gap: var(--nw-sp-2);
}

.players__input {
  width: 140px;
}

.players__dash {
  color: var(--nw-text-2);
}
</style>
