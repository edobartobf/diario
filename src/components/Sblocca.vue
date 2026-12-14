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
  <form class="pop" style="padding: 18px; margin-top: 22px" method="post" action="#" @submit.prevent="invia">
    <h2 style="font-size: 24px; font-weight: 900">Il diario è chiuso</h2>
    <p class="tenue" style="margin-top: 6px">Per rileggere serve la password. Scrivere e parlare puoi sempre, qui sotto.</p>
    <label for="utente" class="nascosto-a-vista">Utente</label>
    <input id="utente" name="username" class="nascosto-a-vista" autocomplete="username" value="diario" readonly tabindex="-1" spellcheck="false" />
    <label for="password">Password</label>
    <input id="password" v-model="password" name="password" type="password" autocomplete="current-password" enterkeyhint="done" required />
    <p v-if="inProva" class="tenue" style="margin-top: 8px">Prova: la password è «prova».</p>
    <button type="submit" class="verde" style="width: 100%; margin-top: 14px" :disabled="lavoro">{{ lavoro ? 'Apro…' : 'Apri il diario' }}</button>
    <p class="tenue" style="font-size: 13px; margin-top: 10px">Resta aperto finché lo usi, si richiude dopo un'ora.</p>
    <p v-if="errore" class="errore" role="alert" style="margin-top: 8px">{{ errore }}</p>
  </form>
</template>
