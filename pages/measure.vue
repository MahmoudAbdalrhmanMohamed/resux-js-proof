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

function bytesBeforeClick(report: Report | null): number {
  if (!report) {
    return 0
  }
  let total = 0
  for (const entry of report.scripts) {
    if (report.clickedAt === null || entry.start < report.clickedAt) {
      total += entry.transfer
    }
  }
  return total
}

function figureMax(): number {
  let max = 1
  const values = [scriptBytes(frameStatic.value), scriptBytes(frameHandler.value), scriptBytes(frameIsland.value)]
  for (const value of values) {
    if (value > max) {
      max = value
    }
  }
  return max
}

function barWidth(bytes: number): string {
  return Math.round((bytes / figureMax()) * 100) + "%"
}

function staticBar(): string {
  const report = frameStatic.value
  return barWidth(report ? scriptBytes(report) : 0)
}

function handlerLoadBar(): string {
  const report = frameHandler.value
  return barWidth(report ? bytesBeforeClick(report) : 0)
}

function handlerClickBar(): string {
  const report = frameHandler.value
  return barWidth(report ? scriptBytes(report) : 0)
}

function islandBar(): string {
  const report = frameIsland.value
  return barWidth(report ? scriptBytes(report) : 0)
}

function valueWithCache(report: Report | null): string {
  if (!report) {
    return "not measured"
  }
  const base = scriptBytes(report) + "\u00a0B"
  const cached = cachedCount(report)
  return cached > 0 ? base + " (" + cached + " cached)" : base
}

function staticValue(): string {
  const report = frameStatic.value
  return report ? scriptBytes(report) + "\u00a0B" : "not measured"
}

function handlerLoadValue(): string {
  const report = frameHandler.value
  return report ? bytesBeforeClick(report) + "\u00a0B" : "not measured"
}

function handlerClickValue(): string {
  return valueWithCache(frameHandler.value)
}

