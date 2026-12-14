<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute } from 'vue-router'
import NotaCard from '../components/NotaCard.vue'
import Sblocca from '../components/Sblocca.vue'
import Scrivi from '../components/Scrivi.vue'
import { stato } from '../lib/archivio'
import { libroDa, NOMI_SCAFFALE, spostaLibro } from '../lib/libri'
import { aperto } from '../lib/sessione'
import type { Libro } from '../lib/tipi'

const route = useRoute()
const libro = computed(() => libroDa(String(route.params.id)))
const note = computed(() =>
  Object.values(stato.note)
    .filter((n) => n.libro === libro.value?.id)
    .sort((a, b) => b.creata_il.localeCompare(a.creata_il)),
)
const errore = ref('')
async function sposta(s: Libro['scaffale']) {
  errore.value = ''
  try {
    await spostaLibro(libro.value!.id, s)
  } catch (e) {
    errore.value = e instanceof Error ? e.message : String(e)
  }
}
</script>

<template>
  <p v-if="!libro" class="vuoto tenue">Libro non trovato.</p>
  <template v-else>
    <div class="libro" style="margin-bottom: 12px">
      <img v-if="libro.copertina" :src="libro.copertina" alt="" />
      <div>
        <h1 style="margin: 0">{{ libro.titolo }}</h1>
        <p class="tenue" style="margin: 0">{{ libro.autore }}</p>
      </div>
    </div>
    <div class="chips">
      <button v-for="(nome, s) in NOMI_SCAFFALE" :key="s" class="chip" :class="{ attivo: libro.scaffale === s }" @click="sposta(s)">{{ nome }}</button>
    </div>
    <p v-if="errore" class="messaggio errore" role="alert">{{ errore }}</p>
    <h2>Una nota su questo libro</h2>
    <Scrivi :libro="libro.id" />
    <Sblocca v-if="!aperto" />
    <template v-else>
      <h2 v-if="note.length">Le tue note ({{ note.length }})</h2>
      <NotaCard v-for="n in note" :key="n.id" :nota="n" con-giorno />
    </template>
  </template>
</template>
