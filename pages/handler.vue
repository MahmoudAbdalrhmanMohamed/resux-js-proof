<script setup lang="ts">
definePageMeta({
  title: "One handler"
})

const count = ref(0)

function increment() {
  count.value++
}

useSeoMeta({
  title: "One handler",
  description: "A Resux page with a single client handler."
})
</script>

<template>
  <main class="page narrow">
    <p class="eyebrow">One handler</p>
    <h1>One button, nothing else</h1>
    <p class="lede">The click handler is the only client work on this page, so the runtime is fetched when the button is pressed and not before.</p>
    <button @click="increment">Clicked {{ count }} times</button>
  </main>
</template>
