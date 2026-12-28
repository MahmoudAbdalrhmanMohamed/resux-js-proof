<script setup lang="ts">
definePageMeta({
  title: "No client work"
})

useSeoMeta({
  title: "No client work",
  description: "A Resux page with nothing interactive."
})
</script>

<template>
  <main class="page narrow">
    <p class="eyebrow">No client work</p>
    <h1>Nothing here is interactive</h1>
    <p class="lede">Server-rendered HTML and one stylesheet. No script tag is emitted, so the browser has nothing to download and nothing to run.</p>
    <ResuxLink to="/handler">Open the page with one handler</ResuxLink>
  </main>
</template>
