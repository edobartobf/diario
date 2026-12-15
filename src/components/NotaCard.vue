<script setup lang="ts">
import { computed, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { stato } from '../lib/archivio'
import { durata, ora } from '../lib/formato'
import { libroDa } from '../lib/libri'
import { aggiungi, NOMI_TIPO, proposteDi } from '../lib/proposte'
import { tagDi } from '../lib/tag'
import type { Nota } from '../lib/tipi'

const props = defineProps<{ nota: Nota; conLibro?: boolean }>()
const el = computed(() => stato.elaborazioni[props.nota.id])
const testo = computed(() => props.nota.testo || el.value?.testo_pulito || el.value?.trascrizione || '')
const vocali = computed(() => props.nota.media.filter((m) => m.tipo === 'audio'))
const foto = computed(() => props.nota.media.filter((m) => m.tipo === 'foto').length)
const libro = computed(() => (props.conLibro ? libroDa(props.nota.libro) : undefined))
const proposte = computed(() => proposteDi(props.nota.id))
const tag = computed(() => tagDi(props.nota))
const occupato = ref(false)
const errore = ref('')

async function aggiungiProposta(indice: number) {
  occupato.value = true
  errore.value = ''
  try {
    await aggiungi(el.value!, indice)
  } catch (e) {
    errore.value = e instanceof Error ? e.message : String(e)
  } finally {
    occupato.value = false
  }
}
</script>

<template>
  <article class="nota pop">
    <RouterLink :to="`/note/${nota.id}`" style="display: block; text-decoration: none">
      <div class="meta">
        <span v-for="v in vocali" :key="v.percorso" class="chip">▸ {{ durata(v.durata ?? 0) }}</span>
        <span>{{ nota.citazione ? 'dal Kindle' : ora(nota.creata_il) }}</span>
        <span v-if="foto">· {{ foto === 1 ? 'una foto' : `${foto} foto` }}</span>
        <span v-if="vocali.length && stato.inElaborazione.includes(nota.id)">· trascrivo…</span>
      </div>
      <p v-if="testo" class="testo" :class="{ citazione: nota.citazione }">{{ testo }}</p>
      <p v-else-if="vocali.length" class="tenue">Vocale non ancora trascritto</p>
    </RouterLink>
    <div v-if="libro || tag.length" class="chips">
      <RouterLink v-if="libro" :to="`/libri/${libro.id}`" class="chip">
        <img v-if="libro.copertina" :src="libro.copertina" alt="" class="mini-copertina" />{{ libro.titolo }}{{ nota.conclusiva ? ': cosa mi resta' : '' }}
      </RouterLink>
      <RouterLink v-for="t in tag" :key="t" :to="{ path: '/diario', query: { q: `#${t}` } }" class="chip">#{{ t }}</RouterLink>
    </div>
    <div v-for="p in proposte" :key="p.indice" class="idea">
      <span>{{ NOMI_TIPO[p.proposta.tipo] }}: <b>{{ p.proposta.testo }}</b><template v-if="p.proposta.per_chi && p.proposta.per_chi !== 'me'">, per {{ p.proposta.per_chi }}</template></span>
      <button class="piccolo verde" :disabled="occupato" @click="aggiungiProposta(p.indice)">Aggiungi</button>
    </div>
    <p v-if="errore" class="errore" role="alert">{{ errore }}</p>
  </article>
</template>
