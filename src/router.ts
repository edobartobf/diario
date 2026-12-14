import { createRouter, createWebHashHistory } from 'vue-router'
import { configurata } from './lib/impostazioni'

export const router = createRouter({
  // Hash: GitHub Pages non sa servire index.html per percorsi come /diario/note/123
  history: createWebHashHistory(),
  scrollBehavior: (_to, _from, salvata) => salvata ?? { top: 0 },
  routes: [
    { path: '/', redirect: '/libri' },
    { path: '/libri', component: () => import('./views/LibriView.vue') },
    { path: '/libri/:id', component: () => import('./views/LibroView.vue') },
    { path: '/letti', component: () => import('./views/LettiView.vue') },
    { path: '/diario', component: () => import('./views/DiarioView.vue') },
    { path: '/note/:id', component: () => import('./views/NotaView.vue') },
    { path: '/liste', component: () => import('./views/ListeView.vue') },
    { path: '/elementi/:id', component: () => import('./views/ElementoView.vue') },
    { path: '/condividi/:id', component: () => import('./views/CondividiView.vue') },
    { path: '/impostazioni', component: () => import('./views/ImpostazioniView.vue') },
    { path: '/configura', component: () => import('./views/ConfiguraView.vue') },
    // vecchia scorciatoia «Registra un vocale»
    { path: '/oggi', redirect: '/diario' },
  ],
})

router.beforeEach((to) => {
  const libere = ['/impostazioni', '/configura']
  if (!configurata.value && !libere.includes(to.path)) return { path: '/impostazioni' }
})
