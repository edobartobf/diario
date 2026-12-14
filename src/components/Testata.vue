<script setup lang="ts">
import { RouterLink } from 'vue-router'
</script>

<template>
  <header class="testata">
    <nav class="viste" aria-label="Sezioni">
      <RouterLink to="/libri">Libri</RouterLink>
      <RouterLink to="/diario">Diario</RouterLink>
      <RouterLink to="/liste">Liste</RouterLink>
    </nav>
    <slot />
  </header>
</template>
