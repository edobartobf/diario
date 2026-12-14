<script setup lang="ts">
import { ref } from 'vue'
import { RouterLink } from 'vue-router'
import { modifica } from '../lib/archivio'
import { dataBreve } from '../lib/formato'
import type { Elemento } from '../lib/tipi'

const props = defineProps<{ elemento: Elemento }>()
const errore = ref('')

async function spunta() {
  errore.value = ''
  const e = props.elemento
  try {
    await modifica('elementi', e.id, { ...e, fatto: !e.fatto, fatto_il: e.fatto ? undefined : new Date().toISOString() })
  } catch (err) {
    errore.value = err instanceof Error ? err.message : String(err)
  }
}
</script>

<template>
  <div class="voce" :class="{ fatta: elemento.fatto }">
    <input type="checkbox" :checked="elemento.fatto" :aria-label="`Fatto: ${elemento.testo}`" @change="spunta" />
    <RouterLink :to="`/elementi/${elemento.id}`" class="testo">
      {{ elemento.testo }}
      <small v-if="elemento.scadenza || elemento.per_chi">
        {{ elemento.scadenza ? `entro ${dataBreve(elemento.scadenza)}` : elemento.per_chi === 'me' ? 'per me' : `per ${elemento.per_chi}` }}
      </small>
      <small v-if="errore" class="errore" role="alert">{{ errore }}</small>
    </RouterLink>
  </div>
</template>
