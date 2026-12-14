<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { urlAllegato } from '../lib/archivio'
import type { Media } from '../lib/tipi'

const props = defineProps<{ media: Media }>()
const url = ref('')
const errore = ref('')

onMounted(async () => {
  try {
    url.value = await urlAllegato(props.media.percorso, props.media.mime)
  } catch (e) {
    errore.value = e instanceof Error ? e.message : String(e)
  }
})
</script>

<template>
  <p v-if="errore" class="tenue" style="margin-top: 8px">{{ errore }}</p>
  <template v-else-if="url">
    <audio v-if="media.tipo === 'audio'" controls preload="metadata" :src="url"></audio>
    <img v-else class="foto-nota" :src="url" alt="Foto allegata" />
  </template>
  <p v-else class="tenue" style="margin-top: 8px">Carico l'allegato…</p>
</template>
