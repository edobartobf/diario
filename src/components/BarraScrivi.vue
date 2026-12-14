<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { crea, creaMedia, daElaborare } from '../lib/archivio'
import { durata, tagDa } from '../lib/formato'
import { riduciFoto } from '../lib/foto'
import { giornoDi, nuovoId } from '../lib/id'
import { libroDa } from '../lib/libri'
import { dimenticaRegistrazione, registra, registrazioneDisponibile, registrazioneInterrotta, type Destinazione, type Registrazione, type Vocale } from '../lib/registratore'
import type { Media } from '../lib/tipi'

// La barra in fondo: scrivi, fotografa, oppure tocca il pulsante verde e parla.
const props = defineProps<{
  /** la nota va su questo libro */
  libro?: string
  /** è il «Cosa mi resta» del libro */
  conclusiva?: boolean
  segnaposto?: string
  /** contenuto ricevuto da «Condividi» */
  iniziale?: { testo: string; link: string; foto: Blob[]; vocale: Vocale | null }
}>()
const emit = defineEmits<{ salvata: [id: string] }>()

const testo = ref(props.iniziale?.testo ?? '')
const link = ref(props.iniziale?.link ?? '')
const foto = ref<{ blob: Blob; url: string }[]>([])
const vocale = ref<Vocale | null>(props.iniziale?.vocale ?? null)
/** il vocale viene dal registratore: a nota salvata si cancella la sua copia di sicurezza */
let vocaleRegistrato = false
const interrotta = ref<(Vocale & Destinazione) | null>(null)
const dialogo = ref<HTMLDialogElement | null>(null)
const rec = ref<Registrazione | null>(null)
const secondi = ref(0)
const onda = ref<number[]>([])
let orologio = 0
const salvando = ref(false)
const errore = ref('')
const fatto = ref('')
let timerFatto = 0

const pieno = computed(() => !!(testo.value.trim() || foto.value.length || vocale.value || link.value))
const libro = computed(() => libroDa(props.libro))

onMounted(async () => {
  for (const b of props.iniziale?.foto ?? []) await aggiungiFoto(b)
  interrotta.value = await registrazioneInterrotta()
})
onBeforeUnmount(() => {
  clearInterval(orologio)
  clearTimeout(timerFatto)
  rec.value?.interrompi()
})

async function inizia() {
  errore.value = ''
  // una registrazione rimasta a metà diventa una nota prima di cominciarne un'altra
  const vecchia = interrotta.value ?? (await registrazioneInterrotta())
  interrotta.value = null
  if (vecchia) {
    try {
      await salvaNota({ testo: '', foto: [], vocale: vecchia, link: '' }, vecchia)
      await dimenticaRegistrazione()
    } catch (e) {
      errore.value = e instanceof Error ? e.message : String(e)
      interrotta.value = vecchia
      return
    }
  }
  try {
    rec.value = await registra(() => void fine(), { libro: props.libro, conclusiva: props.conclusiva })
  } catch (e) {
    errore.value = e instanceof Error ? e.message : String(e)
    return
  }
  secondi.value = 0
  onda.value = []
  orologio = window.setInterval(() => {
    const r = rec.value
    if (!r) return
    secondi.value = Math.floor((Date.now() - r.inizio) / 1000)
    onda.value = [...onda.value, r.livello()].slice(-34)
  }, 120)
}
defineExpose({ inizia })

// la registrazione è un <dialog> modale: la pagina sotto non si tocca, e il gesto «indietro» la chiude salvandola
watch(rec, async (r) => {
  await nextTick()
  if (r && !dialogo.value?.open) dialogo.value?.showModal()
  if (!r && dialogo.value?.open) dialogo.value.close()
})

async function fine() {
  const r = rec.value
  if (!r) return
  clearInterval(orologio)
  rec.value = null
  vocale.value = await r.ferma()
  vocaleRegistrato = true
  await salva()
}

async function annulla() {
  clearInterval(orologio)
  const r = rec.value
  rec.value = null
  await r?.annulla()
}

async function aggiungiFoto(b: Blob) {
  try {
    const ridotta = await riduciFoto(b)
    foto.value.push({ blob: ridotta, url: URL.createObjectURL(ridotta) })
  } catch (e) {
    errore.value = e instanceof Error ? e.message : String(e)
  }
}
async function sceltaFoto(ev: Event) {
  const input = ev.target as HTMLInputElement
  for (const f of input.files ?? []) await aggiungiFoto(f)
  input.value = ''
}

const bytes = async (b: Blob) => new Uint8Array(await b.arrayBuffer())

/** Cifra e mette in coda d'invio la nota con i suoi allegati; se c'è testo o un vocale, la Action la elabora. */
async function salvaNota(c: { testo: string; foto: Blob[]; vocale: Vocale | null; link: string }, dove: Destinazione = props): Promise<string> {
  const media: Media[] = []
  if (c.vocale) media.push({ percorso: await creaMedia(await bytes(c.vocale.blob)), tipo: 'audio', mime: c.vocale.mime, durata: c.vocale.durata })
  for (const f of c.foto) media.push({ percorso: await creaMedia(await bytes(f)), tipo: 'foto', mime: 'image/jpeg' })
  const id = nuovoId()
  const t = c.testo.trim()
  await crea('note', {
    id,
    creata_il: new Date().toISOString(),
    giorno: giornoDi(),
    testo: t,
    media,
    libro: dove.libro || undefined,
    conclusiva: dove.conclusiva || undefined,
    tag: tagDa(t),
    link: c.link || undefined,
  })
  // le note scritte sui libri non hanno niente da elaborare (né vocale né proposte): si risparmia un giro della Action
  if (c.vocale || (t && !dove.libro)) await daElaborare(id)
  return id
}

