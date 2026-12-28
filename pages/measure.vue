<script setup lang="ts">
definePageMeta({
  title: "Measure"
})

useSeoMeta({
  title: "Measure",
  description: "What this browser did, read from its own performance entries and DOM.",
  twitterCard: "summary"
})

type Entry = {
  label: string
  url: string
  transfer: number
  decoded: number
  start: number
  end: number
}

type MarkerStep = {
  value: string
  at: number
}

type Report = {
  scripts: Entry[]
  doc: Entry | null
  inlineCount: number
  inlineBytes: number
  marker: MarkerStep[]
  clickedAt: number | null
  firstScriptAt: number | null
}

const self = useState<Report | null>("measure-self", () => null)
const frameStatic = useState<Report | null>("measure-static", () => null)
const frameHandler = useState<Report | null>("measure-handler", () => null)
const frameIsland = useState<Report | null>("measure-island", () => null)
const busy = useState<string>("measure-busy", () => "")

function shorten(url: string): string {
  const path = url.replace(/^https?:\/\/[^/]+/, "")
  return path.length > 60 ? path.slice(0, 57) + "..." : path
}

function toEntry(entry: PerformanceResourceTiming): Entry {
  return {
    label: entry.initiatorType || "other",
    url: shorten(entry.name),
    transfer: Math.round(entry.transferSize),
    decoded: Math.round(entry.decodedBodySize),
    start: Math.round(entry.startTime),
    end: Math.round(entry.responseEnd)
  }
}

function scriptEntries(win: Window): Entry[] {
  const list = win.performance.getEntriesByType("resource") as PerformanceResourceTiming[]
  const scripts: Entry[] = []
  for (const entry of list) {
    if (entry.initiatorType === "script" || /\.m?js(\?|$)/.test(entry.name)) {
      scripts.push(toEntry(entry))
    }
  }
  return scripts
}

function docEntry(win: Window): Entry | null {
  const nav = win.performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined
  if (!nav) {
    return null
  }
  return {
    label: "document",
    url: shorten(win.location.href),
    transfer: Math.round(nav.transferSize),
    decoded: Math.round(nav.decodedBodySize),
    start: 0,
    end: Math.round(nav.responseEnd)
  }
}

function scriptBytes(report: Report | null): number {
  let total = 0
  if (report) {
    for (const entry of report.scripts) {
      total += entry.transfer
    }
  }
  return total
}

function scriptDecoded(report: Report | null): number {
  let total = 0
  if (report) {
    for (const entry of report.scripts) {
      total += entry.decoded
    }
  }
  return total
}

function cachedCount(report: Report | null): number {
  let total = 0
  if (report) {
    for (const entry of report.scripts) {
      if (entry.transfer === 0) {
        total += 1
      }
    }
  }
  return total
}

function runtimeTiming(report: Report | null): string {
  if (!report) {
    return "not measured"
  }
  if (report.scripts.length === 0) {
    return "no JavaScript request"
  }
  const first = report.firstScriptAt ?? 0
  if (report.clickedAt !== null && first >= report.clickedAt) {
    return "after the first interaction"
  }
  return "at page load"
}

function markerPath(report: Report | null): string {
  if (!report || report.marker.length === 0) {
    return "not set"
  }
  const parts: string[] = []
  for (const step of report.marker) {
    parts.push(step.value + " at " + step.at + " ms")
  }
  return parts.join(", then ")
}

function collectSelf(event: MouseEvent): Report {
  const clickedAt = Math.round(event.timeStamp)
  const scripts = scriptEntries(window)
  const inline = Array.from(document.querySelectorAll("script:not([src])"))
  let inlineBytes = 0
  for (const element of inline) {
    inlineBytes += (element.textContent ?? "").length
  }
  const marker: MarkerStep[] = []
  const live = document.documentElement.dataset.rxResume
  if (live) {
    marker.push({ value: live, at: Math.round(performance.now()) })
  }
  let firstScriptAt: number | null = null
  if (scripts.length > 0) {
    firstScriptAt = scripts[0].start
    for (const entry of scripts) {
      if (entry.start < firstScriptAt) {
        firstScriptAt = entry.start
      }
    }
  }
  return {
    scripts,
    doc: docEntry(window),
    inlineCount: inline.length,
    inlineBytes,
    marker,
    clickedAt,
    firstScriptAt
  }
}

function measureSelf(event: MouseEvent) {
  self.value = collectSelf(event)
}

