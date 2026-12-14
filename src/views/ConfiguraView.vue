<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { collega } from '../lib/collega'
import { REPO_PREDEFINITO } from '../lib/impostazioni'

// Aperto dal link di configurazione: #/configura?t=<token>&r=<repo>. Il "#" non arriva a nessun server.
const route = useRoute()
const router = useRouter()
const errore = ref('')

onMounted(async () => {
  const { t, r } = route.query
  try {
    await collega(String(t ?? ''), typeof r === 'string' && r ? r : REPO_PREDEFINITO)
    router.replace('/libri')
  } catch (e) {
    errore.value = e instanceof Error ? e.message : String(e)
    router.replace({ path: '/impostazioni', query: { errore: errore.value } })
  }
})
</script>

<template>
  <p>Collego il diario…</p>
</template>
