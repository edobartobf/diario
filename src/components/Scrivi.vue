<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { crea, creaMedia, daElaborare, stato } from '../lib/archivio'
import { durata, tagDa } from '../lib/formato'
import { riduciFoto } from '../lib/foto'
import { giornoDi, nuovoId } from '../lib/id'
import { inLettura } from '../lib/libri'
import { dimenticaRegistrazione, registra, registrazioneDisponibile, registrazioneInterrotta, type Registrazione, type Vocale } from '../lib/registratore'
import type { Media } from '../lib/tipi'

const props = defineProps<{
  /** nota su questo libro (dalla pagina del libro) */
  libro?: string
  /** parte subito a registrare (scorciatoia «Registra un vocale») */
  registraSubito?: boolean
  /** contenuto ricevuto da «Condividi» */
  iniziale?: { testo: string; link: string; foto: Blob[]; vocale: Vocale | null }
}>()
const emit = defineEmits<{ salvata: [id: string] }>()

const testo = ref(props.iniziale?.testo ?? '')
const link = ref(props.iniziale?.link ?? '')
const libroScelto = ref(props.libro ?? '')
const punto = ref('')
const foto = ref<{ blob: Blob; url: string }[]>([])
const vocale = ref<Vocale | null>(props.iniziale?.vocale ?? null)
/** il vocale viene dal registratore: a nota salvata si cancella la sua copia di sicurezza */
let vocaleRegistrato = false
const urlVocale = computed(() => (vocale.value ? URL.createObjectURL(vocale.value.blob) : ''))
const interrotta = ref<Vocale | null>(null)

const rec = ref<Registrazione | null>(null)
const secondi = ref(0)
let orologio = 0
const salvando = ref(false)
const errore = ref('')
const fatto = ref('')

const libriScelta = computed(() => {
  const leggendo = inLettura()
  const altri = stato.libri.filter((l) => l.scaffale !== 'sto-leggendo' && l.id === libroScelto.value)
  return [...leggendo, ...altri]
})
const vuota = computed(() => !testo.value.trim() && !foto.value.length && !vocale.value && !link.value)

onMounted(async () => {
  for (const b of props.iniziale?.foto ?? []) await aggiungiFoto(b)
  if (props.registraSubito) await inizia()
  else interrotta.value = await registrazioneInterrotta()
})
onBeforeUnmount(() => {
  clearInterval(orologio)
  rec.value?.interrompi()
})

async function inizia() {
  errore.value = ''
  fatto.value = ''
  // una registrazione rimasta a metà diventa una nota prima di cominciarne un'altra
  const vecchia = interrotta.value ?? (await registrazioneInterrotta())
  interrotta.value = null
  if (vecchia) {
    try {
      await salvaNota({ testo: '', foto: [], vocale: vecchia, libro: '', punto: '', link: '' })
      await dimenticaRegistrazione()
    } catch (e) {
      errore.value = e instanceof Error ? e.message : String(e)
      interrotta.value = vecchia
      return
    }
  }
  try {
    rec.value = await registra(() => void fine())
  } catch (e) {
    errore.value = e instanceof Error ? e.message : String(e)
    return
  }
  secondi.value = 0
  orologio = window.setInterval(() => (secondi.value = Math.round((Date.now() - (rec.value?.inizio ?? Date.now())) / 1000)), 500)
}

async function fine() {
  const r = rec.value
  if (!r) return
  clearInterval(orologio)
  rec.value = null
  vocale.value = await r.ferma()
  vocaleRegistrato = true
  await salva()
}

async function annullaRegistrazione() {
  clearInterval(orologio)
  await rec.value?.annulla()
  rec.value = null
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

interface Contenuto {
  testo: string
  foto: Blob[]
  vocale: Vocale | null
  libro: string
  punto: string
  link: string
}

/** Cifra e mette in coda d'invio la nota con i suoi allegati; se c'è da trascrivere o analizzare, la mette in coda per la Action. */
async function salvaNota(c: Contenuto): Promise<string> {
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
    libro: c.libro || undefined,
    punto: c.libro && c.punto.trim() ? c.punto.trim() : undefined,
    tag: tagDa(t),
    link: c.link || undefined,
  })
  if (t || c.vocale) await daElaborare(id)
  return id
}

