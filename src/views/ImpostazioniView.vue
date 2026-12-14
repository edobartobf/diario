<script setup lang="ts">
import { ref } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { aggiorna, caricaLocale, inviaCoda, stato } from '../lib/archivio'
import { collega, scollega } from '../lib/collega'
import { configurata, impostazioni, inProva, REPO_PREDEFINITO } from '../lib/impostazioni'
import { aperto, blocca } from '../lib/sessione'

const route = useRoute()
const router = useRouter()
const token = ref('')
const repo = ref(impostazioni.repo || REPO_PREDEFINITO)
const errore = ref(typeof route.query.errore === 'string' ? route.query.errore : '')
const lavoro = ref(false)

async function esegui(f: () => Promise<void>) {
  lavoro.value = true
  errore.value = ''
  try {
    await f()
  } catch (e) {
    errore.value = e instanceof Error ? e.message : String(e)
  } finally {
    lavoro.value = false
  }
}
const collegaOra = () =>
  esegui(async () => {
    await collega(token.value, repo.value)
    token.value = ''
    router.push('/libri')
  })
const prova = () =>
  esegui(async () => {
    const m = await import('../lib/prova')
    await m.avviaProva()
    m.agganciaFintaAction()
    await caricaLocale()
    await aggiorna()
    router.push('/libri')
  })
const scollegaOra = () =>
  esegui(async () => {
    if (stato.daInviare && !confirm(`Ci sono ancora ${stato.daInviare} cose da inviare: restano su questo telefono finché non ricolleghi. Continuare?`)) return
    await scollega()
  })
const aggiornaOra = () =>
  esegui(async () => {
    await inviaCoda()
    await aggiorna()
    if (stato.errore) throw new Error(stato.errore)
  })
</script>

<template>
  <header class="testata"><RouterLink v-if="configurata" to="/liste" class="indietro">‹ Liste</RouterLink></header>
  <h1 class="titolo">{{ configurata ? 'Impostazioni' : 'Diario' }}</h1>

  <template v-if="configurata">
    <div class="pop" style="padding: 16px">
      <p style="font-weight: 800">{{ inProva ? 'Modalità di prova' : impostazioni.repo }}</p>
      <p class="tenue" style="margin-top: 4px">{{ aperto ? 'Aperto: si chiude dopo un\'ora di pausa' : 'Chiuso' }}</p>
      <p v-if="inProva" style="margin-top: 10px; font-weight: 700">I dati di prova stanno solo su questo telefono e non sono cifrati: non scriverci cose vere.</p>
      <p v-if="stato.daInviare" class="tenue" style="margin-top: 10px">{{ stato.daInviare }} da inviare: partono appena c'è rete.</p>
      <div style="display: flex; gap: 10px; flex-wrap: wrap; margin-top: 16px">
        <button v-if="aperto" @click="blocca">Chiudi il diario</button>
        <button :disabled="lavoro" @click="aggiornaOra">Aggiorna</button>
        <button :disabled="lavoro" @click="scollegaOra">Scollega il telefono</button>
      </div>
    </div>
  </template>

  <template v-else>
    <form class="pop" style="padding: 16px" @submit.prevent="collegaOra">
      <h2 style="font-size: 20px; font-weight: 900">Collega il diario</h2>
      <p class="tenue" style="margin-top: 6px">Serve un token GitHub «fine-grained» solo sul repo dei dati, con il permesso Contents: read and write. Resta su questo telefono.</p>
      <label for="token">Token GitHub</label>
      <input id="token" v-model="token" type="password" autocomplete="off" spellcheck="false" required />
      <label for="repo">Repo dei dati</label>
      <input id="repo" v-model="repo" autocomplete="off" spellcheck="false" autocapitalize="off" required />
      <button type="submit" class="verde" style="width: 100%; margin-top: 16px" :disabled="lavoro">Collega</button>
    </form>
    <div class="pop" style="padding: 16px; margin-top: 16px">
      <h2 style="font-size: 20px; font-weight: 900">Solo per provare</h2>
      <p class="tenue" style="margin-top: 6px">Senza GitHub: dati finti su questo telefono, non cifrati. La password è «prova».</p>
      <button style="width: 100%; margin-top: 14px" :disabled="lavoro" @click="prova">Prova senza account</button>
    </div>
  </template>
  <p v-if="errore" class="errore" role="alert" style="margin-top: 14px">{{ errore }}</p>
</template>
