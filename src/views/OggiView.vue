<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import ElementoRiga from '../components/ElementoRiga.vue'
import NotaCard from '../components/NotaCard.vue'
import ProposteLista from '../components/ProposteLista.vue'
import Scrivi from '../components/Scrivi.vue'
import Sblocca from '../components/Sblocca.vue'
import { stato } from '../lib/archivio'
import { giornoLungo } from '../lib/formato'
import { giornoDi } from '../lib/id'
import { aperto, blocca } from '../lib/sessione'

const route = useRoute()
const oggi = giornoDi()
const noteDiOggi = computed(() =>
  Object.values(stato.note)
    .filter((n) => n.giorno === oggi)
    .sort((a, b) => b.creata_il.localeCompare(a.creata_il)),
)
const scadenze = computed(() =>
  Object.values(stato.elementi)
    .filter((e) => e.lista === 'da_fare' && !e.fatto && e.scadenza && e.scadenza <= oggi)
    .sort((a, b) => (a.scadenza ?? '').localeCompare(b.scadenza ?? '')),
)
</script>

<template>
  <div class="intestazione">
    <h1>{{ giornoLungo(oggi) }}</h1>
    <button v-if="aperto" class="piccolo secondario" @click="blocca">🔒 Blocca</button>
  </div>
  <p v-if="stato.daInviare" class="messaggio avviso">{{ stato.daInviare }} da inviare: partono appena c'è rete.</p>
  <p v-if="stato.errore" class="messaggio errore">{{ stato.errore }}</p>

  <Scrivi :registra-subito="route.query.registra === '1'" />

  <Sblocca v-if="!aperto" />
  <template v-else>
    <ProposteLista />
    <section v-if="scadenze.length">
      <h2>Da fare oggi</h2>
      <div class="scheda-box">
        <ElementoRiga v-for="e in scadenze" :key="e.id" :elemento="e" />
      </div>
    </section>
    <h2 v-if="noteDiOggi.length">Oggi hai scritto</h2>
    <NotaCard v-for="n in noteDiOggi" :key="n.id" :nota="n" />
    <p v-if="stato.illeggibili" class="messaggio avviso">{{ stato.illeggibili }} file non si riescono a decifrare.</p>
  </template>
</template>
