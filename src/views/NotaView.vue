<script setup lang="ts">
import { computed, ref } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import Allegato from '../components/Allegato.vue'
import Sblocca from '../components/Sblocca.vue'
import { elimina, modifica, stato } from '../lib/archivio'
import { giornoLungo, ora, tagDa } from '../lib/formato'
import { libroDa } from '../lib/libri'
import { aggiungi, NOMI_TIPO, proposteDi } from '../lib/proposte'
import { aperto } from '../lib/sessione'
import { cambiaTag, pulisciTag, tagDi } from '../lib/tag'

const route = useRoute()
const router = useRouter()
const id = computed(() => String(route.params.id))
const nota = computed(() => stato.note[id.value])
const el = computed(() => stato.elaborazioni[id.value])
const libro = computed(() => libroDa(nota.value?.libro))
const testo = computed(() => nota.value?.testo || el.value?.testo_pulito || el.value?.trascrizione || '')
const tag = computed(() => (nota.value ? tagDi(nota.value) : []))
const proposte = computed(() => proposteDi(id.value))

const inModifica = ref(false)
const bozza = ref('')
const bozzaLibro = ref('')
const nuovoTag = ref('')
const errore = ref('')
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
function modificaInizia() {
  bozza.value = testo.value
  bozzaLibro.value = nota.value.libro ?? ''
  inModifica.value = true
}
const salva = () =>
  esegui(async () => {
    const t = bozza.value.trim()
    const libro = bozzaLibro.value || undefined
    await modifica('note', id.value, {
      ...nota.value,
      testo: t,
      tag: [...new Set([...nota.value.tag, ...tagDa(t)])],
      libro,
      conclusiva: libro ? nota.value.conclusiva : undefined,
    })
    inModifica.value = false
  })
const togliTag = (t: string) => esegui(() => cambiaTag(nota.value, tag.value.filter((x) => x !== t)))
const aggiungiTag = () =>
  esegui(async () => {
    const t = pulisciTag(nuovoTag.value)
    if (t) await cambiaTag(nota.value, [...tag.value, t])
    nuovoTag.value = ''
  })
const cancella = () =>
  esegui(async () => {
    if (!confirm('Eliminare questa nota con i suoi allegati? Le voci già nelle liste restano.')) return
    await elimina('note', id.value)
    router.back()
  })
</script>

<template>
  <header class="testata">
    <button class="semplice" style="text-decoration: none; font-weight: 800" @click="router.back()">‹ Indietro</button>
  </header>
  <Sblocca v-if="!aperto" />
  <p v-else-if="!nota" class="vuoto">Nota non trovata (forse non è ancora arrivata).</p>
  <template v-else>
    <h1 class="giorno grande" style="margin-top: 10px">
      {{ giornoLungo(nota.giorno) }} <span class="tenue" style="font-size: 15px; font-weight: 600">{{ nota.citazione ? 'dal Kindle' : ora(nota.creata_il) }}</span>
    </h1>
    <div v-if="libro" class="chips" style="margin: 0 0 12px">
      <RouterLink :to="`/libri/${libro.id}`" class="chip">
        <img v-if="libro.copertina" :src="libro.copertina" alt="" class="mini-copertina" />{{ libro.titolo }}{{ nota.conclusiva ? ': cosa mi resta' : '' }}
      </RouterLink>
    </div>

    <Allegato v-for="m in nota.media" :key="m.percorso" :media="m" />

    <form v-if="inModifica" style="margin-top: 16px" @submit.prevent="salva">
      <label for="testo" class="nascosto-a-vista">Testo</label>
      <textarea id="testo" v-model="bozza" rows="8"></textarea>
      <label for="libro-nota">Libro</label>
      <select id="libro-nota" v-model="bozzaLibro">
        <option value="">Nessuno: va nel diario</option>
        <option v-for="l in stato.libri" :key="l.id" :value="l.id">{{ l.titolo }}</option>
      </select>
      <div style="display: flex; gap: 10px; margin-top: 10px">
        <button type="button" @click="inModifica = false">Annulla</button>
        <button type="submit" class="verde" style="flex: 1" :disabled="lavoro">Salva</button>
      </div>
    </form>
    <p
      v-else-if="testo"
      :class="{ citazione: nota.citazione }"
      style="font-size: 17px; line-height: 1.6; font-weight: 500; margin-top: 16px; white-space: pre-wrap; overflow-wrap: anywhere"
      @click="modificaInizia"
    >
      {{ testo }}
    </p>
    <p v-else-if="stato.inElaborazione.includes(nota.id)" class="tenue" style="margin-top: 16px">Sto trascrivendo il vocale: il testo arriva tra poco.</p>
    <p v-if="nota.link" style="margin-top: 10px; overflow-wrap: anywhere"><a :href="nota.link" target="_blank" rel="noopener">{{ nota.link }}</a></p>
    <p v-if="el?.errore" class="tenue" style="margin-top: 10px; font-size: 14px">{{ el.errore }}</p>

    <div class="chips" style="margin-top: 16px; align-items: center">
      <span v-for="t in tag" :key="t" class="chip">
        <RouterLink :to="{ path: '/diario', query: { q: `#${t}` } }" style="text-decoration: none">#{{ t }}</RouterLink>
        <button class="semplice" style="min-height: 0; padding: 0 2px; text-decoration: none" :aria-label="`Togli #${t}`" @click="togliTag(t)">×</button>
      </span>
      <form style="display: inline-flex" @submit.prevent="aggiungiTag">
        <label for="tag" class="nascosto-a-vista">Nuovo tema</label>
        <input id="tag" v-model="nuovoTag" placeholder="+ tema" autocomplete="off" enterkeyhint="done" style="width: 110px; padding: 4px 10px; font-size: 13px; border-width: 2px; border-radius: 8px" />
      </form>
    </div>

    <div v-for="p in proposte" :key="p.indice" class="idea">
      <span>{{ NOMI_TIPO[p.proposta.tipo] }}: <b>{{ p.proposta.testo }}</b></span>
      <button class="piccolo verde" :disabled="lavoro" @click="esegui(() => aggiungi(el!, p.indice))">Aggiungi</button>
    </div>

    <div v-if="!inModifica" style="display: flex; gap: 10px; margin-top: 26px">
      <button class="piccolo" @click="modificaInizia">Modifica</button>
      <button class="piccolo" :disabled="lavoro" @click="cancella">Elimina</button>
    </div>
    <p v-if="errore" class="errore" role="alert" style="margin-top: 10px">{{ errore }}</p>
  </template>
</template>
