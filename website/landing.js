const previews = [
  [
    "graph",
    "Worked examples",
    "Ask Pip to draw a worked example step by step."
  ],
  [
    "circle",
    "Circle one thing",
    "Press Control + Shift + T, then circle one thing and ask about it. Esc clears the circle."
  ],
  [
    "hint",
    "One hint at a time",
    "Say “help me with this problem” for a hint."
  ],
  [
    "check",
    "Check your work",
    "Show Pip your steps and ask where you went wrong."
  ],
  [
    "talk",
    "Talk or type",
    "Hold Control + Shift + Space to talk. Release to send, or click Pip and type."
  ],
  [
    "voice",
    "Choose a voice",
    "Change voices in Settings → Talking with Pip."
  ],
  [
    "plan",
    "Choose your AI",
    "You need a paid Claude plan or a ChatGPT plan. A free option is planned."
  ],
  [
    "privacy",
    "Screen privacy",
    "Your AI can receive a screenshot and a close-up. Hide private material before you ask."
  ]
]
const $ = selector => document.querySelector(selector)
const motion = matchMedia('(prefers-reduced-motion: no-preference)')
const picker = $('select')
const viewer = $('dialog')
const zoom = $('#zoom')
const shot = $('#shot')
previews.forEach(([, title], i) => picker.add(new Option(`${i+1} / ${previews.length} · ${title}`, i)))
function show(index, direction = 1) {
  picker.selectedIndex = (index + previews.length) % previews.length
  const [file, title, text] = previews[picker.selectedIndex]
  zoom.classList.remove('large')
  for (const image of [shot, $('#zoom img')]) {
    image.src = 'screens/' + file + '.svg'
    image.alt = title + ' — ' + text
  }
  $('#caption').textContent = text
  $('#viewer-title').textContent = picker.selectedOptions[0].text
  if (motion.matches) (viewer.open ? $("#zoom img") : shot).animate([
    {transform: 'translateX(' + direction * 12 + '%) scale(.94)', opacity: .2},
    {transform: 'translateX(-1%) scale(1.01)', opacity: 1, offset:.72},
    {transform: 'none'}
  ], {duration:440,easing:'ease-out'})
}
const step = n => show(picker.selectedIndex + n, n)
picker.onchange = () => show(picker.selectedIndex)
document.querySelectorAll('[data-step]').forEach(b => b.onclick = () => step(Number(b.dataset.step)))
$('.screen').onclick = $('#expand').onclick = () => {
  $('#zoom img').src = shot.src
  $('#zoom img').alt = shot.alt
  $('#viewer-title').textContent = picker.selectedOptions[0].text
  viewer.showModal()
}
$('.secondary').onclick = event => {
  event.preventDefault()
  $('.screen').click()
}
zoom.onclick = () => zoom.classList.toggle('large')
$('#close').onclick = () => viewer.close()
viewer.onclose = () => zoom.classList.remove('large')
document.addEventListener('keydown', e => {
  if (e.target === picker || zoom.classList.contains('large')) return
  if (!viewer.open && !$('#tour').contains(e.target)) return
  if (e.key === 'ArrowRight') step(1)
  if (e.key === 'ArrowLeft') step(-1)
})
for (const target of [$('.screen'), zoom]) {
  let start
  target.ontouchstart = e => { start = e.touches[0] }
  target.ontouchend = e => {
    if (!start || zoom.classList.contains('large')) return
    const end = e.changedTouches[0]
    const dx = start.clientX - end.clientX
    if (Math.abs(dx) > Math.max(45, Math.abs(start.clientY - end.clientY))) step(Math.sign(dx))
    start = null
  }
}
document.querySelectorAll('.mascot').forEach(button => {
  const image = button.querySelector('img')
  const greeting = image.src
  let reset
  button.onclick = () => {
    image.src = greeting.replace('greeting.png', 'celebrating.png')
    if (motion.matches) button.animate({transform:['none','translateY(-24%) rotate(9deg)','scale(1.1,.91)','none']}, 520)
    clearTimeout(reset)
    reset = setTimeout(() => { image.src = greeting }, 1400)
  }
})
document.addEventListener('pointerdown', e => {
  if (!motion.matches || viewer.open || e.button !== 0) return
  const ring = document.createElement('i')
  ring.className = 'ripple'
  ring.style.left = e.clientX - 12 + 'px'
  ring.style.top = e.clientY - 12 + 'px'
  document.body.append(ring)
  ring.animate({transform:['scale(.25)','scale(5)'], opacity:[.8,0]},
    {duration:600,easing:'ease-out'}).onfinish = () => ring.remove()
})

// Both electron pairs move in the same step.
const mechanism = $('.mechanism')
function playMechanism() {
  if (!motion.matches) return
  mechanism.classList.remove('playing')
  void mechanism.offsetWidth
  mechanism.classList.add('playing')
}
$('#replay').addEventListener('click', playMechanism)
const firstView = new IntersectionObserver(entries => {
  if (!entries.some(entry => entry.isIntersecting)) return
  playMechanism()
  firstView.disconnect()
}, {threshold: 0.5})
firstView.observe(mechanism)
