<script setup lang="ts">
/** 首页顶部：统一左对齐面包屑与问候标题，右侧紧凑胶囊计数条（已上架、审核中、未读）。 */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import type { AccountView } from '../../../../../shared/dto/accounts'
import SessionStateTag from '../../../components/domain/SessionStateTag.vue'

export interface HeroCounter {
  readonly key: string
  readonly label: string
  readonly value: number | null
  readonly tone: string
}

const props = defineProps<{ account: AccountView | null; counters: readonly HeroCounter[] }>()
const emit = defineEmits<{ open: [key: string] }>()
const { t, locale } = useI18n()

const greeting = computed(() => {
  const h = new Date().getHours()
  const part = h < 11 ? 'morning' : h < 13 ? 'noon' : h < 18 ? 'afternoon' : 'evening'
  return t(`home.greeting.${part}`, { name: props.account?.name ?? '' })
})
const today = computed(() =>
  new Intl.DateTimeFormat(locale.value, {
    month: 'short',
    day: 'numeric',
    weekday: 'short'
  }).format(new Date())
)
const showSessionAlert = computed(() =>
  Boolean(props.account?.session && props.account.session.state !== 'active')
)
</script>

<template>
  <header class="hero nw-rise">
    <div class="hero__main">
      <div class="hero__crumbs">
        <span>{{ t('nav.groups.create') }}</span>
        <span>{{ t('nav.home') }}</span>
        <span class="hero__date">{{ today }}</span>
      </div>
      <div class="hero__title-row">
        <h1>{{ greeting }}</h1>
        <SessionStateTag v-if="showSessionAlert" :session="account?.session ?? null" size="small" />
      </div>
    </div>
    <div class="hero__counters">
      <button
        v-for="(c, i) in counters"
        :key="c.key"
        type="button"
        class="hero__counter nw-rise"
        :style="{ '--i': i + 1, '--tone': `var(--nw-${c.tone})` }"
        @click="emit('open', c.key)"
      >
        <i />
        <span>{{ c.label }}</span>
        <b>{{ c.value ?? '—' }}</b>
      </button>
    </div>
  </header>
</template>

<style scoped>
.hero {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: var(--nw-sp-4);
}

.hero__main {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  min-width: 0;
}

.hero__crumbs {
  display: flex;
  align-items: center;
  gap: var(--nw-sp-1);
  font-size: var(--nw-fs-xs);
  line-height: 18px;
  color: var(--nw-text-3);
}

.hero__crumbs span:nth-child(2)::before {
  content: '/';
  margin-right: var(--nw-sp-1);
}

.hero__date::before {
  content: '·';
  margin: 0 5px 0 2px;
}

.hero__title-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--nw-sp-2);
  margin-top: 2px;
}

.hero__title-row h1 {
  margin: 0;
  font-size: var(--nw-fs-xl);
  font-weight: 600;
  line-height: 1.3;
  letter-spacing: -0.02em;
  color: var(--nw-text);
}

.hero__counters {
  display: inline-flex;
  align-items: center;
  padding: 4px;
  border: 1px solid var(--nw-border);
  border-radius: var(--nw-radius-lg);
  background: var(--nw-bg-raised);
}

.hero__counter {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 12px;
  border: 0;
  border-radius: var(--nw-radius-md);
  background: transparent;
  color: var(--nw-text-2);
  font: inherit;
  font-size: var(--nw-fs-xs);
  white-space: nowrap;
  cursor: pointer;
  transition:
    background-color var(--nw-dur-fast) var(--nw-ease),
    color var(--nw-dur-fast) var(--nw-ease);
}

.hero__counter + .hero__counter::before {
  content: '';
  position: absolute;
  left: 0;
  top: 6px;
  bottom: 6px;
  width: 1px;
  background: var(--nw-border);
}

.hero__counter:hover {
  background: color-mix(in srgb, var(--nw-bg-strong) 62%, transparent);
  color: var(--nw-text);
}

.hero__counter i {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--tone);
  flex: none;
}

.hero__counter b {
  font-family: var(--nw-mono);
  font-size: var(--nw-fs);
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  color: var(--nw-text);
  transition: color var(--nw-dur-fast) var(--nw-ease);
}

.hero__counter:hover b {
  color: var(--tone);
}
</style>
