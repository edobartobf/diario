<script setup lang="ts">
import { onBeforeUnmount, onMounted, watch } from 'vue'
import { RouterLink, RouterView } from 'vue-router'
import { aggiorna, caricaLocale, stato } from './lib/archivio'
import { configurata, impostazioni } from './lib/impostazioni'
import { riprendi } from './lib/sessione'

function aggiornaSeServe() {
  if (configurata.value && document.visibilityState === 'visible') void aggiorna()
}

// Mentre la Action lavora si ricontrolla spesso: le risposte "non cambiato" non costano niente
let timer = 0
function controllaPresto() {
  clearInterval(timer)
  if (stato.inElaborazione.length || stato.daInviare) timer = window.setInterval(aggiornaSeServe, 15_000)
}

onMounted(async () => {
  await riprendi()
  await caricaLocale()
  aggiornaSeServe()
  document.addEventListener('visibilitychange', aggiornaSeServe)
})
onBeforeUnmount(() => {
  document.removeEventListener('visibilitychange', aggiornaSeServe)
  clearInterval(timer)
})
watch(() => [stato.inElaborazione.length, stato.daInviare], controllaPresto)
watch(
  () => [impostazioni.token, impostazioni.repo],
  async () => {
    await caricaLocale()
    aggiornaSeServe()
  },
)
</script>

<template>
  <div class="app">
    <main class="contenuto">
      <RouterView />
    </main>
    <nav class="barra" aria-label="Sezioni">
      <RouterLink to="/oggi" class="scheda"><span class="icona" aria-hidden="true">✏️</span><span>Oggi</span></RouterLink>
      <RouterLink to="/diario" class="scheda"><span class="icona" aria-hidden="true">📅</span><span>Diario</span></RouterLink>
      <RouterLink to="/liste" class="scheda"><span class="icona" aria-hidden="true">☑️</span><span>Liste</span></RouterLink>
      <RouterLink to="/libri" class="scheda"><span class="icona" aria-hidden="true">📚</span><span>Libri</span></RouterLink>
      <RouterLink to="/impostazioni" class="scheda"><span class="icona" aria-hidden="true">⚙</span><span>Altro</span></RouterLink>
    </nav>
  </div>
</template>
