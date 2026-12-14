<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { stato } from '../lib/archivio'
import { dataBreve, durata, ora } from '../lib/formato'
import { libroDa } from '../lib/libri'
import type { Nota } from '../lib/tipi'

const props = defineProps<{ nota: Nota; conGiorno?: boolean }>()
const el = computed(() => stato.elaborazioni[props.nota.id])
const testo = computed(() => props.nota.testo || el.value?.testo_pulito || el.value?.trascrizione || '')
const vocali = computed(() => props.nota.media.filter((m) => m.tipo === 'audio'))
const foto = computed(() => props.nota.media.filter((m) => m.tipo === 'foto').length)
const proposte = computed(() => el.value?.proposte.filter((p) => !p.stato).length ?? 0)
const libro = computed(() => libroDa(props.nota.libro))
</script>

<template>
  <RouterLink :to="`/note/${nota.id}`" class="scheda-box compatta nota">
    <div class="meta">
      <span>{{ conGiorno ? `${dataBreve(nota.giorno)} · ` : '' }}{{ ora(nota.creata_il) }}</span>
      <span v-for="v in vocali" :key="v.percorso">🎙 {{ durata(v.durata ?? 0) }}</span>
      <span v-if="foto">📷 {{ foto }}</span>
      <span v-if="libro">📖 {{ libro.titolo }}<template v-if="nota.punto"> · {{ nota.punto }}</template></span>
      <span v-if="nota.link">🔗</span>
      <span v-if="stato.inElaborazione.includes(nota.id)" class="etichetta">in elaborazione…</span>
      <span v-if="proposte" class="etichetta avviso">{{ proposte }} da decidere</span>
      <span v-if="el?.errore" class="etichetta errore">da ricontrollare</span>
    </div>
    <p v-if="testo" class="testo">{{ testo }}</p>
    <p v-else-if="vocali.length" class="tenue">Vocale non ancora trascritto</p>
    <div v-if="nota.tag.length || el?.tag.length" class="meta">
      <span v-for="t in [...new Set([...nota.tag, ...(el?.tag ?? [])])]" :key="t">#{{ t }}</span>
    </div>
  </RouterLink>
</template>
