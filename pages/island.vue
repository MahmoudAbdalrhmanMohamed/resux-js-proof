<script setup lang="ts">
definePageMeta({
  title: "One island"
})

useSeoMeta({
  title: "One island",
  description: "A Resux page whose only client work is a Vue island."
})
</script>

<template>
  <main class="page narrow">
    <p class="eyebrow">One island</p>
    <h1>Vue, and nothing else</h1>
    <p class="lede">The island below is a real Vue component. It is the only client work on this page, so the runtime and Vue arrive at page load, before any click.</p>
    <section class="vue-panel">
      <VueIsland name="CounterIsland" trigger="visible" :props="{ label: 'Vue island' }" />
    </section>
  </main>
</template>
