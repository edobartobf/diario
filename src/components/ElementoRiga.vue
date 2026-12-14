<script setup lang="ts">
import { computed, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { modifica, stato } from '../lib/archivio'
import { dataBreve } from '../lib/formato'
import { giornoDi } from '../lib/id'
import type { Elemento } from '../lib/tipi'

const props = defineProps<{ elemento: Elemento; senzaObiettivo?: boolean }>()
const errore = ref('')
const obiettivo = computed(() => (props.elemento.obiettivo ? stato.elementi[props.elemento.obiettivo] : undefined))
const passi = computed(() => Object.values(stato.elementi).filter((e) => e.obiettivo === props.elemento.id))
const scaduto = computed(() => !!props.elemento.scadenza && !props.elemento.fatto && props.elemento.scadenza < giornoDi())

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
  <div class="riga-elemento" :class="{ fatto: elemento.fatto }">
    <input type="checkbox" :checked="elemento.fatto" :aria-label="`Fatto: ${elemento.testo}`" @change="spunta" />
    <RouterLink :to="`/elementi/${elemento.id}`" class="testo">
      {{ elemento.testo }}
      <span class="meta">
        <span v-if="elemento.scadenza" :class="{ negativo: scaduto }">📅 {{ dataBreve(elemento.scadenza) }}</span>
        <span v-if="obiettivo && !senzaObiettivo">🎯 {{ obiettivo.testo }}</span>
        <span v-if="passi.length">{{ passi.filter((p) => p.fatto).length }}/{{ passi.length }} passi</span>
      </span>
      <span v-if="errore" class="messaggio errore" role="alert">{{ errore }}</span>
    </RouterLink>
  </div>
</template>
