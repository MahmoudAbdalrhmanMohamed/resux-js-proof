<template>
  <div class="shell">
    <header class="nav">
      <ResuxLink to="/">App</ResuxLink>
      <nav>
        <ResuxLink to="/">Home</ResuxLink>
        <ResuxLink to="/about">About</ResuxLink>
        <ResuxLink to="/measure">Measure</ResuxLink>
      </nav>
    </header>
    <slot />
  </div>
</template>
