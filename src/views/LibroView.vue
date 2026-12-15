<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import PaginaLibro from '../components/PaginaLibro.vue'
import { libroDa } from '../lib/libri'

const route = useRoute()
const libro = computed(() => libroDa(String(route.params.id)))
const resta = computed(() => (route.query.resta === 'voce' ? 'voce' : route.query.resta ? 'scrivi' : undefined))
</script>

<template>
  <header class="testata">
    <RouterLink :to="libro?.scaffale === 'letto' ? '/letti' : '/libri'" class="indietro">‹ {{ libro?.scaffale === 'letto' ? 'Hai letto' : 'Sto leggendo' }}</RouterLink>
  </header>
  <p v-if="!libro" class="vuoto">Libro non trovato.</p>
  <PaginaLibro v-else :key="libro.id" :libro="libro" :resta="resta" :messaggio="typeof route.query.msg === 'string' ? route.query.msg : undefined" />
</template>