async function salva() {
  if (vuota.value || salvando.value) return
  salvando.value = true
  errore.value = ''
  try {
    const conVocale = !!vocale.value
    const id = await salvaNota({ testo: testo.value, foto: foto.value.map((f) => f.blob), vocale: vocale.value, libro: libroScelto.value, punto: punto.value, link: link.value })
    if (vocaleRegistrato) await dimenticaRegistrazione()
    vocaleRegistrato = false
    for (const f of foto.value) URL.revokeObjectURL(f.url)
    testo.value = ''
    link.value = ''
    punto.value = ''
    foto.value = []
    vocale.value = null
    if (!props.libro) libroScelto.value = ''
    fatto.value = conVocale ? '✓ Salvata: la trascrizione arriva tra qualche minuto' : '✓ Salvata'
    emit('salvata', id)
  } catch (e) {
    errore.value = e instanceof Error ? e.message : String(e)
  } finally {
    salvando.value = false
  }
}

async function recupera(tieni: boolean) {
  if (tieni) {
    vocale.value = interrotta.value
    vocaleRegistrato = true
    interrotta.value = null
    await salva()
  } else {
    interrotta.value = null
    await dimenticaRegistrazione()
  }
}
</script>

<template>
  <div class="scheda-box">
    <div v-if="interrotta" class="messaggio avviso">
      Una registrazione si è interrotta (circa {{ durata(interrotta.durata) }}).
      <div class="riga-comandi">
        <button class="piccolo" @click="recupera(true)">Salvala</button>
        <button class="piccolo secondario" @click="recupera(false)">Buttala</button>
      </div>
    </div>

    <template v-if="rec">
      <button class="registra attiva" @click="fine">⏹ Fine e salva · <span class="tempo">{{ durata(secondi) }}</span></button>
      <div class="riga-comandi">
        <span class="tenue">Sto registrando: parla pure con calma.</span>
        <span class="spazio"></span>
        <button class="piccolo secondario" @click="annullaRegistrazione">Annulla</button>
      </div>
    </template>
    <button v-else-if="registrazioneDisponibile()" class="registra" :disabled="salvando" @click="inizia">🎙 Registra un vocale</button>

    <label for="testo-nota" class="nascosto-a-vista">Nota</label>
    <textarea id="testo-nota" v-model="testo" rows="3" placeholder="…oppure scrivi: un pensiero, una cosa da fare, un'idea regalo" style="margin-top: 12px"></textarea>
    <p v-if="link" class="tenue spezza">🔗 {{ link }}</p>

    <div v-if="foto.length" class="anteprime">
      <img v-for="(f, i) in foto" :key="f.url" :src="f.url" alt="Foto da allegare" @click="foto.splice(i, 1)" />
    </div>
    <audio v-if="vocale" controls :src="urlVocale"></audio>

    <template v-if="!props.libro">
      <label for="libro-nota">Su un libro?</label>
      <select id="libro-nota" v-model="libroScelto">
        <option value="">No</option>
        <option v-for="l in libriScelta" :key="l.id" :value="l.id">{{ l.titolo }}</option>
      </select>
    </template>
    <template v-if="libroScelto">
      <label for="punto-nota">Dove nel libro <span class="tenue">(facoltativo)</span></label>
      <input id="punto-nota" v-model="punto" placeholder="es. cap. 54, p. 212" autocomplete="off" />
    </template>

    <div class="azioni">
      <label class="pulsante-link secondario" for="foto-nota">📷 Foto</label>
      <input id="foto-nota" class="nascosto-a-vista" type="file" accept="image/*" multiple @change="sceltaFoto" />
      <button :disabled="vuota || salvando || !!rec" @click="salva">{{ salvando ? 'Salvo…' : 'Salva' }}</button>
    </div>
    <p v-if="fatto" class="messaggio ok" role="status">{{ fatto }}</p>
    <p v-if="errore" class="messaggio errore" role="alert">{{ errore }}</p>
  </div>
</template>
