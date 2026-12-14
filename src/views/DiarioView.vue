<script setup lang="ts">
import { computed, ref } from 'vue'
import ElementoRiga from '../components/ElementoRiga.vue'
import NotaCard from '../components/NotaCard.vue'
import Sblocca from '../components/Sblocca.vue'
import { stato } from '../lib/archivio'
import { giornoLungo } from '../lib/formato'
import { libroDa } from '../lib/libri'
import { aperto } from '../lib/sessione'
import type { Nota } from '../lib/tipi'

const cerca = ref('')
const QUANTI = 60
const mostrati = ref(QUANTI)

// confronto senza maiuscole né accenti
const piano = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')
function testoDi(n: Nota): string {
  const el = stato.elaborazioni[n.id]
  return piano([n.testo, el?.testo_pulito, el?.trascrizione, ...n.tag, ...(el?.tag ?? []), libroDa(n.libro)?.titolo, n.punto, n.link].join(' '))
}

const parole = computed(() => piano(cerca.value).split(/\s+/).filter(Boolean).map((p) => p.replace(/^#/, '')))
const note = computed(() =>
  Object.values(stato.note)
    .filter((n) => !parole.value.length || parole.value.every((p) => testoDi(n).includes(p)))
    .sort((a, b) => b.creata_il.localeCompare(a.creata_il)),
)
const giorni = computed(() => {
  const per = new Map<string, Nota[]>()
  for (const n of note.value.slice(0, mostrati.value)) per.set(n.giorno, [...(per.get(n.giorno) ?? []), n])
  return [...per]
})
const elementi = computed(() =>
  parole.value.length ? Object.values(stato.elementi).filter((e) => parole.value.every((p) => piano(`${e.testo} ${e.per_chi ?? ''}`).includes(p))) : [],
)
</script>

<template>
  <h1>Diario</h1>
  <Sblocca v-if="!aperto" />
  <template v-else>
    <label for="cerca" class="nascosto-a-vista">Cerca</label>
    <input id="cerca" v-model="cerca" type="search" enterkeyhint="search" placeholder="Cerca in note, vocali, tag, libri…" autocomplete="off" />
    <template v-if="elementi.length">
      <h2>Nelle liste</h2>
      <div class="scheda-box"><ElementoRiga v-for="e in elementi" :key="e.id" :elemento="e" /></div>
    </template>
    <p v-if="!note.length" class="vuoto tenue">{{ cerca ? 'Niente trovato.' : 'Il diario è ancora vuoto: comincia da Oggi.' }}</p>
    <template v-for="[giorno, lista] in giorni" :key="giorno">
      <h2 class="giorno">{{ giornoLungo(giorno) }}</h2>
      <NotaCard v-for="n in lista" :key="n.id" :nota="n" />
    </template>
    <div v-if="note.length > mostrati" class="azioni">
      <button class="secondario" @click="mostrati += QUANTI">Mostra altre</button>
    </div>
  </template>
</template>
