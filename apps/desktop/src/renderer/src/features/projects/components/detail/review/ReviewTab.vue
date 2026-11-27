<script setup lang="ts">
/** 审查标签页：模拟审查（打包内容、Python 环境、上次审查与开始审查）与审查结果，自上而下排列。 */
import { computed, onMounted } from 'vue'
import type { ProjectDetail } from '../../../../../../../shared/dto/projects'
import AsyncReveal from '../../../../../components/base/AsyncReveal.vue'
import LoadingSkeleton from '../../../../../components/base/LoadingSkeleton.vue'
import { usePythonStatus, useReview } from '../../../composables/use-review'
import ReviewResultCard from './ReviewResultCard.vue'
import ReviewRunCard from './ReviewRunCard.vue'

const props = defineProps<{ project: ProjectDetail }>()
const review = useReview(computed(() => props.project.id))
const python = usePythonStatus()

onMounted(python.load)
</script>

<template>
  <AsyncReveal :ready="review.loaded.value">
    <template #placeholder>
      <div class="stack">
        <LoadingSkeleton :count="2" :height="160" />
      </div>
    </template>
    <div class="stack">
      <ReviewRunCard
        class="nw-rise"
        :project="project"
        :python="python.status.value"
        :python-loaded="python.loaded.value"
        :last="review.last.value"
        :running="review.running.value"
        :cancelling="review.cancelling.value"
        @start="review.start"
        @cancel="review.cancel"
      />
      <ReviewResultCard
        class="nw-rise"
        :style="{ '--i': 1 }"
        :project-name="project.name"
        :result="review.last.value"
        @open-file="review.openFile"
        @open-doc="review.openDoc"
      />
    </div>
  </AsyncReveal>
</template>

<style scoped>
.stack {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--nw-sp-4);
}
</style>
