<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import BarraScrivi from '../components/BarraScrivi.vue'
import ImportaKindle from '../components/ImportaKindle.vue'
import { leggiBloccoNote, righePdf, type BloccoNote } from '../lib/kindle'
import { eliminaCondiviso, leggiCondiviso, libroGoodreads, separaLink } from '../lib/condivisi'
import { copertinaDi, inizia } from '../lib/libri'
import type { Vocale } from '../lib/registratore'

// Arrivato dal menu «Condividi»: un libro di Goodreads diventa il libro che stai leggendo; il resto, una nota
const route = useRoute()
const router = useRouter()
const id = String(route.params.id)
const iniziale = ref<{ testo: string; link: string; foto: Blob[]; vocale: Vocale | null } | null>(null)
const errore = ref('')
const libro = ref('')
const kindle = ref<BloccoNote | null>(null)

onMounted(async () => {
  const c = await leggiCondiviso(id)
  if (!c) return void router.replace('/libri')
  const { url, testo } = separaLink(c.url, [c.titolo, c.testo].filter(Boolean).join('\n'))
  const gr = libroGoodreads(url, testo)
  if (gr) {
    libro.value = gr.titolo
    try {
      const l = await inizia({ ...gr, copertina: await copertinaDi(gr.titolo, gr.autore) })
      await eliminaCondiviso(id)
      router.replace({ path: '/libri', query: { l: l.id, nuovo: '1' } })
    } catch (e) {
      errore.value = e instanceof Error ? e.message : String(e)
    }
    return
  }
  const pdf = c.file.find((f) => f.tipo === 'application/pdf' || f.nome.toLowerCase().endsWith('.pdf'))
  if (pdf) {
    try {
      kindle.value = leggiBloccoNote(await righePdf(new Blob([pdf.dati])))
      if (!kindle.value) errore.value = 'Questo PDF non sembra il blocco note di un libro del Kindle.'
    } catch {
      errore.value = 'Non riesco a leggere questo PDF.'
    }
    return
  }
  const audio = c.file.find((f) => f.tipo.startsWith('audio/'))
  iniziale.value = {
    testo,
    link: url,
    foto: c.file.filter((f) => f.tipo.startsWith('image/')).map((f) => new Blob([f.dati], { type: f.tipo })),
    // durata sconosciuta: c'è la trascrizione
    vocale: audio ? { blob: new Blob([audio.dati], { type: audio.tipo }), mime: audio.tipo, durata: 0 } : null,
  }
})

async function fatto() {
  await eliminaCondiviso(id)
  router.replace('/diario')
}
async function importato(libroId: string, messaggio: string) {
  await eliminaCondiviso(id)
  router.replace({ path: `/libri/${libroId}`, query: { msg: messaggio } })
}
</script>

<template>
  <header class="testata"><button class="semplice" style="text-decoration: none; font-weight: 800" @click="fatto">‹ Lascia perdere</button></header>
  <p v-if="libro && !errore" class="vuoto">Comincio «{{ libro }}»…</p>
  <p v-if="errore" class="errore" role="alert" style="margin-top: 16px">{{ errore }}</p>
  <ImportaKindle v-if="kindle" :blocco="kindle" @fatto="importato" @annulla="fatto" />
  <template v-if="iniziale">
    <h1 class="titolo">Nel diario</h1>
    <p class="tenue">Aggiungi due parole se vuoi, poi salva.</p>
    <BarraScrivi :iniziale="iniziale" @salvata="fatto" />
  </template>
</template>
