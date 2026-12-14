<script setup lang="ts">
import { computed, ref } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import Allegato from '../components/Allegato.vue'
import ProposteLista from '../components/ProposteLista.vue'
import Sblocca from '../components/Sblocca.vue'
import { elimina, modifica, stato } from '../lib/archivio'
import { giornoLungo, ora, tagDa } from '../lib/formato'
import { libroDa } from '../lib/libri'
import { aperto } from '../lib/sessione'

const route = useRoute()
const router = useRouter()
const id = computed(() => String(route.params.id))
const nota = computed(() => stato.note[id.value])
const el = computed(() => stato.elaborazioni[id.value])
const libro = computed(() => libroDa(nota.value?.libro))
const origine = computed(() => (nota.value?.origine ? stato.note[nota.value.origine] : undefined))
const nate = computed(() => [
  ...Object.values(stato.elementi).filter((e) => e.origine === id.value),
  ...Object.values(stato.note).filter((n) => n.origine === id.value),
])

const inModifica = ref(false)
const testo = ref('')
const punto = ref('')
const libroScelto = ref('')
const errore = ref('')
const lavoro = ref(false)

function modificaInizia() {
  testo.value = nota.value.testo
  punto.value = nota.value.punto ?? ''
  libroScelto.value = nota.value.libro ?? ''
  inModifica.value = true
}
async function salva() {
  lavoro.value = true
  errore.value = ''
  try {
    const t = testo.value.trim()
    await modifica('note', id.value, {
      ...nota.value,
      testo: t,
      tag: tagDa(t),
      libro: libroScelto.value || undefined,
      punto: libroScelto.value && punto.value.trim() ? punto.value.trim() : undefined,
    })
    inModifica.value = false
  } catch (e) {
    errore.value = e instanceof Error ? e.message : String(e)
  } finally {
    lavoro.value = false
  }
}
async function cancella() {
  if (!confirm('Eliminare questa nota, i suoi allegati e la trascrizione? Le voci già messe nelle liste restano.')) return
  lavoro.value = true
  try {
    await elimina('note', id.value)
    router.back()
  } catch (e) {
    errore.value = e instanceof Error ? e.message : String(e)
    lavoro.value = false
  }
}
</script>

<template>
  <Sblocca v-if="!aperto" />
  <p v-else-if="!nota" class="vuoto tenue">Nota non trovata (forse non è ancora arrivata: aggiorna tra poco).</p>
  <template v-else>
    <h1 class="giorno" style="margin-top: 4px">{{ giornoLungo(nota.giorno) }} · {{ ora(nota.creata_il) }}</h1>
    <p v-if="libro" class="meta">
      <RouterLink :to="`/libri/${libro.id}`">📖 {{ libro.titolo }}</RouterLink>
      <span v-if="nota.punto">{{ nota.punto }}</span>
    </p>

    <div class="scheda-box">
      <template v-if="inModifica">
        <label for="testo">Testo</label>
        <textarea id="testo" v-model="testo" rows="6"></textarea>
        <label for="libro">Libro</label>
        <select id="libro" v-model="libroScelto">
          <option value="">Nessuno</option>
          <option v-for="l in stato.libri" :key="l.id" :value="l.id">{{ l.titolo }}</option>
        </select>
        <template v-if="libroScelto">
          <label for="punto">Dove nel libro</label>
          <input id="punto" v-model="punto" placeholder="es. cap. 54" />
        </template>
        <div class="azioni">
          <button class="secondario" @click="inModifica = false">Annulla</button>
          <button :disabled="lavoro" @click="salva">Salva</button>
        </div>
      </template>
      <template v-else>
        <p v-if="nota.testo" class="testo-lungo">{{ nota.testo }}</p>
        <p v-if="nota.link" class="spezza">🔗 <a :href="nota.link" target="_blank" rel="noopener">{{ nota.link }}</a></p>
        <Allegato v-for="m in nota.media" :key="m.percorso" :media="m" />
        <template v-if="el?.testo_pulito || el?.trascrizione">
          <h2>Dal vocale</h2>
          <p class="testo-lungo">{{ el.testo_pulito || el.trascrizione }}</p>
          <details v-if="el.testo_pulito && el.trascrizione">
            <summary class="tenue">Trascrizione originale</summary>
            <p class="testo-lungo tenue">{{ el.trascrizione }}</p>
          </details>
        </template>
        <p v-if="stato.inElaborazione.includes(nota.id)" class="messaggio ok">In elaborazione: trascrizione e proposte arrivano tra poco.</p>
        <p v-if="el?.errore" class="messaggio avviso">{{ el.errore }}</p>
        <div v-if="nota.tag.length || el?.tag.length" class="meta">
          <span v-for="t in [...new Set([...nota.tag, ...(el?.tag ?? [])])]" :key="t">#{{ t }}</span>
        </div>
        <p v-if="origine" class="meta">
          Nata da <RouterLink :to="`/note/${origine.id}`">una nota del {{ giornoLungo(origine.giorno) }}</RouterLink>
        </p>
      </template>
    </div>

    <ProposteLista :nota="nota.id" />

    <template v-if="nate.length">
      <h2>Da questa nota</h2>
      <div class="scheda-box">
        <p v-for="x in nate" :key="x.id">
          <RouterLink :to="'lista' in x ? `/elementi/${x.id}` : `/note/${x.id}`">{{ 'lista' in x ? '☑️' : '📖' }} {{ x.testo }}</RouterLink>
        </p>
      </div>
    </template>

    <div v-if="!inModifica" class="azioni">
      <button class="secondario" @click="modificaInizia">Modifica</button>
      <button class="pericolo" :disabled="lavoro" @click="cancella">Elimina</button>
    </div>
    <p v-if="errore" class="messaggio errore" role="alert">{{ errore }}</p>
  </template>
</template>
