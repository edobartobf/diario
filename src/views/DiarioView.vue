<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import BarraScrivi from '../components/BarraScrivi.vue'
import NotaCard from '../components/NotaCard.vue'
import Sblocca from '../components/Sblocca.vue'
import Testata from '../components/Testata.vue'
import { stato } from '../lib/archivio'
import { giornoLungo } from '../lib/formato'
import { giornoDi } from '../lib/id'
import { libroDa } from '../lib/libri'
import { aperto } from '../lib/sessione'
import { tagDi } from '../lib/tag'
import type { Nota } from '../lib/tipi'

const route = useRoute()
const router = useRouter()
const cerca = ref(typeof route.query.q === 'string' ? route.query.q : '')
const aperta = ref(!!cerca.value)
watch(
  () => route.query.q,
  (q) => {
    cerca.value = typeof q === 'string' ? q : ''
    aperta.value = aperta.value || !!cerca.value
  },
)
watch(cerca, (q) => router.replace({ query: q ? { q } : {} }))

const QUANTI = 60
const mostrati = ref(QUANTI)
// confronto senza maiuscole né accenti; "#tema" cerca solo tra i temi
const piano = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')
function corrisponde(n: Nota, parola: string): boolean {
  const tag = tagDi(n)
  if (parola.startsWith('#')) return tag.includes(parola.slice(1))
  const el = stato.elaborazioni[n.id]
  return piano([n.testo, el?.testo_pulito, el?.trascrizione, ...tag, libroDa(n.libro)?.titolo, n.link].join(' ')).includes(parola)
}
const parole = computed(() => piano(cerca.value).split(/\s+/).filter(Boolean))
const note = computed(() =>
  Object.values(stato.note)
    .filter((n) => parole.value.every((p) => corrisponde(n, p)))
    .sort((a, b) => b.creata_il.localeCompare(a.creata_il)),
)
const giorni = computed(() => {
  const per = new Map<string, Nota[]>()
  for (const n of note.value.slice(0, mostrati.value)) per.set(n.giorno, [...(per.get(n.giorno) ?? []), n])
  return [...per]
})
const oggi = giornoDi()
const ieri = giornoDi(new Date(Date.now() - 86_400_000))
const nomeGiorno = (g: string) => (g === oggi ? 'Oggi' : g === ieri ? 'Ieri' : giornoLungo(g))
</script>

<template>
  <Testata>
    <button class="piccolo" :aria-pressed="aperta" aria-label="Cerca" @click="aperta = !aperta">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" /></svg>
    </button>
  </Testata>
  <Sblocca v-if="!aperto" />
  <template v-else>
    <div v-if="aperta" style="display: flex; gap: 8px; margin-top: 16px">
      <label for="cerca" class="nascosto-a-vista">Cerca</label>
      <input id="cerca" v-model="cerca" type="search" enterkeyhint="search" placeholder="Una parola, un libro, #tema" autocomplete="off" />
    </div>
    <p v-if="!note.length" class="vuoto">{{ cerca ? 'Niente trovato.' : 'Il diario è vuoto: scrivi o parla qui sotto.' }}</p>
    <template v-for="[giorno, lista] in giorni" :key="giorno">
      <h2 class="giorno grande">{{ nomeGiorno(giorno) }}</h2>
      <NotaCard v-for="n in lista" :key="n.id" :nota="n" con-libro />
    </template>
    <p v-if="note.length > mostrati" style="text-align: center"><button @click="mostrati += QUANTI">Mostra le precedenti</button></p>
  </template>
  <BarraScrivi />
</template>
