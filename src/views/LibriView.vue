<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import Copertina from '../components/Copertina.vue'
import PaginaLibro from '../components/PaginaLibro.vue'
import Testata from '../components/Testata.vue'
import { cercaLibri, daConcludere, finisci, inizia, inLettura, type Trovato } from '../lib/libri'
import { aperto } from '../lib/sessione'
import type { Libro } from '../lib/tipi'

const route = useRoute()
const router = useRouter()
const leggendo = computed(inLettura)
// il libro aperto l'ultima volta resta quello predefinito
const ULTIMO = 'diario:libro'
const scelto = computed(
  () => leggendo.value.find((l) => l.id === route.query.l) ?? leggendo.value.find((l) => l.id === localStorage.getItem(ULTIMO)) ?? leggendo.value[0],
)
watch(scelto, (l) => l && localStorage.setItem(ULTIMO, l.id), { immediate: true })

// --- un libro nuovo, se non arriva da Goodreads ---
const cercando = ref(false)
const cerca = ref('')
const trovati = ref<Trovato[]>([])
const errore = ref('')
async function avviaRicerca() {
  errore.value = ''
  try {
    trovati.value = await cercaLibri(cerca.value.trim())
    if (!trovati.value.length) errore.value = 'Niente trovato.'
  } catch (e) {
    errore.value = e instanceof Error ? e.message : String(e)
  }
}
async function comincia(t: Trovato) {
  try {
    const l = await inizia({ titolo: t.titolo, autore: t.autore, copertina: t.copertina })
    cercando.value = false
    trovati.value = []
    cerca.value = ''
    router.replace({ query: { l: l.id, nuovo: '1' } })
  } catch (e) {
    errore.value = e instanceof Error ? e.message : String(e)
  }
}

// --- foglio dal basso: «hai finito l'altro?» oppure «cosa ti resta?» ---
const foglio = ref<HTMLDialogElement | null>(null)
const altri = computed(() => (route.query.nuovo ? leggendo.value.filter((l) => l.id !== scelto.value?.id) : []))
const PIU_TARDI = 'diario:piu-tardi'
const rimandati = (): string[] => JSON.parse(localStorage.getItem(PIU_TARDI) ?? '[]')
const daChiedere = ref<Libro | undefined>()
/** cosa sta chiedendo il foglio aperto */
let modo: 'altri' | 'resta' | null = null
function controllaFoglio() {
  if (foglio.value?.open) return
  daChiedere.value = aperto.value ? daConcludere().find((l) => !rimandati().includes(l.id)) : undefined
  modo = altri.value.length ? 'altri' : daChiedere.value ? 'resta' : null
  if (modo) foglio.value?.showModal()
}
onMounted(controllaFoglio)
watch([aperto, () => route.query.nuovo, () => daConcludere().length], controllaFoglio)

// «Cosa ti resta» lo chiede poi il foglio stesso, se sul libro finito c'è qualche nota
async function finito(l: Libro) {
  await finisci(l.id)
  if (!altri.value.length) ancora()
}
function ancora() {
  foglio.value?.close()
}
function dimmelo(l: Libro) {
  scelta = true
  foglio.value?.close()
  router.push({ path: `/libri/${l.id}`, query: { resta: 'voce' } })
}
function piuTardi(l: Libro) {
  scelta = true
  if (!rimandati().includes(l.id)) localStorage.setItem(PIU_TARDI, JSON.stringify([...rimandati(), l.id]))
  foglio.value?.close()
}
// chiuso con «indietro» o Esc, senza scegliere: vale come «Lo leggo ancora» o «Più tardi»
let scelta = false
async function chiuso() {
  const era = modo
  modo = null
  if (era === 'altri') {
    if (route.query.nuovo) await router.replace({ query: { l: scelto.value?.id } })
    // finito un libro, ora si può chiedere cosa ne resta
    controllaFoglio()
  } else if (era === 'resta' && daChiedere.value && !scelta && !rimandati().includes(daChiedere.value.id)) {
    piuTardi(daChiedere.value)
  }
  scelta = false
}
</script>

