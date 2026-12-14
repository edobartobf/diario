<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import ElementoRiga from '../components/ElementoRiga.vue'
import Sblocca from '../components/Sblocca.vue'
import { crea, stato } from '../lib/archivio'
import { nuovoId } from '../lib/id'
import { aperto } from '../lib/sessione'
import type { Elemento, Lista } from '../lib/tipi'

const route = useRoute()
const router = useRouter()
const LISTE: { id: Lista; nome: string; vuota: string }[] = [
  { id: 'da_fare', nome: 'Da fare', vuota: 'Niente da fare. Le cose concrete dei tuoi vocali finiscono qui.' },
  { id: 'obiettivi', nome: 'Obiettivi', vuota: 'Le cose a lungo respiro: imparare, scrivere, cambiare qualcosa.' },
  { id: 'regali', nome: 'Regali e desideri', vuota: 'Idee regalo per le persone, e «per me» quello che vorresti tu.' },
]
const lista = computed<Lista>(() => (LISTE.some((l) => l.id === route.query.l) ? (route.query.l as Lista) : 'da_fare'))
const vediFatti = ref(false)

const tutti = computed(() => Object.values(stato.elementi).filter((e) => e.lista === lista.value))
const ordina = (a: Elemento, b: Elemento) => (a.scadenza ?? '9999').localeCompare(b.scadenza ?? '9999') || b.creato_il.localeCompare(a.creato_il)
const aperti = computed(() => tutti.value.filter((e) => !e.fatto).sort(ordina))
const fatti = computed(() => tutti.value.filter((e) => e.fatto).sort((a, b) => (b.fatto_il ?? '').localeCompare(a.fatto_il ?? '')))
const perPersona = computed(() => {
  const per = new Map<string, Elemento[]>()
  for (const e of aperti.value) per.set(e.per_chi || '?', [...(per.get(e.per_chi || '?') ?? []), e])
  return [...per].sort(([a], [b]) => (a === 'me' ? -1 : b === 'me' ? 1 : a.localeCompare(b)))
})
const persone = computed(() => [...new Set(Object.values(stato.elementi).flatMap((e) => (e.per_chi ? [e.per_chi] : [])))])

const testo = ref('')
const perChi = ref('')
const scadenza = ref('')
const errore = ref('')
async function aggiungi() {
  const t = testo.value.trim()
  if (!t) return
  errore.value = ''
  try {
    await crea('elementi', {
      id: nuovoId(),
      lista: lista.value,
      testo: t,
      fatto: false,
      scadenza: lista.value === 'da_fare' && scadenza.value ? scadenza.value : undefined,
      per_chi: lista.value === 'regali' ? perChi.value.trim() || 'me' : undefined,
      creato_il: new Date().toISOString(),
    })
    testo.value = ''
    scadenza.value = ''
  } catch (e) {
    errore.value = e instanceof Error ? e.message : String(e)
  }
}
</script>

<template>
  <h1>Liste</h1>
  <div class="chips" role="tablist">
    <button
      v-for="l in LISTE"
      :key="l.id"
      class="chip"
      :class="{ attivo: lista === l.id }"
      role="tab"
      :aria-selected="lista === l.id"
      @click="router.replace({ query: { l: l.id } })"
    >
      {{ l.nome }}
    </button>
  </div>

  <Sblocca v-if="!aperto" />
  <template v-else>
    <form class="scheda-box" style="margin-top: 12px" @submit.prevent="aggiungi">
      <label for="nuovo" class="nascosto-a-vista">Nuova voce</label>
      <input id="nuovo" v-model="testo" :placeholder="lista === 'regali' ? 'Idea regalo…' : lista === 'obiettivi' ? 'Un obiettivo…' : 'Cosa c\'è da fare…'" enterkeyhint="done" autocomplete="off" />
      <div v-if="lista !== 'obiettivi'" class="riga-campi" style="margin-top: 8px">
        <input v-if="lista === 'regali'" v-model="perChi" list="persone" placeholder="Per chi (vuoto = per me)" aria-label="Per chi" />
        <input v-if="lista === 'da_fare'" v-model="scadenza" type="date" aria-label="Entro il" />
        <button type="submit">Aggiungi</button>
      </div>
      <div v-else class="azioni"><button type="submit">Aggiungi</button></div>
      <datalist id="persone"><option value="me"></option><option v-for="p in persone" :key="p" :value="p"></option></datalist>
      <p v-if="errore" class="messaggio errore" role="alert">{{ errore }}</p>
    </form>

    <p v-if="!aperti.length" class="vuoto tenue">{{ LISTE.find((l) => l.id === lista)?.vuota }}</p>
    <template v-if="lista === 'regali'">
      <template v-for="[chi, voci] in perPersona" :key="chi">
        <h2>{{ chi === 'me' ? 'Per me' : chi === '?' ? 'Per qualcuno' : `Per ${chi}` }}</h2>
        <div class="scheda-box"><ElementoRiga v-for="e in voci" :key="e.id" :elemento="e" /></div>
      </template>
    </template>
    <div v-else-if="aperti.length" class="scheda-box">
      <ElementoRiga v-for="e in aperti" :key="e.id" :elemento="e" />
    </div>

    <template v-if="fatti.length">
      <button class="secondario" style="width: 100%" @click="vediFatti = !vediFatti">{{ vediFatti ? 'Nascondi' : 'Mostra' }} fatti ({{ fatti.length }})</button>
      <div v-if="vediFatti" class="scheda-box" style="margin-top: 8px"><ElementoRiga v-for="e in fatti" :key="e.id" :elemento="e" /></div>
    </template>
  </template>
</template>
