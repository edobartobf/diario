<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { RouterView, useRouter } from 'vue-router'
import { aggiorna, caricaLocale, stato } from './lib/archivio'
import { configurata, impostazioni } from './lib/impostazioni'
import { riprendi } from './lib/sessione'

// la pagina scorre dentro <main>: cambiando schermata si riparte dall'alto
const principale = ref<HTMLElement | null>(null)
useRouter().afterEach(() => principale.value?.scrollTo({ top: 0 }))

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
  <main ref="principale" class="app">
    <RouterView />
  </main>
</template>
