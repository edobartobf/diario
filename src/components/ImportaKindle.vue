<script setup lang="ts">
import { computed, ref } from 'vue'
import { stato } from '../lib/archivio'
import { importa, titoloBase, type BloccoNote } from '../lib/kindle'
import { copertinaDi, inizia } from '../lib/libri'

// Anteprima delle sottolineature del Kindle: su quale libro vanno, e cosa arriva
const props = defineProps<{ blocco: BloccoNote; libro?: string }>()
const emit = defineEmits<{ fatto: [libro: string, messaggio: string]; annulla: [] }>()

const trovato = computed(() => stato.libri.find((l) => titoloBase(l.titolo) === titoloBase(props.blocco.titolo)))
const scelto = ref(props.libro ?? trovato.value?.id ?? 'nuovo')
const frasi = computed(() => props.blocco.voci.filter((v) => v.tipo === 'evidenziazione').length)
const note = computed(() => props.blocco.voci.length - frasi.value)
const lavoro = ref(false)
const errore = ref('')
const titoloPulito = computed(() => props.blocco.titolo.replace(/\s*\([^()]*\)\s*$/, ''))

async function vai() {
  lavoro.value = true
  errore.value = ''
  try {
    let id = scelto.value
    if (id === 'nuovo') {
      const autore = props.blocco.autore.split(',')[0].trim()
      id = (await inizia({ titolo: titoloPulito.value, autore, copertina: await copertinaDi(titoloPulito.value, autore) })).id
    }
    const { nuove, gia } = await importa(props.blocco, id)
    emit('fatto', id, nuove ? `Importate ${nuove} ${nuove === 1 ? 'voce' : 'voci'}${gia ? ` (${gia} c'erano già)` : ''}` : 'Niente di nuovo: c\'era già tutto')
  } catch (e) {
    errore.value = e instanceof Error ? e.message : String(e)
  } finally {
    lavoro.value = false
  }
}
</script>

<template>
  <section class="pop" style="padding: 16px; margin-top: 16px">
    <h2 style="font-size: 20px; font-weight: 900">Dal Kindle</h2>
    <p class="tenue" style="margin-top: 4px">
      {{ frasi }} {{ frasi === 1 ? 'frase sottolineata' : 'frasi sottolineate' }}<template v-if="note"> e {{ note }} {{ note === 1 ? 'nota' : 'note' }}</template>
      da «{{ titoloPulito }}».
    </p>
    <label for="libro-kindle">Sul libro</label>
    <select id="libro-kindle" v-model="scelto">
      <option v-for="l in stato.libri" :key="l.id" :value="l.id">{{ l.titolo }}</option>
      <option value="nuovo">Nuovo: {{ titoloPulito }}</option>
    </select>
    <p v-for="(v, i) in blocco.voci.slice(0, 3)" :key="i" class="citazione" style="margin-top: 12px; font-size: 15px">{{ v.testo }}</p>
    <p v-if="blocco.voci.length > 3" class="tenue" style="margin-top: 8px">…e altre {{ blocco.voci.length - 3 }}</p>
    <div style="display: flex; gap: 10px; margin-top: 16px">
      <button :disabled="lavoro" @click="emit('annulla')">Annulla</button>
      <button class="verde" style="flex: 1" :disabled="lavoro" @click="vai">{{ lavoro ? 'Importo…' : 'Importa' }}</button>
    </div>
    <p v-if="errore" class="errore" role="alert" style="margin-top: 10px">{{ errore }}</p>
  </section>
</template>
