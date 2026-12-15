<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import { giornoLungo } from '../lib/formato'
import { finisci, inizia, noteDi, restaDi } from '../lib/libri'
import { leggiBloccoNote, righePdf, type BloccoNote } from '../lib/kindle'
import ImportaKindle from './ImportaKindle.vue'
import { aperto } from '../lib/sessione'
import type { Libro, Nota } from '../lib/tipi'
import { stato } from '../lib/archivio'
import BarraScrivi from './BarraScrivi.vue'
import Copertina from './Copertina.vue'
import NotaCard from './NotaCard.vue'
import Sblocca from './Sblocca.vue'

// Un libro: copertina, «Cosa mi resta» (se finito), le note dalla più recente, e la barra per scriverne o parlarne.
const props = defineProps<{ libro: Libro; resta?: 'scrivi' | 'voce'; messaggio?: string }>()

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

// sottolineature del Kindle scelte dal telefono (oltre che da «Condividi»)
const kindle = ref<BloccoNote | null>(null)
const esito = ref(props.messaggio ?? '')
async function sceltaPdf(ev: Event) {
  const input = ev.target as HTMLInputElement
  const f = input.files?.[0]
  input.value = ''
  if (!f) return
  errore.value = ''
  try {
    kindle.value = leggiBloccoNote(await righePdf(f))
    if (!kindle.value) errore.value = 'Questo PDF non sembra il blocco note di un libro del Kindle.'
  } catch {
    errore.value = 'Non riesco a leggere questo PDF.'
  }
}
function importato(_libro: string, messaggio: string) {
  kindle.value = null
  esito.value = messaggio
}

// «L'ho finito» (e il suo rimedio): poi la pagina del libro chiede «Cosa ti resta?»
const router = useRouter()
const errore = ref('')
async function cambiaStato() {
  errore.value = ''
  try {
    if (props.libro.scaffale === 'sto-leggendo') {
      if (!confirm(`Hai finito «${props.libro.titolo}»?`)) return
      await finisci(props.libro.id)
      await router.push(`/libri/${props.libro.id}`)
    } else {
      await inizia(props.libro)
      await router.push({ path: '/libri', query: { l: props.libro.id } })
    }
  } catch (e) {
    errore.value = e instanceof Error ? e.message : String(e)
  }
}
</script>

<template>
  <div class="libro-testa">
    <Copertina :libro="libro" :larghezza="libro.scaffale === 'letto' ? 84 : 112" style="transform: rotate(-3deg)" />
    <div style="padding-bottom: 4px">
      <p class="stato" :style="libro.scaffale === 'letto' ? 'color: var(--tenue)' : ''">{{ libro.scaffale === 'letto' ? `Letto a ${meseLetto}` : 'Sto leggendo' }}</p>
      <h1>{{ libro.titolo }}</h1>
      <p class="autore">{{ libro.autore }}</p>
      <button class="semplice" style="padding-left: 0" @click="cambiaStato">{{ libro.scaffale === 'letto' ? 'Lo sto ancora leggendo' : "L'ho finito" }}</button>
    </div>
  </div>
  <p v-if="errore" class="errore" role="alert" style="margin-top: 8px">{{ errore }}</p>
  <p v-if="esito" class="fatto" role="status" style="margin-top: 12px">{{ esito }}</p>
  <ImportaKindle v-if="kindle" :blocco="kindle" :libro="libro.id" @fatto="importato" @annulla="kindle = null" />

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
  <p v-if="aperto" style="margin-top: 6px">
    <label class="semplice" for="pdf-kindle" style="display: inline; font-weight: 600; color: var(--tenue); text-decoration: underline; cursor: pointer">Importa le sottolineature dal Kindle</label>
    <input id="pdf-kindle" class="nascosto-a-vista" type="file" accept="application/pdf,.pdf" @change="sceltaPdf" />
  </p>

  <BarraScrivi
    ref="barra"
    :key="`${libro.id}-${modoResta}`"
    :libro="libro.id"
    :conclusiva="modoResta"
    :segnaposto="modoResta ? 'Cosa ti resta di questo libro?' : 'Un pensiero sul libro…'"
    @salvata="modoResta = false"
  />
</template>
