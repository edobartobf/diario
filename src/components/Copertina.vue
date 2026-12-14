<script setup lang="ts">
import type { Libro } from '../lib/tipi'

defineProps<{ libro: Libro; larghezza: number }>()
</script>

<template>
  <img v-if="libro.copertina" :src="libro.copertina" alt="" class="copertina" :style="{ width: `${larghezza}px`, height: `${larghezza * 1.5}px` }" />
  <span v-else class="copertina finta" :style="{ width: `${larghezza}px`, height: `${larghezza * 1.5}px`, fontSize: `${Math.max(10, larghezza / 7)}px` }">{{ libro.titolo }}</span>
</template>
