<script setup lang="ts">
import { computed, ref } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import { stato } from '../lib/archivio'
import { aggiungiLibro, cercaLibri, NOMI_SCAFFALE, type Trovato } from '../lib/libri'
import type { Libro } from '../lib/tipi'

const router = useRouter()
const scaffali = Object.keys(NOMI_SCAFFALE) as Libro['scaffale'][]
const scaffale = ref<Libro['scaffale']>('sto-leggendo')
const libri = computed(() =>
  stato.libri
    .filter((l) => l.scaffale === scaffale.value)
    .sort((a, b) => (b.letto_il ?? b.aggiunto_il).localeCompare(a.letto_il ?? a.aggiunto_il)),
)

const cerca = ref('')
const trovati = ref<Trovato[]>([])
const cercando = ref(false)
const errore = ref('')
async function avviaRicerca() {
  if (!cerca.value.trim()) return
  cercando.value = true
  errore.value = ''
  try {
    trovati.value = await cercaLibri(cerca.value.trim())
    if (!trovati.value.length) errore.value = 'Niente trovato: puoi aggiungerlo a mano.'
  } catch (e) {
    errore.value = e instanceof Error ? e.message : String(e)
  } finally {
    cercando.value = false
  }
}
async function aggiungi(t: Trovato) {
  errore.value = ''
  try {
    const l = await aggiungiLibro({ titolo: t.titolo, autore: t.autore, copertina: t.copertina, scaffale: scaffale.value })
    router.push(`/libri/${l.id}`)
  } catch (e) {
    errore.value = e instanceof Error ? e.message : String(e)
  }
}
const aMano = () => aggiungi({ titolo: cerca.value.trim(), autore: '' })
</script>

<template>
  <h1>Libri</h1>
  <div class="chips" role="tablist">
    <button v-for="s in scaffali" :key="s" class="chip" :class="{ attivo: scaffale === s }" role="tab" :aria-selected="scaffale === s" @click="scaffale = s">
      {{ NOMI_SCAFFALE[s] }} ({{ stato.libri.filter((l) => l.scaffale === s).length }})
    </button>
  </div>

  <form class="riga-comandi" style="margin-top: 12px" @submit.prevent="avviaRicerca">
    <label for="cerca-libro" class="nascosto-a-vista">Aggiungi un libro</label>
    <input id="cerca-libro" v-model="cerca" type="search" enterkeyhint="search" placeholder="Aggiungi: titolo o autore" autocomplete="off" />
    <button type="submit" class="piccolo" :disabled="cercando">Cerca</button>
  </form>
  <p v-if="errore" class="messaggio avviso">
    {{ errore }} <button v-if="cerca.trim()" class="piccolo secondario" @click="aMano">Aggiungi «{{ cerca.trim() }}»</button>
  </p>
  <div v-if="trovati.length" class="scheda-box" style="margin-top: 8px">
    <p class="tenue">Tocca per aggiungerlo a «{{ NOMI_SCAFFALE[scaffale] }}»</p>
    <button v-for="t in trovati" :key="t.titolo + t.autore + t.anno" class="libro secondario" style="width: 100%; margin-bottom: 6px; text-align: left" @click="aggiungi(t)">
      <img v-if="t.copertina" :src="t.copertina" alt="" loading="lazy" />
      <span v-else class="senza-copertina"></span>
      <span><span class="titolo">{{ t.titolo }}</span><br /><span class="tenue">{{ t.autore }} {{ t.anno ? `· ${t.anno}` : '' }}</span></span>
    </button>
    <button class="piccolo secondario" @click="trovati = []">Chiudi</button>
  </div>

  <p v-if="!libri.length" class="vuoto tenue">Nessun libro qui.</p>
  <RouterLink v-for="l in libri" :key="l.id" :to="`/libri/${l.id}`" class="scheda-box compatta libro">
    <img v-if="l.copertina" :src="l.copertina" alt="" loading="lazy" />
    <span v-else class="senza-copertina"></span>
    <span>
      <span class="titolo">{{ l.titolo }}</span><br />
      <span class="tenue">{{ l.autore }}<template v-if="l.letto_il"> · letto {{ l.letto_il.slice(0, 7) }}</template><template v-if="l.voto"> · {{ '★'.repeat(l.voto) }}</template></span>
    </span>
  </RouterLink>
</template>