async function salva() {
  if (!pieno.value || salvando.value) return
  salvando.value = true
  errore.value = ''
  try {
    const conVocale = !!vocale.value
    const id = await salvaNota({ testo: testo.value, foto: foto.value.map((f) => f.blob), vocale: vocale.value, link: link.value })
    if (vocaleRegistrato) await dimenticaRegistrazione()
    vocaleRegistrato = false
    for (const f of foto.value) URL.revokeObjectURL(f.url)
    testo.value = ''
    link.value = ''
    foto.value = []
    vocale.value = null
    fatto.value = conVocale ? 'Salvata: il testo arriva tra qualche minuto' : 'Salvata'
    clearTimeout(timerFatto)
    timerFatto = window.setTimeout(() => (fatto.value = ''), 4000)
    emit('salvata', id)
  } catch (e) {
    errore.value = e instanceof Error ? e.message : String(e)
  } finally {
    salvando.value = false
  }
}

async function recupera(tieni: boolean) {
  if (tieni && interrotta.value) {
    const v = interrotta.value
    interrotta.value = null
    try {
      // torna al libro (o al «Cosa mi resta») su cui stava registrando
      await salvaNota({ testo: '', foto: [], vocale: v, link: '' }, v)
      await dimenticaRegistrazione()
      fatto.value = 'Salvata: il testo arriva tra qualche minuto'
    } catch (e) {
      errore.value = e instanceof Error ? e.message : String(e)
      interrotta.value = v
    }
  } else {
    interrotta.value = null
    await dimenticaRegistrazione()
  }
}
</script>

<template>
  <div class="barra-scrivi">
    <div v-if="interrotta" class="avviso pop">
      <span style="flex: 1">Una registrazione si è interrotta ({{ durata(interrotta.durata) }}).</span>
      <button class="piccolo verde" @click="recupera(true)">Salvala</button>
      <button class="piccolo" @click="recupera(false)">Buttala</button>
    </div>
    <div v-if="foto.length || vocale || link" class="allegati">
      <img v-for="(f, i) in foto" :key="f.url" :src="f.url" alt="Foto da allegare (tocca per toglierla)" @click="foto.splice(i, 1)" />
      <span v-if="vocale" class="chip">Vocale allegato</span>
      <span v-if="link" class="chip" style="max-width: 100%; overflow: hidden; text-overflow: ellipsis">{{ link }}</span>
    </div>
    <p v-if="fatto" class="fatto" role="status">{{ fatto }}</p>
    <p v-if="errore" class="errore" role="alert" style="margin-bottom: 8px">{{ errore }}</p>
    <div class="cattura">
      <div class="campo pop">
        <label for="scrivi" class="nascosto-a-vista">Nota</label>
        <textarea id="scrivi" v-model="testo" rows="1" :placeholder="segnaposto ?? 'Cosa ti passa per la testa?'"></textarea>
        <label class="foto-btn" for="foto" title="Foto">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><rect x="3" y="7" width="18" height="13" rx="3" /><circle cx="12" cy="13.5" r="3.5" /><path d="M9 7l1.5-3h3L15 7" /></svg>
          <span class="nascosto-a-vista">Aggiungi una foto</span>
        </label>
        <input id="foto" class="nascosto-a-vista" type="file" accept="image/*" multiple @change="sceltaFoto" />
      </div>
      <button v-if="pieno" class="grande" :disabled="salvando" aria-label="Salva" @click="salva">
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5M5 12l7-7 7 7" /></svg>
      </button>
      <button v-else-if="registrazioneDisponibile()" class="grande" aria-label="Registra un vocale" @click="inizia">
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></svg>
      </button>
    </div>
  </div>

  <dialog ref="dialogo" class="registrazione" aria-label="Registrazione in corso" @close="rec && fine()">
    <template v-if="rec">
      <div class="su-cosa">
        <template v-if="libro">
          <img v-if="libro.copertina" :src="libro.copertina" alt="" class="copertina" style="width: 44px; height: 66px; box-shadow: 3px 3px 0 var(--ink)" />
          <span>{{ libro.titolo }}<br /><span style="font-weight: 600">{{ conclusiva ? 'Cosa mi resta' : 'Un pensiero sul libro' }}</span></span>
        </template>
        <span v-else>Sto ascoltando</span>
      </div>
      <p class="tempo" aria-live="off">{{ durata(secondi) }}</p>
      <div class="onda" aria-hidden="true">
        <i v-for="(l, i) in onda" :key="i" :style="{ height: `${6 + l * 90}px` }"></i>
      </div>
      <div class="giu">
        <button class="ferma" aria-label="Fine: salva il vocale" @click="fine"><i></i></button>
        <button class="semplice" @click="annulla">Annulla</button>
      </div>
    </template>
  </dialog>
</template>
