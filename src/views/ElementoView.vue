<script setup lang="ts">
import { computed, ref, watchEffect } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import Sblocca from '../components/Sblocca.vue'
import { elimina, modifica, stato } from '../lib/archivio'
import { giornoLungo } from '../lib/formato'
import { aperto } from '../lib/sessione'
import type { Elemento } from '../lib/tipi'

const route = useRoute()
const router = useRouter()
const id = computed(() => String(route.params.id))
const elemento = computed(() => stato.elementi[id.value])
const origine = computed(() => (elemento.value?.origine ? stato.note[elemento.value.origine] : undefined))
const bozza = ref<Elemento | null>(null)
watchEffect(() => {
  if (elemento.value && bozza.value?.id !== elemento.value.id) bozza.value = { ...elemento.value }
})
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
      scadenza: b.lista === 'da_fare' ? b.scadenza || undefined : undefined,
      per_chi: b.lista === 'regali' ? b.per_chi?.trim() || 'me' : undefined,
    })
    router.back()
  })
const cancella = () =>
  esegui(async () => {
    if (!confirm('Eliminare questa voce?')) return
    await elimina('elementi', id.value)
    router.back()
  })
</script>

<template>
  <header class="testata"><RouterLink to="/liste" class="indietro">‹ Liste</RouterLink></header>
  <Sblocca v-if="!aperto" />
  <p v-else-if="!elemento || !bozza" class="vuoto">Voce non trovata.</p>
  <form v-else class="pop" style="padding: 16px; margin-top: 12px" @submit.prevent="salva">
    <label for="testo" style="margin-top: 0">Testo</label>
    <textarea id="testo" v-model="bozza.testo" rows="3" required></textarea>
    <label for="lista">Lista</label>
    <select id="lista" v-model="bozza.lista">
      <option value="da_fare">Da fare</option>
      <option value="obiettivi">Obiettivi</option>
      <option value="regali">Regali</option>
    </select>
    <template v-if="bozza.lista === 'da_fare'">
      <label for="scadenza">Entro il</label>
      <input id="scadenza" v-model="bozza.scadenza" type="date" />
    </template>
    <template v-if="bozza.lista === 'regali'">
      <label for="perchi">Per chi</label>
      <input id="perchi" v-model="bozza.per_chi" placeholder="me = per te" />
    </template>
    <div style="display: flex; gap: 10px; margin-top: 18px">
      <button type="button" :disabled="lavoro" @click="cancella">Elimina</button>
      <button type="submit" class="verde" style="flex: 1" :disabled="lavoro">Salva</button>
    </div>
    <p v-if="origine" class="tenue" style="margin-top: 14px; font-size: 14px">
      Da <RouterLink :to="`/note/${origine.id}`">una nota del {{ giornoLungo(origine.giorno) }}</RouterLink>
    </p>
    <p v-if="errore" class="errore" role="alert" style="margin-top: 10px">{{ errore }}</p>
  </form>
</template>
