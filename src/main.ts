import { createApp } from 'vue'
import './style.css'
import App from './App.vue'
import { inProva } from './lib/impostazioni'
import { router } from './router'

if (inProva.value) void import('./lib/prova').then((m) => m.agganciaFintaAction())

createApp(App).use(router).mount('#app')