<template>
  <Testata><RouterLink to="/letti" class="btn" style="min-height: 38px; padding: 6px 12px; font-size: 14px">Hai letto</RouterLink></Testata>

  <div v-if="leggendo.length > 1" class="scaffale" aria-label="Libri che stai leggendo">
    <button v-for="l in leggendo" :key="l.id" :aria-pressed="l.id === scelto?.id" :aria-label="l.titolo" @click="router.replace({ query: { l: l.id } })">
      <Copertina :libro="l" :larghezza="52" style="box-shadow: 3px 3px 0 var(--ink)" />
    </button>
  </div>

  <template v-if="scelto && !cercando">
    <PaginaLibro :key="scelto.id" :libro="scelto">
      <p style="margin-top: 18px"><button class="semplice" @click="cercando = true">Hai iniziato un altro libro?</button></p>
    </PaginaLibro>
  </template>

  <section v-else style="margin-top: 22px">
    <h1 class="titolo">{{ scelto ? 'Un altro libro' : 'Che libro stai leggendo?' }}</h1>
    <p class="tenue">Di solito arriva da solo da Goodreads. Altrimenti, dall'app Goodreads: Condividi → Diario. Oppure cercalo:</p>
    <form style="display: flex; gap: 10px; margin-top: 14px" @submit.prevent="avviaRicerca">
      <label for="cerca-libro" class="nascosto-a-vista">Titolo o autore</label>
      <input id="cerca-libro" v-model="cerca" type="search" enterkeyhint="search" placeholder="Titolo o autore" autocomplete="off" required />
      <button type="submit" class="verde">Cerca</button>
    </form>
    <p v-if="errore" class="errore" style="margin-top: 10px">{{ errore }}</p>
    <button v-for="t in trovati" :key="t.titolo + t.autore + t.anno" class="riga-libro pop" style="width: 100%; text-align: left; justify-content: flex-start" @click="comincia(t)">
      <img v-if="t.copertina" :src="t.copertina" alt="" class="copertina" style="width: 44px; height: 66px" loading="lazy" />
      <span><span class="t" style="display: block">{{ t.titolo }}</span><span class="a" style="display: block">{{ t.autore }}{{ t.anno ? `, ${t.anno}` : '' }}</span></span>
    </button>
    <p v-if="scelto" style="margin-top: 10px"><button class="semplice" @click="cercando = false">Lascia perdere</button></p>
  </section>

  <dialog ref="foglio" class="foglio" aria-labelledby="titolo-foglio" @close="chiuso">
    <div v-if="altri.length">
      <h1 id="titolo-foglio" style="font-size: 18px; font-weight: 800; line-height: 1.3">Hai iniziato «{{ scelto?.titolo }}». E gli altri?</h1>
      <div v-for="l in altri" :key="l.id" style="margin-top: 16px">
        <p style="font-weight: 800">{{ l.titolo }}</p>
        <div style="display: flex; gap: 10px; margin-top: 8px">
          <button class="verde" style="flex: 1" @click="finito(l)">L'ho finito</button>
          <button style="flex: 1" @click="ancora">Lo leggo ancora</button>
        </div>
      </div>
    </div>
    <div v-else-if="daChiedere">
      <div style="display: flex; gap: 14px; align-items: center">
        <Copertina :libro="daChiedere" :larghezza="52" style="box-shadow: 3px 3px 0 var(--ink)" />
        <h1 id="titolo-foglio" style="font-size: 18px; font-weight: 800; line-height: 1.3">Hai finito «{{ daChiedere.titolo }}». Cosa ti resta?</h1>
      </div>
      <div style="display: flex; gap: 10px; margin-top: 18px">
        <button class="verde" style="flex: 1" autofocus @click="dimmelo(daChiedere)">Dimmelo</button>
        <button style="flex: 1" @click="piuTardi(daChiedere)">Più tardi</button>
      </div>
    </div>
  </dialog>
</template>
