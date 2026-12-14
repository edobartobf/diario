<script setup lang="ts">
import { ref } from 'vue'
import { inProva } from '../lib/impostazioni'
import { apri } from '../lib/sessione'

// Form di accesso vero (username + current-password): così Bitwarden e il gestore di Chrome compilano la password
const password = ref('')
const errore = ref('')
const lavoro = ref(false)

async function invia() {
  lavoro.value = true
  errore.value = ''
  try {
    await apri(password.value)
    password.value = ''
  } catch (e) {
    errore.value = e instanceof Error ? e.message : String(e)
  } finally {
    lavoro.value = false
  }
}
</script>

<template>
  <form class="scheda-box" method="post" action="#" @submit.prevent="invia">
    <h2>🔒 Diario chiuso</h2>
    <p class="tenue">Per rileggere serve la password. Poi resta aperto finché lo usi, e si richiude dopo un'ora di pausa.</p>
    <label for="utente" class="nascosto-a-vista">Utente</label>
    <input id="utente" name="username" class="nascosto-a-vista" autocomplete="username" value="diario" readonly tabindex="-1" spellcheck="false" />
    <label for="password">Password</label>
    <input id="password" v-model="password" name="password" type="password" autocomplete="current-password" enterkeyhint="done" required />
    <p v-if="inProva" class="tenue">Modalità di prova: la password è «prova».</p>
    <div class="azioni"><button type="submit" :disabled="lavoro">{{ lavoro ? 'Apro…' : 'Apri il diario' }}</button></div>
    <p v-if="errore" class="messaggio errore" role="alert">{{ errore }}</p>
  </form>
</template>