async function measureFrame(path: string, mode: "load" | "click"): Promise<Report> {
  const host = document.getElementById("measure-frames")
  const frame = document.createElement("iframe")
  frame.setAttribute("title", path)
  frame.style.width = "100%"
  frame.style.height = "520px"
  frame.style.border = "1px solid #d7dde2"
  frame.style.borderRadius = "8px"
  frame.style.background = "#ffffff"
  frame.src = path

  const started = performance.now()
  const marker: MarkerStep[] = []
  const timer = window.setInterval(() => {
    const doc = frame.contentDocument
    const value = doc?.documentElement?.dataset?.rxResume
    const last = marker.length > 0 ? marker[marker.length - 1].value : ""
    if (value && value !== last) {
      const win = frame.contentWindow
      const at = win && win.performance ? Math.round(win.performance.now()) : Math.round(performance.now() - started)
      marker.push({ value, at })
    }
  }, 10)

  const loaded = new Promise<void>((resolve) => {
    frame.addEventListener("load", () => resolve(), { once: true })
  })
  host?.appendChild(frame)
  frame.scrollIntoView({ block: "center" })
  await loaded

  let clickedAt: number | null = null
  if (mode === "click") {
    await new Promise<void>((resolve) => window.setTimeout(resolve, 400))
    const button = frame.contentDocument?.querySelector("button")
    if (button) {
      const win = frame.contentWindow
      clickedAt = win && win.performance ? Math.round(win.performance.now()) : Math.round(performance.now() - started)
      button.click()
      await new Promise<void>((resolve) => window.setTimeout(resolve, 1500))
    }
  } else {
    const island = frame.contentDocument?.querySelector("[data-rx-vue-island]")
    if (island) {
      island.scrollIntoView({ block: "center" })
    }
    await new Promise<void>((resolve) => window.setTimeout(resolve, 1500))
  }

  window.clearInterval(timer)
  const win = frame.contentWindow
  const scripts = win ? scriptEntries(win) : []
  let firstScriptAt: number | null = null
  if (scripts.length > 0) {
    firstScriptAt = scripts[0].start
    for (const entry of scripts) {
      if (entry.start < firstScriptAt) {
        firstScriptAt = entry.start
      }
    }
  }
  const report: Report = {
    scripts,
    doc: win ? docEntry(win) : null,
    inlineCount: 0,
    inlineBytes: 0,
    marker,
    clickedAt,
    firstScriptAt
  }
  frame.remove()
  return report
}

async function runStatic() {
  busy.value = "static"
  frameStatic.value = await measureFrame("/static", "load")
  busy.value = ""
}

async function runHandler() {
  busy.value = "handler"
  frameHandler.value = await measureFrame("/handler", "click")
  busy.value = ""
}

async function runIsland() {
  busy.value = "island"
  frameIsland.value = await measureFrame("/island", "load")
  busy.value = ""
}
</script>

