<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import Scrivi from '../components/Scrivi.vue'
import { eliminaCondiviso, leggiCondiviso, libroGoodreads, separaLink } from '../lib/condivisi'
import { aggiungiLibro } from '../lib/libri'
import type { Vocale } from '../lib/registratore'

// Arrivato dal menu «Condividi»: diventa una nota (oppure, se è un libro di Goodreads, un libro)
const route = useRoute()
const router = useRouter()
const id = String(route.params.id)
const iniziale = ref<{ testo: string; link: string; foto: Blob[]; vocale: Vocale | null } | null>(null)
const libro = ref<ReturnType<typeof libroGoodreads>>(null)
const errore = ref('')

onMounted(async () => {
  const c = await leggiCondiviso(id)
  if (!c) {
    router.replace('/oggi')
    return
  }
  const { url, testo } = separaLink(c.url, [c.titolo, c.testo].filter(Boolean).join('\n'))
  libro.value = libroGoodreads(url, testo)
  const audio = c.file.find((f) => f.tipo.startsWith('audio/'))
  iniziale.value = {
    testo: libro.value ? '' : testo,
    link: url,
    foto: c.file.filter((f) => f.tipo.startsWith('image/')).map((f) => new Blob([f.dati], { type: f.tipo })),
    // durata sconosciuta: la scrive la trascrizione
    vocale: audio ? { blob: new Blob([audio.dati], { type: audio.tipo }), mime: audio.tipo, durata: 0 } : null,
  }
})

async function fatto() {
  await eliminaCondiviso(id)
  router.replace('/oggi')
}
async function comeLibro(scaffale: 'sto-leggendo' | 'da-leggere' | 'letto') {
  try {
    const l = await aggiungiLibro({ titolo: libro.value!.titolo, autore: libro.value!.autore, goodreads: libro.value!.goodreads, scaffale })
    await eliminaCondiviso(id)
    router.replace(`/libri/${l.id}`)
  } catch (e) {
    errore.value = e instanceof Error ? e.message : String(e)
  }
}
</script>

<template>
  <h1>Nel diario</h1>
  <div v-if="libro" class="scheda-box">
    <p>📖 <strong>{{ libro.titolo }}</strong> <span class="tenue">{{ libro.autore }}</span></p>
    <div class="azioni">
      <button @click="comeLibro('sto-leggendo')">Sto leggendo</button>
      <button class="secondario" @click="comeLibro('da-leggere')">Da leggere</button>
      <button class="secondario" @click="comeLibro('letto')">Letto</button>
    </div>
    <p class="tenue">Oppure scrivi una nota qui sotto.</p>
  </div>
  <p v-if="errore" class="messaggio errore" role="alert">{{ errore }}</p>
  <Scrivi v-if="iniziale" :iniziale="iniziale" @salvata="fatto" />
  <button class="secondario" style="width: 100%" @click="fatto">Lascia perdere</button>
</template>
