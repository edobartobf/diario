<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { stato } from '../lib/archivio'
import { dataBreve, ora } from '../lib/formato'
import { decidi, NOMI_TIPO, proposteAperte } from '../lib/proposte'
import type { Elaborazione, Proposta, TipoProposta } from '../lib/tipi'

/** solo le proposte di questa nota (pagina della nota); altrimenti tutte */
const props = defineProps<{ nota?: string }>()

const gruppi = computed(() => {
  const per = new Map<string, { el: Elaborazione; voci: { indice: number; proposta: Proposta }[] }>()
  for (const { el, indice, proposta } of proposteAperte()) {
    if (props.nota && el.nota !== props.nota) continue
    if (!per.has(el.nota)) per.set(el.nota, { el, voci: [] })
    per.get(el.nota)!.voci.push({ indice, proposta })
  }
  return [...per.values()]
})

// le modifiche fatte prima di decidere (tipo, testo, per chi)
const bozze = reactive<Record<string, Proposta>>({})
const bozza = (nota: string, i: number, p: Proposta) => (bozze[`${nota}:${i}`] ??= { ...p })
const occupato = ref('')
const errore = ref('')
const tipi = Object.keys(NOMI_TIPO) as TipoProposta[]
const persone = computed(() => [...new Set(Object.values(stato.elementi).flatMap((e) => (e.per_chi ? [e.per_chi] : [])))])

async function scegli(el: Elaborazione, voci: { indice: number; proposta: Proposta }[], tieni: boolean) {
  occupato.value = el.nota
  errore.value = ''
  try {
    await decidi(
      el,
      voci.map((v) => ({ indice: v.indice, proposta: bozza(el.nota, v.indice, v.proposta), tieni })),
    )
  } catch (e) {
    errore.value = e instanceof Error ? e.message : String(e)
  } finally {
    occupato.value = ''
  }
}
</script>

<template>
  <section v-if="gruppi.length" aria-labelledby="titolo-proposte">
    <h2 v-if="!nota" id="titolo-proposte">Da sistemare</h2>
    <p v-if="errore" class="messaggio errore" role="alert">{{ errore }}</p>
    <div v-for="g in gruppi" :key="g.el.nota" class="scheda-box proposta">
      <p v-if="!nota" class="meta">
        <RouterLink :to="`/note/${g.el.nota}`">
          Dalla nota {{ stato.note[g.el.nota] ? `di ${dataBreve(stato.note[g.el.nota].giorno)} alle ${ora(stato.note[g.el.nota].creata_il)}` : '' }}
        </RouterLink>
      </p>
      <div v-for="v in g.voci" :key="v.indice" class="riga-elemento">
        <div class="testo">
          <select v-model="bozza(g.el.nota, v.indice, v.proposta).tipo" :aria-label="'Lista per: ' + v.proposta.testo">
            <option v-for="t in tipi" :key="t" :value="t">{{ NOMI_TIPO[t] }}</option>
          </select>
          <textarea v-model="bozza(g.el.nota, v.indice, v.proposta).testo" rows="2" aria-label="Testo" style="margin-top: 6px; min-height: 0"></textarea>
          <input
            v-if="bozza(g.el.nota, v.indice, v.proposta).tipo === 'regalo'"
            v-model="bozza(g.el.nota, v.indice, v.proposta).per_chi"
            list="persone-regali"
            placeholder="Per chi («me» se lo vuoi tu)"
            aria-label="Per chi"
            style="margin-top: 6px"
          />
          <select
            v-if="bozza(g.el.nota, v.indice, v.proposta).tipo === 'nota_libro'"
            v-model="bozza(g.el.nota, v.indice, v.proposta).libro"
            aria-label="Libro"
            style="margin-top: 6px"
          >
            <option :value="null">Nessun libro</option>
            <option v-for="l in stato.libri" :key="l.id" :value="l.id">{{ l.titolo }}</option>
          </select>
          <p v-if="v.proposta.scadenza" class="meta">📅 {{ dataBreve(v.proposta.scadenza) }}</p>
          <div class="riga-comandi">
            <button class="piccolo" :disabled="!!occupato" @click="scegli(g.el, [v], true)">Tieni</button>
            <button class="piccolo secondario" :disabled="!!occupato" @click="scegli(g.el, [v], false)">Scarta</button>
          </div>
        </div>
      </div>
      <div v-if="g.voci.length > 1" class="azioni">
        <button class="secondario" :disabled="!!occupato" @click="scegli(g.el, g.voci, true)">Tieni tutte ({{ g.voci.length }})</button>
      </div>
    </div>
    <datalist id="persone-regali">
      <option value="me"></option>
      <option v-for="p in persone" :key="p" :value="p"></option>
    </datalist>
  </section>
</template>