function islandValue(): string {
  return valueWithCache(frameIsland.value)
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
      <p class="eyebrow">What arrived, and when</p>
      <div class="figure">
        <div class="figure-row">
          <span class="figure-label">/static, nothing interactive</span>
          <span class="track"><span class="fill" :style="{ width: staticBar() }"></span></span>
          <span class="figure-value">{{ staticValue() }}</span>
          <button :disabled="busy !== ''" @click="runStatic">Measure</button>
        </div>
        <div class="figure-row">
          <span class="figure-label">/handler, at page load</span>
          <span class="track"><span class="fill" :style="{ width: handlerLoadBar() }"></span></span>
          <span class="figure-value">{{ handlerLoadValue() }}</span>
          <span class="figure-spacer"></span>
        </div>
        <div class="figure-row">
          <span class="figure-label">/handler, after one click</span>
          <span class="track"><span class="fill" :style="{ width: handlerClickBar() }"></span></span>
          <span class="figure-value">{{ handlerClickValue() }}</span>
          <button :disabled="busy !== ''" @click="runHandler">Measure</button>
        </div>
      </div>
      <p class="note">
        Each bar is the JavaScript that page transferred, read from this browser's performance entries when you
        pressed its button. An empty bar is zero bytes: nothing to download, nothing to run. The handler page is
        measured by loading it in a frame below and pressing its button there.
      </p>
      <div class="figure-row cost-row">
        <span class="figure-label">Cost of an island page, at page load</span>
        <span class="track"><span class="fill fill-cost" :style="{ width: islandBar() }"></span></span>
        <span class="figure-value">{{ islandValue() }}</span>
        <button :disabled="busy !== ''" @click="runIsland">Measure</button>
      </div>
    </section>

    <section class="stats-panel">
      <p class="eyebrow">This page</p>
      <div class="stats-grid">
        <article class="metric">
          <span class="label">Runtime at page load</span>
          <span class="value">{{ runtimeTiming(self) }}</span>
        </article>
        <article class="metric">
          <span class="label">JavaScript requests</span>
          <span class="value">{{ self ? self.scripts.length : 0 }}</span>
        </article>
        <article class="metric">
          <span class="label">JavaScript transferred</span>
          <span class="value">{{ scriptBytes(self) + "\u00a0B" }}</span>
        </article>
      </div>
      <div class="stats-grid" style="margin-top: 12px">
        <article class="metric">
          <span class="label">data-rx-resume</span>
          <span class="value">{{ markerPath(self) }}</span>
        </article>
        <article class="metric">
          <span class="label">Inline scripts (payload + bootstrap)</span>
          <span class="value">{{ self ? self.inlineCount : 0 }}</span>
        </article>
        <article class="metric">
          <span class="label">Inline script bytes</span>
          <span class="value">{{ (self ? self.inlineBytes : 0) + "\u00a0B" }}</span>
        </article>
      </div>
      <p class="note">
        The marker is set by the inline bootstrap in the HTML, before any script request. This page's own code only
        exists once the runtime has registered, so the value it can read is the one after your click: the change from
        pending to resumed happened before this code ran. The framed pages above watch that change in another document,
        where it can be seen from the start.
      </p>
      <div v-if="self">
        <article v-if="self.doc" class="metric" style="margin-top: 16px">
          <span class="label">Document</span>
          <span class="value">{{ self.doc.transfer + "\u00a0B transferred" }}</span>
          <p class="line">{{ self.doc.decoded + "\u00a0B decoded" }}</p>
          <p class="line">{{ "response end " + self.doc.end + "\u00a0ms" }}</p>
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
        <p v-if="self.scripts.length === 0" class="note">No JavaScript request had been made when this was measured.</p>
        <p v-if="self.clickedAt !== null" class="note">
          You pressed the button at {{ self.clickedAt }} ms. The first script request started at {{ self.firstScriptAt }} ms.
        </p>
      </div>
      <p v-if="!self" class="note">Nothing has been measured yet.</p>
    </section>

    <section class="stats-panel">
      <p class="eyebrow">The pages measured</p>
      <div class="case-grid">
        <article class="case">
          <p class="eyebrow">No handler, no island</p>
          <h2><ResuxLink to="/static">/static</ResuxLink></h2>
          <div v-if="frameStatic">
            <p>{{ runtimeTiming(frameStatic) }}</p>
            <p>{{ frameStatic.scripts.length }} JavaScript requests, {{ scriptBytes(frameStatic) }} B transferred, {{ scriptDecoded(frameStatic) }} B decoded</p>
            <p>Marker: {{ markerPath(frameStatic) }}</p>
            <p v-if="frameStatic.doc">Document: {{ frameStatic.doc.transfer }} B transferred, {{ frameStatic.doc.decoded }} B decoded</p>
            <ul v-if="frameStatic.scripts.length > 0" style="padding-left: 16px">
              <li v-for="entry in frameStatic.scripts" :key="entry.url"><code>{{ entry.url }}</code> {{ entry.transfer }} B transferred, {{ entry.decoded }} B decoded</li>
            </ul>
          </div>
          <p v-else>Not measured yet.</p>
        </article>
        <article class="case">
          <p class="eyebrow">One handler</p>
          <h2><ResuxLink to="/handler">/handler</ResuxLink></h2>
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
          <p v-else>Not measured yet.</p>
        </article>
        <article class="case">
          <p class="eyebrow">The expensive case</p>
          <h2><ResuxLink to="/island">/island</ResuxLink></h2>
          <div v-if="frameIsland">
            <p>{{ runtimeTiming(frameIsland) }}</p>
            <p>{{ frameIsland.scripts.length }} JavaScript requests, {{ scriptBytes(frameIsland) }} B transferred, {{ scriptDecoded(frameIsland) }} B decoded</p>
            <p v-if="cachedCount(frameIsland) > 0">{{ cachedCount(frameIsland) }} of them came from this browser's cache</p>
            <p>Marker: {{ markerPath(frameIsland) }}</p>
            <ul v-if="frameIsland.scripts.length > 0" style="padding-left: 16px">
              <li v-for="entry in frameIsland.scripts" :key="entry.url"><code>{{ entry.url }}</code> {{ entry.transfer }} B transferred, {{ entry.decoded }} B decoded</li>
            </ul>
          </div>
          <p v-else>Not measured yet.</p>
        </article>
      </div>
      <div id="measure-frames" style="margin-top: 16px"></div>
    </section>
  </main>
</template>


<style scoped>
.figure {
  display: grid;
  gap: 10px;
  margin-top: 18px;
}

.figure-row {
  display: grid;
  grid-template-columns: minmax(190px, 250px) 1fr 200px 96px;
  gap: 12px;
  align-items: center;
}

.figure-label {
  color: #1b1f23;
  font-size: 0.95rem;
  font-weight: 700;
}

.track {
  display: block;
  height: 18px;
  border: 1px solid #cfd6dc;
  border-radius: 4px;
  background: #ffffff;
  overflow: hidden;
}

.fill {
  display: block;
  height: 100%;
  background: #28666e;
}

.fill-cost {
  background: #c8553d;
}

.figure-value {
  color: #1b1f23;
  font-size: 0.95rem;
  font-variant-numeric: tabular-nums;
  font-weight: 700;
  text-align: right;
  white-space: nowrap;
}

.cost-row {
  margin-top: 24px;
  border-top: 1px solid #d7dde2;
  padding-top: 18px;
}

.note {
  margin: 14px 0 0;
  color: #4d5358;
  line-height: 1.55;
}

.metric {
  border: 1px solid #d7dde2;
  border-radius: 8px;
  padding: 18px;
  background: #ffffff;
}

.metric .label {
  display: block;
  color: #66717a;
  font-size: 0.82rem;
  font-weight: 700;
  text-transform: uppercase;
}

.metric .value {
  display: block;
  margin-top: 14px;
  font-size: 1.3rem;
  font-weight: 700;
  line-height: 1.3;
}

.metric .line {
  margin: 6px 0 0;
  color: #4d5358;
  white-space: nowrap;
}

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

  .figure-row {
    grid-template-columns: 1fr;
  }

  .figure-value {
    text-align: left;
  }
}
</style>
