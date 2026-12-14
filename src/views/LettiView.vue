<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import Copertina from '../components/Copertina.vue'
import Sblocca from '../components/Sblocca.vue'
import { stato } from '../lib/archivio'
import { letti, restaDi } from '../lib/libri'
import { aperto } from '../lib/sessione'
import type { Libro } from '../lib/tipi'

const libri = computed(letti)
const quante = (l: Libro) => Object.values(stato.note).filter((n) => n.libro === l.id && !n.conclusiva).length
const resta = (l: Libro) => {
  const n = restaDi(l.id)
  const el = n && stato.elaborazioni[n.id]
  return n ? n.testo || el?.testo_pulito || el?.trascrizione || '…' : ''
}
const mese = (g?: string) => (g ? new Intl.DateTimeFormat('it-IT', { month: 'long', year: 'numeric' }).format(new Date(g)) : '')
</script>

<template>
  <header class="testata"><RouterLink to="/libri" class="indietro">‹ Sto leggendo</RouterLink></header>
  <h1 class="titolo">Hai letto</h1>
  <Sblocca v-if="!aperto" />
  <template v-else>
    <p v-if="!libri.length" class="vuoto">Qui finiscono i libri su cui hai scritto qualcosa, quando li finisci.</p>
    <RouterLink v-for="l in libri" :key="l.id" :to="restaDi(l.id) ? `/libri/${l.id}` : { path: `/libri/${l.id}`, query: { resta: 'scrivi' } }" class="riga-libro pop">
      <Copertina :libro="l" :larghezza="52" />
      <div>
        <p class="t">{{ l.titolo }}</p>
        <p class="a">{{ [l.autore, mese(l.letto_il), `${quante(l)} ${quante(l) === 1 ? 'nota' : 'note'}`].filter(Boolean).join(', ') }}</p>
        <p v-if="resta(l)" class="r">{{ resta(l) }}</p>
        <p v-else class="manca">+ Cosa ti resta?</p>
      </div>
    </RouterLink>
  </template>
</template>
