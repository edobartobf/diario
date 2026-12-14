<script setup lang="ts">
import { computed, ref, watchEffect } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import ElementoRiga from '../components/ElementoRiga.vue'
import Sblocca from '../components/Sblocca.vue'
import { crea, elimina, modifica, stato } from '../lib/archivio'
import { giornoLungo } from '../lib/formato'
import { nuovoId } from '../lib/id'
import { aperto } from '../lib/sessione'
import type { Elemento } from '../lib/tipi'

const route = useRoute()
const router = useRouter()
const id = computed(() => String(route.params.id))
const elemento = computed(() => stato.elementi[id.value])
const origine = computed(() => (elemento.value?.origine ? stato.note[elemento.value.origine] : undefined))
const passi = computed(() => Object.values(stato.elementi).filter((e) => e.obiettivo === id.value))
const obiettivi = computed(() => Object.values(stato.elementi).filter((e) => e.lista === 'obiettivi' && !e.fatto))

const bozza = ref<Elemento | null>(null)
watchEffect(() => {
  if (elemento.value && bozza.value?.id !== elemento.value.id) bozza.value = { ...elemento.value }
})
const nuovoPasso = ref('')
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
const salva = () =>
  esegui(async () => {
    const b = bozza.value!
    await modifica('elementi', id.value, {
      ...b,
      testo: b.testo.trim(),
      scadenza: b.scadenza || undefined,
      per_chi: b.lista === 'regali' ? b.per_chi?.trim() || 'me' : undefined,
      obiettivo: b.lista === 'da_fare' ? b.obiettivo || undefined : undefined,
    })
    router.back()
  })
const aggiungiPasso = () =>
  esegui(async () => {
    if (!nuovoPasso.value.trim()) return
    await crea('elementi', { id: nuovoId(), lista: 'da_fare', testo: nuovoPasso.value.trim(), fatto: false, obiettivo: id.value, creato_il: new Date().toISOString() })
    nuovoPasso.value = ''
  })
const cancella = () =>
  esegui(async () => {
    if (!confirm('Eliminare questa voce?')) return
    await elimina('elementi', id.value)
    router.back()
  })
</script>

<template>
  <Sblocca v-if="!aperto" />
  <p v-else-if="!elemento || !bozza" class="vuoto tenue">Voce non trovata.</p>
  <template v-else>
    <h1>{{ { da_fare: 'Da fare', obiettivi: 'Obiettivo', regali: 'Regalo o desiderio' }[elemento.lista] }}</h1>
    <div class="scheda-box">
      <label for="testo">Testo</label>
      <textarea id="testo" v-model="bozza.testo" rows="3"></textarea>
      <label for="lista">Lista</label>
      <select id="lista" v-model="bozza.lista">
        <option value="da_fare">Da fare</option>
        <option value="obiettivi">Obiettivi</option>
        <option value="regali">Regali e desideri</option>
      </select>
      <template v-if="bozza.lista === 'regali'">
        <label for="perchi">Per chi</label>
        <input id="perchi" v-model="bozza.per_chi" placeholder="me = per te" />
      </template>
      <template v-if="bozza.lista === 'da_fare'">
        <label for="scadenza">Entro il</label>
        <input id="scadenza" v-model="bozza.scadenza" type="date" />
        <label for="obiettivo">Passo verso un obiettivo</label>
        <select id="obiettivo" v-model="bozza.obiettivo">
          <option :value="undefined">Nessuno</option>
          <option v-for="o in obiettivi" :key="o.id" :value="o.id">{{ o.testo }}</option>
        </select>
      </template>
      <div class="azioni">
        <button class="pericolo" :disabled="lavoro" @click="cancella">Elimina</button>
        <button :disabled="lavoro || !bozza.testo.trim()" @click="salva">Salva</button>
      </div>
    </div>
    <p v-if="origine" class="meta">Nata da <RouterLink :to="`/note/${origine.id}`">una nota del {{ giornoLungo(origine.giorno) }}</RouterLink></p>

    <template v-if="elemento.lista === 'obiettivi'">
      <h2>Passi concreti</h2>
      <div class="scheda-box">
        <ElementoRiga v-for="p in passi" :key="p.id" :elemento="p" senza-obiettivo />
        <form class="riga-comandi" @submit.prevent="aggiungiPasso">
          <label for="passo" class="nascosto-a-vista">Nuovo passo</label>
          <input id="passo" v-model="nuovoPasso" placeholder="es. cercare un corso" autocomplete="off" />
          <button type="submit" class="piccolo" :disabled="lavoro">Aggiungi</button>
        </form>
      </div>
    </template>
    <p v-if="errore" class="messaggio errore" role="alert">{{ errore }}</p>
  </template>
</template>
