<script setup lang="ts">
import { computed, ref } from 'vue'
import { RouterLink } from 'vue-router'
import ElementoRiga from '../components/ElementoRiga.vue'
import Sblocca from '../components/Sblocca.vue'
import Testata from '../components/Testata.vue'
import { crea, stato } from '../lib/archivio'
import { nuovoId } from '../lib/id'
import { aperto } from '../lib/sessione'
import type { Elemento, Lista } from '../lib/tipi'

const LISTE: { id: Lista; nome: string; esempio: string }[] = [
  { id: 'da_fare', nome: 'Da fare', esempio: 'Chiamare il dentista' },
  { id: 'obiettivi', nome: 'Obiettivi', esempio: 'Imparare la lingua dei segni' },
  { id: 'regali', nome: 'Regali', esempio: 'Libro di fotografia per Luca' },
]
const DUE_GIORNI = 2 * 86_400_000
// le voci fatte restano visibili due giorni, poi escono dalla lista
const voci = (l: Lista) =>
  Object.values(stato.elementi)
    .filter((e) => e.lista === l && (!e.fatto || Date.now() - Date.parse(e.fatto_il ?? '') < DUE_GIORNI))
    .sort((a, b) => Number(a.fatto) - Number(b.fatto) || (a.scadenza ?? '9999').localeCompare(b.scadenza ?? '9999') || b.creato_il.localeCompare(a.creato_il))
const perLista = computed(() => Object.fromEntries(LISTE.map((l) => [l.id, voci(l.id)])) as Record<Lista, Elemento[]>)

const nuova = ref<Lista | null>(null)
const testo = ref('')
const errore = ref('')
async function aggiungi(lista: Lista) {
  const t = testo.value.trim()
  if (!t) return
  errore.value = ''
  // "per Luca" in fondo a un regalo diventa la persona
  const perChi = lista === 'regali' ? t.match(/\s+per\s+(\S+)$/i)?.[1] : undefined
  try {
    await crea('elementi', {
      id: nuovoId(),
      lista,
      testo: perChi ? t.replace(/\s+per\s+\S+$/i, '') : t,
      fatto: false,
      per_chi: lista === 'regali' ? (perChi ?? 'me') : undefined,
      creato_il: new Date().toISOString(),
    })
    testo.value = ''
  } catch (e) {
    errore.value = e instanceof Error ? e.message : String(e)
  }
}
</script>

<template>
  <Testata>
    <RouterLink to="/impostazioni" class="btn" style="min-height: 38px; padding: 6px 10px" aria-label="Impostazioni">⚙</RouterLink>
  </Testata>
  <Sblocca v-if="!aperto" />
  <template v-else>
    <section v-for="l in LISTE" :key="l.id" class="sezione pop">
      <h2>
        {{ l.nome }}
        <button class="piccolo" :aria-label="`Aggiungi a ${l.nome}`" :aria-expanded="nuova === l.id" @click="nuova = nuova === l.id ? null : l.id">+</button>
      </h2>
      <form v-if="nuova === l.id" style="display: flex; gap: 8px; padding: 4px 0 12px" @submit.prevent="aggiungi(l.id)">
        <label :for="`nuova-${l.id}`" class="nascosto-a-vista">Nuova voce</label>
        <input :id="`nuova-${l.id}`" v-model="testo" :placeholder="l.esempio" autocomplete="off" enterkeyhint="done" />
        <button type="submit" class="verde">Ok</button>
      </form>
      <ElementoRiga v-for="e in perLista[l.id]" :key="e.id" :elemento="e" />
      <p v-if="!perLista[l.id].length && nuova !== l.id" class="tenue" style="padding: 4px 0 10px; font-size: 14px">Vuota.</p>
    </section>
    <p v-if="errore" class="errore" role="alert">{{ errore }}</p>
  </template>
</template>