<template>
  <main class="page">
    <section class="hero">
      <p class="eyebrow">Measure</p>
      <h1>What your browser did</h1>
      <p class="lede">
        Every number below is read from this browser's own performance entries and DOM after you press a button.
        Nothing here comes from a table written at build time.
      </p>
      <div class="actions">
        <button @click="measureSelf">Measure this page</button>
      </div>
    </section>

    <section class="stats-panel">
      <div class="stats-grid">
        <article class="stat">
          <span>Runtime at page load</span>
          <strong>{{ runtimeTiming(self) }}</strong>
        </article>
        <article class="stat">
          <span>JavaScript requests</span>
          <strong>{{ self ? self.scripts.length : 0 }}</strong>
        </article>
        <article class="stat">
          <span>JavaScript transferred</span>
          <strong style="white-space: nowrap">{{ scriptBytes(self) + " B" }}</strong>
        </article>
      </div>
      <div class="stats-grid" style="margin-top: 12px">
        <article class="stat">
          <span>data-rx-resume</span>
          <strong>{{ markerPath(self) }}</strong>
        </article>
        <article class="stat">
          <span>Inline scripts (payload + bootstrap)</span>
          <strong>{{ self ? self.inlineCount : 0 }}</strong>
        </article>
        <article class="stat">
          <span>Inline script bytes</span>
          <strong style="white-space: nowrap">{{ (self ? self.inlineBytes : 0) + " B" }}</strong>
        </article>
      </div>
      <p class="lede" style="margin-top: 16px; font-size: 1rem">
        The marker is set by the inline bootstrap in the HTML, before any script request. This page's own code only
        exists once the runtime has registered, so the value it can read is the one after your click: the change from
        pending to resumed happened before this code ran. The three cards below watch that change inside another
        document, where it can be seen from the start.
      </p>
    </section>

    <section class="stats-panel">
      <p class="eyebrow">This page</p>
      <div v-if="self">
        <article v-if="self.doc" class="stat">
          <span>Document</span>
          <strong style="white-space: nowrap">{{ self.doc.transfer + " B" }}</strong>
          <p>{{ self.doc.decoded }} B decoded, response end {{ self.doc.end }} ms</p>
        </article>
        <table v-if="self.scripts.length > 0" style="width: 100%; margin-top: 16px; border-collapse: collapse; text-align: left">
          <thead>
            <tr>
              <th style="padding: 8px 0">Request</th>
              <th>Transferred</th>
              <th>Decoded</th>
              <th>Start</th>
              <th>End</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="entry in self.scripts" :key="entry.url">
              <td style="padding: 8px 0"><code>{{ entry.url }}</code></td>
              <td>{{ entry.transfer }} B</td>
              <td>{{ entry.decoded }} B</td>
              <td>{{ entry.start }} ms</td>
              <td>{{ entry.end }} ms</td>
            </tr>
          </tbody>
        </table>
        <p v-if="self.scripts.length === 0" class="lede" style="font-size: 1rem">
          No JavaScript request had been made when this was measured.
        </p>
        <p v-if="self.clickedAt !== null" class="lede" style="font-size: 1rem">
          You pressed the button at {{ self.clickedAt }} ms. The first script request started at {{ self.firstScriptAt }} ms.
        </p>
      </div>
      <p v-if="!self" class="lede" style="font-size: 1rem">Nothing has been measured yet.</p>
    </section>

    <section class="stats-panel">
      <p class="eyebrow">The three cases</p>
      <div class="case-grid">
        <article class="case">
          <p class="eyebrow">No handler, no island</p>
          <h2><ResuxLink to="/static">/static</ResuxLink></h2>
          <button :disabled="busy !== ''" @click="runStatic">Measure /static</button>
          <div v-if="frameStatic">
            <p>{{ runtimeTiming(frameStatic) }}</p>
            <p>{{ frameStatic.scripts.length }} JavaScript requests, {{ scriptBytes(frameStatic) }} B transferred, {{ scriptDecoded(frameStatic) }} B decoded</p>
            <p>Marker: {{ markerPath(frameStatic) }}</p>
            <p v-if="frameStatic.doc">Document: {{ frameStatic.doc.transfer }} B transferred, {{ frameStatic.doc.decoded }} B decoded</p>
            <ul v-if="frameStatic.scripts.length > 0" style="padding-left: 16px">
              <li v-for="entry in frameStatic.scripts" :key="entry.url"><code>{{ entry.url }}</code> {{ entry.transfer }} B transferred, {{ entry.decoded }} B decoded</li>
            </ul>
          </div>
        </article>
        <article class="case">
          <p class="eyebrow">One handler</p>
          <h2><ResuxLink to="/handler">/handler</ResuxLink></h2>
          <button :disabled="busy !== ''" @click="runHandler">Measure /handler</button>
          <div v-if="frameHandler">
            <p>{{ runtimeTiming(frameHandler) }}</p>
            <p>{{ frameHandler.scripts.length }} JavaScript requests, {{ scriptBytes(frameHandler) }} B transferred, {{ scriptDecoded(frameHandler) }} B decoded</p>
            <p v-if="cachedCount(frameHandler) > 0">{{ cachedCount(frameHandler) }} of them came from this browser's cache</p>
            <p>Marker: {{ markerPath(frameHandler) }}</p>
            <p v-if="frameHandler.clickedAt !== null">Clicked at {{ frameHandler.clickedAt }} ms, first script request at {{ frameHandler.firstScriptAt }} ms</p>
            <ul v-if="frameHandler.scripts.length > 0" style="padding-left: 16px">
              <li v-for="entry in frameHandler.scripts" :key="entry.url"><code>{{ entry.url }}</code> {{ entry.transfer }} B transferred, {{ entry.decoded }} B decoded</li>
            </ul>
          </div>
        </article>
        <article class="case">
          <p class="eyebrow">One island</p>
          <h2><ResuxLink to="/island">/island</ResuxLink></h2>
          <button :disabled="busy !== ''" @click="runIsland">Measure /island</button>
          <div v-if="frameIsland">
            <p>{{ runtimeTiming(frameIsland) }}</p>
            <p>{{ frameIsland.scripts.length }} JavaScript requests, {{ scriptBytes(frameIsland) }} B transferred, {{ scriptDecoded(frameIsland) }} B decoded</p>
            <p v-if="cachedCount(frameIsland) > 0">{{ cachedCount(frameIsland) }} of them came from this browser's cache</p>
            <p>Marker: {{ markerPath(frameIsland) }}</p>
            <ul v-if="frameIsland.scripts.length > 0" style="padding-left: 16px">
              <li v-for="entry in frameIsland.scripts" :key="entry.url"><code>{{ entry.url }}</code> {{ entry.transfer }} B transferred, {{ entry.decoded }} B decoded</li>
            </ul>
          </div>
        </article>
      </div>
      <div id="measure-frames" style="margin-top: 16px"></div>
    </section>
  </main>
</template>

<style scoped>
.stat strong {
  font-size: 1.3rem;
  line-height: 1.25;
  white-space: nowrap;
}

.case-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
}

.case {
  border: 1px solid #d7dde2;
  border-radius: 8px;
  padding: 18px;
  background: #fff;
}

.case h2 {
  margin: 6px 0 12px;
  font-size: 1.25rem;
}

.case p {
  margin: 8px 0 0;
  color: #4d5358;
  line-height: 1.5;
}

.case ul {
  margin: 10px 0 0;
  padding-left: 16px;
  font-size: 0.85rem;
  line-height: 1.6;
}

.case code {
  font-size: 0.8rem;
}

.case button {
  min-height: 40px;
  border: 1px solid #28666e;
  border-radius: 8px;
  padding: 0 14px;
  background: #28666e;
  color: #ffffff;
}

@media (max-width: 720px) {
  .case-grid {
    grid-template-columns: 1fr;
  }
}
</style>
