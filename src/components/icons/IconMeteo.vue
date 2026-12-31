<script setup>
import { computed } from 'vue'

// Code OpenWeatherMap, ex: '01d' (soleil), '10n' (pluie, nuit).
const props = defineProps({ code: { type: String, default: '01d' } })

const type = computed(() => props.code.slice(0, 2))
const nuit = computed(() => props.code.endsWith('n'))
const degage = computed(() => ['01', '02', '10'].includes(type.value))
const nuage = computed(() => !['01', '50'].includes(type.value))
</script>

<template>
  <svg viewBox="0 0 96 96" aria-hidden="true">
    <g v-if="degage" :transform="type === '01' ? '' : 'translate(14 -10) scale(.8)'">
      <path v-if="nuit" d="M62 60A28 28 0 1 1 42 22a23 23 0 0 0 20 38Z" fill="#6d86a8" />
      <template v-else>
        <circle cx="48" cy="48" r="18" fill="#f5bd45" />
        <path
          class="rayons"
          d="M48 12v8M48 76v8M12 48h8M76 48h8M22.500 22.500l5.700 5.700M67.800 67.800l5.700 5.700M73.500 22.500l-5.700 5.700M28.200 67.800l-5.700 5.700"
          stroke="#f5bd45" stroke-width="6" stroke-linecap="round"
        />
      </template>
    </g>
    <path v-if="nuage" class="nuage" d="M28 68a16 16 0 0 1-1-32 21 21 0 0 1 40-2 17 17 0 0 1 1 34Z" :fill="type === '02' || type === '03' ? '#b9cbc6' : '#8ba39c'" />
    <path v-if="type === '09' || type === '10'" class="pluie" d="M34 76l-4 10M49 76l-4 10M64 76l-4 10" stroke="#2f7fa8" stroke-width="5" stroke-linecap="round" />
    <path v-if="type === '11'" class="eclair" d="M52 58 38 77h11l-5 15 17-21H50Z" fill="#f5bd45" />
    <path v-if="type === '13'" d="M34 80h.1M48 86h.1M62 80h.1" stroke="#2f7fa8" stroke-width="8" stroke-linecap="round" />
    <path v-if="type === '50'" d="M18 34h48M30 48h48M18 62h48" stroke="#8ba39c" stroke-width="7" stroke-linecap="round" />
  </svg>
</template>

<style scoped>
.rayons { transform-origin: 48px 48px; animation: tourner 40s linear infinite; }
.nuage { animation: flotter 5s ease-in-out infinite alternate; }
.pluie { animation: tomber 0.9s linear infinite; }
.eclair { animation: eclairer 3.5s linear infinite; }

@keyframes tourner { to { transform: rotate(360deg); } }
@keyframes flotter { from { transform: translateX(-2px); } to { transform: translateX(3px); } }
@keyframes tomber { from { transform: translate(2px, -5px); opacity: 0; } 40% { opacity: 1; } to { transform: translate(-2px, 6px); opacity: 0; } }
@keyframes eclairer { 0%, 86%, 92%, 100% { opacity: 1; } 89%, 95% { opacity: 0.25; } }
</style>
