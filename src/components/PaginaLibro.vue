<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import { giornoLungo } from '../lib/formato'
import { noteDi, restaDi } from '../lib/libri'
import { aperto } from '../lib/sessione'
import type { Libro, Nota } from '../lib/tipi'
import { stato } from '../lib/archivio'
import BarraScrivi from './BarraScrivi.vue'
import Copertina from './Copertina.vue'
import NotaCard from './NotaCard.vue'
import Sblocca from './Sblocca.vue'

// Un libro: copertina, «Cosa mi resta» (se finito), le note dalla più recente, e la barra per scriverne o parlarne.
const props = defineProps<{ libro: Libro; resta?: 'scrivi' | 'voce' }>()

const note = computed(() => noteDi(props.libro.id))
const resta = computed(() => restaDi(props.libro.id))
const testoResta = computed(() => {
  const n = resta.value
  const el = n && stato.elaborazioni[n.id]
  return n ? n.testo || el?.testo_pulito || el?.trascrizione || '' : ''
})
const giorni = computed(() => {
  const per = new Map<string, Nota[]>()
  for (const n of note.value) per.set(n.giorno, [...(per.get(n.giorno) ?? []), n])
  return [...per]
})
const meseLetto = computed(() =>
  props.libro.letto_il ? new Intl.DateTimeFormat('it-IT', { month: 'long', year: 'numeric' }).format(new Date(props.libro.letto_il)) : '',
)

// «Cosa mi resta»: la barra in fondo scrive il parere finale invece di una nota
const modoResta = ref(!!props.resta)
const barra = ref<InstanceType<typeof BarraScrivi> | null>(null)
async function chiediResta(voce: boolean) {
  modoResta.value = true
  await nextTick()
  if (voce) await barra.value?.inizia()
  else document.getElementById('scrivi')?.focus()
}
onMounted(() => props.resta && void chiediResta(props.resta === 'voce'))
watch(() => props.libro.id, () => (modoResta.value = false))
const oggi = new Date().toISOString().slice(0, 10)
</script>

<template>
  <div class="libro-testa">
    <Copertina :libro="libro" :larghezza="libro.scaffale === 'letto' ? 84 : 112" style="transform: rotate(-3deg)" />
    <div style="padding-bottom: 4px">
      <p class="stato" :style="libro.scaffale === 'letto' ? 'color: var(--tenue)' : ''">{{ libro.scaffale === 'letto' ? `Letto a ${meseLetto}` : 'Sto leggendo' }}</p>
      <h1>{{ libro.titolo }}</h1>
      <p class="autore">{{ libro.autore }}</p>
    </div>
  </div>

  <Sblocca v-if="!aperto" />
  <template v-else>
    <div v-if="resta" class="resta pop">
      <p class="etichetta">Cosa mi resta <RouterLink :to="`/note/${resta.id}`">modifica</RouterLink></p>
      <p>{{ testoResta || 'Vocale non ancora trascritto' }}</p>
    </div>
    <div v-else-if="libro.scaffale === 'letto' && !modoResta" class="pop" style="padding: 14px; margin-top: 18px">
      <p style="font-weight: 800">Cosa ti resta di questo libro?</p>
      <p class="tenue" style="font-size: 14px; margin-top: 4px">Il tuo parere finale: lo rileggi al posto di tutte le note.</p>
      <div style="display: flex; gap: 10px; margin-top: 12px">
        <button class="verde" @click="chiediResta(true)">Dimmelo</button>
        <button @click="chiediResta(false)">Scrivilo</button>
      </div>
    </div>

    <p v-if="!note.length && !resta" class="vuoto">Nessuna nota ancora. Scrivi o parla qui sotto: va tutto su questo libro.</p>
    <template v-for="[giorno, lista] in giorni" :key="giorno">
      <h2 class="giorno">{{ giorno === oggi ? 'Oggi' : giornoLungo(giorno) }}</h2>
      <NotaCard v-for="n in lista" :key="n.id" :nota="n" />
    </template>
  </template>

  <slot />

  <BarraScrivi
    ref="barra"
    :key="`${libro.id}-${modoResta}`"
    :libro="libro.id"
    :conclusiva="modoResta"
    :segnaposto="modoResta ? 'Cosa ti resta di questo libro?' : 'Un pensiero sul libro…'"
    @salvata="modoResta = false"
  />
</template>
